import userGuild from '../../models/userGuild';
import type { BotEvent } from '../../types';
import { logger } from '../../utils/logger';

const guildDelete: BotEvent<'guildDelete'> = {
    name: 'guildDelete',
    async execute(guild) {
        await userGuild.destroy({ where: { Guild: guild.id } });

        logger.info(
            'DATABASE',
            `Guilda apagada do banco de dados '${guild.name}'.`,
        );
    },
};

export default guildDelete;
