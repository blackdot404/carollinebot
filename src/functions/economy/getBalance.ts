import type { Client } from 'discord.js';
import Balance from '../../models/guildBalance';

export default (client: Client): void => {
    client.getBalance = async (userId: string, guildId: string) => {
        const storedBalance = await Balance.findOne({
            where: { userId, guildId },
        });

        if (!storedBalance) return false;
        return storedBalance;
    };
};
