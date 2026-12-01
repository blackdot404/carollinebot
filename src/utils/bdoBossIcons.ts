import {
    type CanvasRenderingContext2D,
    createCanvas,
    type Image,
    loadImage,
} from 'canvas';
import { AttachmentBuilder } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { logger } from './logger';

export const DEFAULT_BOSS_ICONS_DIR = path.join(
    process.cwd(),
    'src',
    'img',
    'bosses',
);
export const BOSS_ICON_FILENAME = 'boss-icon.png';
export const BOSS_ICON_ATTACHMENT_URL = 'attachment://boss-icon.png';

const ICON_SIZE = 256;
const CORNER_RADIUS = 24;
const BORDER_WIDTH = 5;
const GOLD_COLOR = '#f1c40f';
const DARK_DIVIDER_COLOR = '#111111';
const SUPPORTED_EXTENSIONS = ['.png', '.jpg', '.webp'] as const;
const MAX_CACHE_ENTRIES = 100;

const iconCache = new Map<string, Buffer>();

export function bossNameToSlug(name: string): string {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function resolveBossIconPath(
    bossName: string,
    iconsDir: string = DEFAULT_BOSS_ICONS_DIR,
): string | null {
    const slug = bossNameToSlug(bossName);
    if (!slug) {
        return null;
    }

    for (const ext of SUPPORTED_EXTENSIONS) {
        const candidate = path.join(iconsDir, `${slug}${ext}`);
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    return null;
}

function hashString(input: string): number {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
        hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
    }
    return hash;
}

function extractInitials(bossName: string): string {
    const cleaned = bossName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .trim();

    if (!cleaned) {
        return 'B';
    }

    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
        return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }

    return words[0].slice(0, 2).toUpperCase();
}

function traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): void {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function drawRoundedClip(
    ctx: CanvasRenderingContext2D,
    size: number,
    radius: number = CORNER_RADIUS,
): void {
    traceRoundedRect(ctx, 0, 0, size, size, radius);
    ctx.clip();
}

function drawImageCover(
    ctx: CanvasRenderingContext2D,
    img: Image,
    x: number,
    y: number,
    w: number,
    h: number,
): void {
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;

    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
    } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawFallbackBossTile(
    ctx: CanvasRenderingContext2D,
    bossName: string,
    x: number,
    y: number,
    w: number,
    h: number,
    textCenterX?: number,
    textCenterY?: number,
    customFontSize?: number,
): void {
    const centerX = textCenterX ?? x + w / 2;
    const centerY = textCenterY ?? y + h / 2;
    const hue = hashString(bossName.trim().toLowerCase()) % 360;

    const radius = Math.max(w, h) * 0.78;
    const gradient = ctx.createRadialGradient(
        centerX,
        centerY,
        radius * 0.08,
        centerX,
        centerY,
        radius,
    );
    gradient.addColorStop(0, `hsl(${hue}, 48%, 28%)`);
    gradient.addColorStop(0.58, `hsl(${hue}, 42%, 15%)`);
    gradient.addColorStop(1, `hsl(${hue}, 38%, 8%)`);

    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);

    const initials = extractInitials(bossName);
    const fontSize =
        customFontSize ?? Math.max(24, Math.round(Math.min(w, h) * 0.42));

    ctx.save();
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#f8e7b5';
    ctx.fillText(initials, centerX, centerY);
    ctx.restore();
}

function normalizeBossList(bosses: string[]): string[] {
    const seen = new Set<string>();
    const normalized: string[] = [];

    for (const boss of bosses) {
        const trimmed = boss.trim();
        if (!trimmed) continue;

        const key = bossNameToSlug(trimmed) || trimmed.toLowerCase();
        if (seen.has(key)) continue;

        seen.add(key);
        normalized.push(trimmed);
    }

    return normalized.length > 0 ? normalized : ['Boss'];
}

function pruneIconCache(): void {
    while (iconCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = iconCache.keys().next().value;
        if (oldestKey === undefined) break;
        iconCache.delete(oldestKey);
    }
}

async function loadBossImageOrNull(
    bossName: string,
    iconsDir: string,
): Promise<Image | null> {
    const iconPath = resolveBossIconPath(bossName, iconsDir);
    if (!iconPath) {
        return null;
    }

    try {
        return await loadImage(iconPath);
    } catch (error) {
        logger.warn(
            'BDO-BOSS',
            `Falha ao carregar ícone do boss "${bossName}" em ${iconPath}:`,
            error,
        );
        return null;
    }
}

function drawBossInRect(
    ctx: CanvasRenderingContext2D,
    bossName: string,
    img: Image | null,
    x: number,
    y: number,
    w: number,
    h: number,
): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (img) {
        drawImageCover(ctx, img, x, y, w, h);
    } else {
        drawFallbackBossTile(ctx, bossName, x, y, w, h);
    }

    ctx.restore();
}

function drawDividerLine(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    goldWidth: number,
    darkWidth: number,
    glow: boolean = false,
): void {
    ctx.save();
    ctx.lineCap = 'butt';

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = DARK_DIVIDER_COLOR;
    ctx.lineWidth = darkWidth;
    ctx.stroke();

    if (glow) {
        ctx.shadowColor = 'rgba(241, 196, 15, 0.75)';
        ctx.shadowBlur = 8;
    }

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = GOLD_COLOR;
    ctx.lineWidth = goldWidth;
    ctx.stroke();

    ctx.restore();
}

export async function renderBossIconBuffer(
    bosses: string[],
    iconsDir: string = DEFAULT_BOSS_ICONS_DIR,
): Promise<Buffer> {
    const normalizedBosses = normalizeBossList(bosses);
    const cacheKey = `${iconsDir}::${normalizedBosses.map(bossNameToSlug).join('+')}`;

    const cached = iconCache.get(cacheKey);
    if (cached) {
        return cached;
    }

    const visibleBosses = normalizedBosses.slice(0, 4);
    const images = await Promise.all(
        visibleBosses.map((boss) => loadBossImageOrNull(boss, iconsDir)),
    );

    const canvas = createCanvas(ICON_SIZE, ICON_SIZE);
    const ctx = canvas.getContext('2d');

    ctx.save();
    drawRoundedClip(ctx, ICON_SIZE, CORNER_RADIUS);

    if (visibleBosses.length === 1) {
        drawBossInRect(
            ctx,
            visibleBosses[0],
            images[0],
            0,
            0,
            ICON_SIZE,
            ICON_SIZE,
        );
    } else if (visibleBosses.length === 2) {
        // Upper-left triangle: (0,0) -> (256,0) -> (0,256)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ICON_SIZE, 0);
        ctx.lineTo(0, ICON_SIZE);
        ctx.closePath();
        ctx.clip();

        if (images[0]) {
            drawImageCover(ctx, images[0], -40, -40, 296, 296);
        } else {
            drawFallbackBossTile(
                ctx,
                visibleBosses[0],
                0,
                0,
                ICON_SIZE,
                ICON_SIZE,
                86,
                86,
                64,
            );
        }
        ctx.restore();

        // Lower-right triangle: (256,0) -> (256,256) -> (0,256)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ICON_SIZE, 0);
        ctx.lineTo(ICON_SIZE, ICON_SIZE);
        ctx.lineTo(0, ICON_SIZE);
        ctx.closePath();
        ctx.clip();

        if (images[1]) {
            drawImageCover(ctx, images[1], 0, 0, 296, 296);
        } else {
            drawFallbackBossTile(
                ctx,
                visibleBosses[1],
                0,
                0,
                ICON_SIZE,
                ICON_SIZE,
                170,
                170,
                64,
            );
        }
        ctx.restore();

        drawDividerLine(ctx, ICON_SIZE, 0, 0, ICON_SIZE, 6, 10, true);
    } else if (visibleBosses.length === 3) {
        const half = ICON_SIZE / 2;
        drawBossInRect(ctx, visibleBosses[0], images[0], 0, 0, half, half);
        drawBossInRect(ctx, visibleBosses[1], images[1], half, 0, half, half);
        drawBossInRect(
            ctx,
            visibleBosses[2],
            images[2],
            0,
            half,
            ICON_SIZE,
            half,
        );

        drawDividerLine(ctx, half, 0, half, half, 4, 8);
        drawDividerLine(ctx, 0, half, ICON_SIZE, half, 4, 8);
    } else {
        const half = ICON_SIZE / 2;
        drawBossInRect(ctx, visibleBosses[0], images[0], 0, 0, half, half);
        drawBossInRect(ctx, visibleBosses[1], images[1], half, 0, half, half);
        drawBossInRect(ctx, visibleBosses[2], images[2], 0, half, half, half);
        drawBossInRect(
            ctx,
            visibleBosses[3],
            images[3],
            half,
            half,
            half,
            half,
        );

        drawDividerLine(ctx, half, 0, half, ICON_SIZE, 4, 8);
        drawDividerLine(ctx, 0, half, ICON_SIZE, half, 4, 8);
    }

    ctx.restore();

    // Outer subtle gold border around the rounded square
    ctx.save();
    const inset = BORDER_WIDTH / 2;
    traceRoundedRect(
        ctx,
        inset,
        inset,
        ICON_SIZE - BORDER_WIDTH,
        ICON_SIZE - BORDER_WIDTH,
        CORNER_RADIUS - inset,
    );
    ctx.strokeStyle = GOLD_COLOR;
    ctx.lineWidth = BORDER_WIDTH;
    ctx.stroke();
    ctx.restore();

    const buffer = canvas.toBuffer('image/png');
    iconCache.set(cacheKey, buffer);
    pruneIconCache();

    return buffer;
}

export async function createBossIconAttachment(
    bosses: string[],
    iconsDir: string = DEFAULT_BOSS_ICONS_DIR,
): Promise<{ attachment: AttachmentBuilder; thumbnailUrl: string } | null> {
    try {
        const buffer = await renderBossIconBuffer(bosses, iconsDir);
        const attachment = new AttachmentBuilder(buffer, {
            name: BOSS_ICON_FILENAME,
        });
        return {
            attachment,
            thumbnailUrl: BOSS_ICON_ATTACHMENT_URL,
        };
    } catch (error) {
        logger.warn(
            'BDO-BOSS',
            `Erro ao gerar ícone de boss para [${bosses.join(', ')}]:`,
            error,
        );
        return null;
    }
}
