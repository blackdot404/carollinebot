import fs from 'fs';
import path from 'path';

export const BDO_BOT_OWNER_ID = '197445749414428672';

export const DAY_KEYS = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
] as const;

export type DayKey = (typeof DAY_KEYS)[number];

export const DAY_LABELS_PT: Record<DayKey, string> = {
    sunday: 'Domingo',
    monday: 'Segunda-feira',
    tuesday: 'Terça-feira',
    wednesday: 'Quarta-feira',
    thursday: 'Quinta-feira',
    friday: 'Sexta-feira',
    saturday: 'Sábado',
};

export type DaySchedule = Record<string, string[]>;

export interface BdoRegionSchedule {
    timezone: string;
    schedule: Record<DayKey, DaySchedule>;
}

export interface BdoBossData {
    regions: Record<string, BdoRegionSchedule>;
}

export interface ZonedClock {
    dayKey: DayKey;
    dateKey: string;
    hhmm: string;
    hour: number;
    minute: number;
}

export type BossAlertType = 'pre5' | 'spawn';

export interface BossAlertMatch {
    type: BossAlertType;
    region: string;
    dateKey: string;
    time: string;
    bosses: string[];
}

export interface NextBossSpawn {
    dayKey: DayKey;
    time: string;
    bosses: string[];
    minutesUntil: number;
    timestampUnix: number;
}

export type BossScheduleMutationResult =
    | { ok: true; bosses: string[] }
    | { ok: false; reason: string };

export const DEFAULT_BOSS_DATA_PATH = path.join(
    process.cwd(),
    'src',
    'data',
    'bdoBosses.json',
);

const TIME_FORMAT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function loadBossData(
    filePath: string = DEFAULT_BOSS_DATA_PATH,
): BdoBossData {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as BdoBossData;
}

export function saveBossData(
    data: BdoBossData,
    filePath: string = DEFAULT_BOSS_DATA_PATH,
): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify(data, null, 4)}\n`, 'utf-8');
}

export function isBotOwner(userId: string): boolean {
    return userId === BDO_BOT_OWNER_ID;
}

export function isValidTimeFormat(time: string): boolean {
    return TIME_FORMAT_REGEX.test(time);
}

export function getZonedClock(date: Date, timeZone: string): ZonedClock {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'long',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });

    const parts = formatter.formatToParts(date);
    const values: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
    for (const part of parts) {
        values[part.type] = part.value;
    }

    const weekday = (values.weekday ?? '').toLowerCase();
    if (!DAY_KEYS.includes(weekday as DayKey)) {
        throw new Error(`Unexpected weekday from Intl.DateTimeFormat: ${weekday}`);
    }

    const hour = Number(values.hour) % 24;
    const minute = Number(values.minute);
    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');

    return {
        dayKey: weekday as DayKey,
        dateKey: `${values.year}-${values.month}-${values.day}`,
        hhmm: `${hh}:${mm}`,
        hour,
        minute,
    };
}

export function findAlertsAt(
    data: BdoBossData,
    region: string,
    now: Date = new Date(),
): BossAlertMatch[] {
    const regionConfig = data.regions[region];
    if (!regionConfig) {
        return [];
    }

    const matches: BossAlertMatch[] = [];
    const checks: Array<{ type: BossAlertType; date: Date }> = [
        { type: 'spawn', date: now },
        { type: 'pre5', date: new Date(now.getTime() + 5 * 60_000) },
    ];

    for (const check of checks) {
        const clock = getZonedClock(check.date, regionConfig.timezone);
        const bosses = regionConfig.schedule[clock.dayKey]?.[clock.hhmm];
        if (Array.isArray(bosses) && bosses.length > 0) {
            matches.push({
                type: check.type,
                region,
                dateKey: clock.dateKey,
                time: clock.hhmm,
                bosses: [...bosses],
            });
        }
    }

    return matches;
}

export function getNextBossSpawn(
    data: BdoBossData,
    region: string,
    now: Date = new Date(),
): NextBossSpawn | null {
    const regionConfig = data.regions[region];
    if (!regionConfig) {
        return null;
    }

    const clock = getZonedClock(now, regionConfig.timezone);
    const startDayIndex = DAY_KEYS.indexOf(clock.dayKey);
    const nowMinutesOfDay = clock.hour * 60 + clock.minute;
    const nowFlooredMinuteMs = Math.floor(now.getTime() / 60_000) * 60_000;

    let best: NextBossSpawn | null = null;

    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
        const candidateDayKey = DAY_KEYS[(startDayIndex + dayOffset) % 7];
        const daySchedule = regionConfig.schedule[candidateDayKey];
        if (!daySchedule) {
            continue;
        }

        for (const [time, bosses] of Object.entries(daySchedule)) {
            if (!isValidTimeFormat(time) || !Array.isArray(bosses) || bosses.length === 0) {
                continue;
            }

            const [hourStr, minuteStr] = time.split(':');
            const spawnMinutesOfDay = Number(hourStr) * 60 + Number(minuteStr);
            const deltaMinutes = dayOffset * 1440 + (spawnMinutesOfDay - nowMinutesOfDay);

            if (deltaMinutes <= 0) {
                continue;
            }

            if (!best || deltaMinutes < best.minutesUntil) {
                best = {
                    dayKey: candidateDayKey,
                    time,
                    bosses: [...bosses],
                    minutesUntil: deltaMinutes,
                    timestampUnix: Math.floor(
                        (nowFlooredMinuteMs + deltaMinutes * 60_000) / 1000,
                    ),
                };
            }
        }
    }

    return best;
}

function sortDaySchedule(schedule: DaySchedule): DaySchedule {
    const sorted: DaySchedule = {};
    for (const time of Object.keys(schedule).sort((a, b) => a.localeCompare(b))) {
        sorted[time] = schedule[time];
    }
    return sorted;
}

function validateScheduleInput(
    data: BdoBossData,
    region: string,
    dayKey: DayKey,
    time: string,
    bossName: string,
): { ok: true; regionConfig: BdoRegionSchedule; trimmedBoss: string } | { ok: false; reason: string } {
    const regionConfig = data.regions[region];
    if (!regionConfig) {
        return { ok: false, reason: `Região "${region}" não encontrada.` };
    }

    if (!DAY_KEYS.includes(dayKey)) {
        return { ok: false, reason: `Dia inválido: "${dayKey}".` };
    }

    if (!isValidTimeFormat(time)) {
        return {
            ok: false,
            reason: `Horário inválido "${time}". Use o formato HH:MM (00:00–23:59).`,
        };
    }

    const trimmedBoss = bossName.trim();
    if (!trimmedBoss) {
        return { ok: false, reason: 'O nome do chefe não pode estar vazio.' };
    }

    return { ok: true, regionConfig, trimmedBoss };
}

export function addBossSchedule(
    region: string,
    dayKey: DayKey,
    time: string,
    bossName: string,
    filePath: string = DEFAULT_BOSS_DATA_PATH,
): BossScheduleMutationResult {
    const data = loadBossData(filePath);
    const validation = validateScheduleInput(data, region, dayKey, time, bossName);
    if (!validation.ok) {
        return validation;
    }

    const { regionConfig, trimmedBoss } = validation;
    const daySchedule = regionConfig.schedule[dayKey] ?? {};
    const existing = daySchedule[time] ?? [];

    if (existing.some((boss) => boss.toLowerCase() === trimmedBoss.toLowerCase())) {
        return {
            ok: false,
            reason: `"${trimmedBoss}" já está agendado em ${DAY_LABELS_PT[dayKey]} às ${time}.`,
        };
    }

    const updatedBosses = [...existing, trimmedBoss];
    daySchedule[time] = updatedBosses;
    regionConfig.schedule[dayKey] = sortDaySchedule(daySchedule);
    saveBossData(data, filePath);

    return { ok: true, bosses: updatedBosses };
}

export function removeBossSchedule(
    region: string,
    dayKey: DayKey,
    time: string,
    bossName: string,
    filePath: string = DEFAULT_BOSS_DATA_PATH,
): BossScheduleMutationResult {
    const data = loadBossData(filePath);
    const validation = validateScheduleInput(data, region, dayKey, time, bossName);
    if (!validation.ok) {
        return validation;
    }

    const { regionConfig, trimmedBoss } = validation;
    const daySchedule = regionConfig.schedule[dayKey] ?? {};
    const existing = daySchedule[time];

    if (!existing || existing.length === 0) {
        return {
            ok: false,
            reason: `Nenhum chefe encontrado em ${DAY_LABELS_PT[dayKey]} às ${time}.`,
        };
    }

    const targetIndex = existing.findIndex(
        (boss) => boss.toLowerCase() === trimmedBoss.toLowerCase(),
    );
    if (targetIndex === -1) {
        return {
            ok: false,
            reason: `"${trimmedBoss}" não encontrado em ${DAY_LABELS_PT[dayKey]} às ${time}.`,
        };
    }

    const remaining = existing.filter((_, index) => index !== targetIndex);
    if (remaining.length === 0) {
        delete daySchedule[time];
    } else {
        daySchedule[time] = remaining;
    }

    regionConfig.schedule[dayKey] = sortDaySchedule(daySchedule);
    saveBossData(data, filePath);

    return { ok: true, bosses: remaining };
}
