export type LogLevel = 'INFO' | 'OK' | 'WARN' | 'ERROR' | 'DEBUG';

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const GRAY = '\x1b[90m';

const LEVEL_COLORS: Record<LogLevel, string> = {
    INFO: '\x1b[36m',
    OK: '\x1b[32m',
    WARN: '\x1b[33m',
    ERROR: '\x1b[31m',
    DEBUG: '\x1b[35m',
};

function pad(value: number): string {
    return String(value).padStart(2, '0');
}

export function formatTimestamp(date: Date = new Date()): string {
    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    const seconds = pad(date.getSeconds());

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export function formatLogLine(
    level: LogLevel,
    scope: string,
    message: string,
    date: Date = new Date(),
    useColor: boolean = process.env.NO_COLOR === undefined,
): string {
    const timestamp = formatTimestamp(date);
    const levelLabel = level.padEnd(5, ' ');
    const normalizedScope = scope.toUpperCase();

    if (!useColor) {
        return `[${timestamp}] [${levelLabel}] [${normalizedScope}] ${message}`;
    }

    const levelColor = LEVEL_COLORS[level];
    return `${GRAY}[${timestamp}]${RESET} ${levelColor}${BOLD}[${levelLabel}]${RESET} ${BOLD}[${normalizedScope}]${RESET} ${message}`;
}

function emit(
    level: LogLevel,
    scope: string,
    message: string,
    details: unknown[],
): void {
    const line = formatLogLine(level, scope, message);
    if (level === 'ERROR') {
        console.error(line, ...details);
    } else if (level === 'WARN') {
        console.warn(line, ...details);
    } else {
        console.log(line, ...details);
    }
}

export const logger = {
    info: (scope: string, message: string, ...details: unknown[]): void =>
        emit('INFO', scope, message, details),
    success: (scope: string, message: string, ...details: unknown[]): void =>
        emit('OK', scope, message, details),
    warn: (scope: string, message: string, ...details: unknown[]): void =>
        emit('WARN', scope, message, details),
    error: (scope: string, message: string, ...details: unknown[]): void =>
        emit('ERROR', scope, message, details),
    debug: (scope: string, message: string, ...details: unknown[]): void => {
        if (process.env.DEBUG) emit('DEBUG', scope, message, details);
    },
};
