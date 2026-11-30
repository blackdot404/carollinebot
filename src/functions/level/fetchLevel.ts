import type { Client } from 'discord.js';
import UserLevel from '../../models/userLevel';
import { logger } from '../../utils/logger';

export default (client: Client): void => {
    // shortcut: findOrCreate reduces races; add a DB unique index on (userId, guildId) when running migrations
    client.fetchLevel = async (userId: string, guildId: string) => {
        const [storedLevel, created] = await UserLevel.findOrCreate({
            where: { userId, guildId },
            defaults: { userId, guildId },
        });

        if (created) {
            logger.info(
                'LEVEL',
                `Registro criado — UserId: ${userId}, GuildId: ${guildId}`,
            );
        }

        return storedLevel;
    };
};
