import type { Client } from 'discord.js';

export function roundToFixed(value: number, places = 2): number {
    const offset = 10 ** places;
    return Math.round((value + Number.EPSILON) * offset) / offset;
}

export default (client: Client): void => {
    client.toFixedNumber = async (number: number, places = 2) =>
        roundToFixed(number, places);
};
