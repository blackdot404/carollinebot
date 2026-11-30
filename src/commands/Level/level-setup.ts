import {
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import level from '../../models/userGuildLevel';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

const levelSetupCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('level-setup')
        .setDescription('Configura o sistema de level no servidor.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption((option) =>
            option
                .setName('canal')
                .setDescription('Canal que será enviado as mensagens de xp.')
                .setRequired(true),
        )
        .addBooleanOption((option) =>
            option
                .setName('embed')
                .setDescription('Enviar as mensagem de levelUp como embed.')
                .setRequired(false),
        ),
    async execute(interaction) {
        if (!interaction.guild) return;

        try {
            const channel = interaction.options.getChannel('canal', true);
            const useEmbed = interaction.options.getBoolean('embed') ?? false;
            const guildId = interaction.guild.id;
            const channelId = channel.id;

            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const existingLevel = await level.findOne({
                where: { guildId },
            });

            if (existingLevel) {
                await level.update(
                    {
                        channelId,
                        useEmbed,
                    },
                    { where: { guildId } },
                );

                return await interaction.editReply({
                    content:
                        'Sistema de level atualizado com sucesso. :thumbsup:',
                });
            }

            await level.create({
                guildId,
                channelId,
                useEmbed,
            });

            return await interaction.editReply({
                content: 'Sistema de level configurado com sucesso. :thumbsup:',
            });
        } catch (error) {
            await interaction.editReply({
                content:
                    'Ocorreu um erro na configuracao do sistema de level, fale com o administrador. :pleading_face: ',
            });
            logger.error('LEVEL', 'Erro no comando /level-setup:', error);
        }
    },
};

export default levelSetupCommand;
