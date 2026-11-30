export function isScriptFile(file: string): boolean {
    return (
        (file.endsWith('.ts') || file.endsWith('.js')) &&
        !file.endsWith('.d.ts')
    );
}

export function loadModule<T>(filePath: string): T {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(filePath);
    return (mod?.default ?? mod) as T;
}
