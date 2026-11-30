import {
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import Level from '../../models/userGuildLevel';
import UserLevel from '../../models/userLevel';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

const levelDisableCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('level-disable')
        .setDescription('Desativa o sistema de level do servidor ')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    async execute(interaction) {
        if (!interaction.guild) return;

        const guildId = interaction.guild.id;

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const existingLevel = await Level.findOne({ where: { guildId } });

        if (!existingLevel) {
            return await interaction.editReply({
                content: 'Sistema de level nao esta ativo.',
            });
        }

        try {
            await Level.destroy({ where: { guildId } });
            await UserLevel.destroy({ where: { guildId } });

            return interaction.editReply({
                content: 'Sistema desabilitado.',
            });
        } catch (error) {
            await interaction.editReply({
                content:
                    'Ocorreu um erro na configuracao do sistema de level, fale com o administrador. :pleading_face: ',
            });
            logger.error('LEVEL', 'Erro no comando /level-disable:', error);
        }
    },
};

export default levelDisableCommand;
