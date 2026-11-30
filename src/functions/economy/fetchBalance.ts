import type { Client } from 'discord.js';
import Balance from '../../models/guildBalance';
import { logger } from '../../utils/logger';

export default (client: Client): void => {
    // shortcut: findOrCreate reduces races; add a DB unique index on (userId, guildId) when running migrations
    client.fetchBalance = async (userId: string, guildId: string) => {
        const [storedBalance, created] = await Balance.findOrCreate({
            where: { userId, guildId },
            defaults: { userId, guildId },
        });

        if (created) {
            logger.info(
                'ECONOMIA',
                `Conta criada — UserId: ${userId}, GuildId: ${guildId}`,
            );
        }

        return storedBalance;
    };
};
