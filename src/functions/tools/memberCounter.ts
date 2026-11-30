import type { Client } from 'discord.js';
import guildMemberCount from '../../models/guildMemberCount';
import { logger } from '../../utils/logger';

export default (client: Client): void => {
    client.memberCounter = async (guildId: string) => {
        const data = await guildMemberCount.findOne({
            where: { guildId },
        });

        if (!data) return;

        const { channelId } = data;
        const guild = client.guilds.cache.get(guildId);
        if (!guild) {
            logger.warn('COUNTER', `Guild ${guildId} não encontrada no cache.`);
            return;
        }

        const memberCount = guild.memberCount;

        const channel = guild.channels.cache.get(channelId);
        if (!channel) {
            logger.warn(
                'COUNTER',
                `Canal ${channelId} não encontrado na guild ${guildId}.`,
            );
            return;
        }

        try {
            await channel.setName(`👥Membros: ${memberCount.toLocaleString()}`);
            logger.info(
                'COUNTER',
                `Canal atualizado para guild ${guildId} (membros: ${memberCount}).`,
            );
        } catch (err) {
            logger.error(
                'COUNTER',
                `Erro ao atualizar canal ${channelId}:`,
                err,
            );
        }
    };
};
