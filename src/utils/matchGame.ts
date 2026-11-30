import { EmbedBuilder } from 'discord.js';
import { roundToFixed } from '../functions/tools/toFixedNumber';
import type { JikanCharacter } from './jikan';

export const MATCH_EMOJIS = {
    ACCEPT: '💖',
    RETRY: '🔄',
    REJECT: '❌',
} as const;

export const MATCH_MAX_ROLLS = 5;
export const MATCH_WINDOW_MS = 2 * 60 * 60 * 1000;
export const MATCH_OFFER_TTL_MS = 24 * 60 * 60 * 1000;
export const MATCH_COLLECTOR_TIMEOUT_MS = 60_000;

export interface RollWindowEvaluation {
    canRoll: boolean;
    remainingRolls: number;
    nextResetAt: Date;
    shouldReset: boolean;
}

export type CounterOfferValidation =
    | { valid: true; value: number }
    | { valid: false; reason: string };

export interface MatchEmbedOptions {
    playerTag: string;
    ownerId: string | null;
    playerId: string;
    price: number;
    remainingRolls: number;
    statusNote?: string;
    color?: number;
}

export function calculateCharacterPrice(favorites: number): number {
    const safeFavorites = Number.isFinite(favorites) ? Math.max(0, favorites) : 0;
    return roundToFixed(20 + Math.sqrt(safeFavorites) * 2.5);
}

export function evaluateRollWindow(
    rollsUsed: number,
    windowStartedAt: Date,
    now: Date = new Date(),
): RollWindowEvaluation {
    const elapsed = now.getTime() - windowStartedAt.getTime();
    if (elapsed >= MATCH_WINDOW_MS) {
        return {
            canRoll: true,
            remainingRolls: MATCH_MAX_ROLLS,
            nextResetAt: new Date(now.getTime() + MATCH_WINDOW_MS),
            shouldReset: true,
        };
    }

    const safeUsed = Math.max(0, rollsUsed);
    const remainingRolls = Math.max(0, MATCH_MAX_ROLLS - safeUsed);
    return {
        canRoll: remainingRolls > 0,
        remainingRolls,
        nextResetAt: new Date(windowStartedAt.getTime() + MATCH_WINDOW_MS),
        shouldReset: false,
    };
}

export function validateCounterOffer(
    rawValue: string,
    basePrice: number,
): CounterOfferValidation {
    const normalized = rawValue.trim().replace(',', '.');
    const parsed = Number(normalized);

    if (!normalized || !Number.isFinite(parsed)) {
        return { valid: false, reason: 'Informe um valor numérico válido.' };
    }

    const rounded = roundToFixed(parsed);
    if (rounded <= basePrice) {
        return {
            valid: false,
            reason: `A contraproposta precisa ser maior que $${basePrice.toFixed(2)}.`,
        };
    }

    return { valid: true, value: rounded };
}

export function buildMatchEmbed(
    character: JikanCharacter,
    options: MatchEmbedOptions,
): EmbedBuilder {
    let ownershipText = '✨ Disponível para dar match!';
    if (options.ownerId === options.playerId) {
        ownershipText = '👑 Este personagem já pertence a você!';
    } else if (options.ownerId) {
        ownershipText = `🔒 Pertence a <@${options.ownerId}> — Proposta base: **$${options.price.toFixed(2)}**`;
    }

    const embed = new EmbedBuilder()
        .setTitle(
            character.nameKanji
                ? `${character.name} (${character.nameKanji})`
                : character.name,
        )
        .setColor(options.color ?? 0xe91e63)
        .addFields(
            {
                name: '📺 Obra',
                value: character.seriesTitle ?? 'Desconhecida',
                inline: true,
            },
            {
                name: '⭐ Favoritos (MAL)',
                value: character.favorites.toLocaleString('pt-BR'),
                inline: true,
            },
            {
                name: '💰 Valor',
                value: `$${options.price.toFixed(2)}`,
                inline: true,
            },
            {
                name: '📌 Status',
                value: ownershipText,
                inline: false,
            },
        )
        .setFooter({
            text: `${options.playerTag} · Tentativas restantes: ${options.remainingRolls}/${MATCH_MAX_ROLLS} · ${MATCH_EMOJIS.ACCEPT} Aceitar/Comprar  ${MATCH_EMOJIS.RETRY} Tentar de novo  ${MATCH_EMOJIS.REJECT} Recusar`,
        })
        .setTimestamp();

    if (character.url) {
        embed.setURL(character.url);
    }

    const descriptionParts: string[] = [];
    if (character.about) descriptionParts.push(character.about);
    if (options.statusNote) descriptionParts.push(`\n${options.statusNote}`);
    if (descriptionParts.length > 0) {
        embed.setDescription(descriptionParts.join('\n'));
    }

    if (character.imageUrl) {
        embed.setImage(character.imageUrl);
    }

    return embed;
}
