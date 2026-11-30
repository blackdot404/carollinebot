import type { Client } from 'discord.js';

export function calculateNextLevelXp(level: number): number {
    const base = 100; // XP base para o level 1
    const fator = 1.5; // Crescimento exponencial
    return Math.floor(base * level ** fator);
}

export default (client: Client): void => {
    client.nextLevelUp = async (level: number) => calculateNextLevelXp(level);
};
