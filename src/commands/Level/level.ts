import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Rank } from 'canvafy';
import Level from '../../models/userGuildLevel';
import UserLevel from '../../models/userLevel';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

const levelCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('level')
        .setDescription('Mostra seu level'),
    async execute(interaction, client) {
        if (!interaction.guild) return;

        const guildId = interaction.guild.id;
        const userId = interaction.user.id;

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const existingLevel = await Level.findOne({ where: { guildId } });

        if (!existingLevel) {
            return await interaction.editReply({
                content: 'Sistema de level nao esta ativo.',
            });
        }

        try {
            const level = await UserLevel.findOne({
                where: { guildId, userId },
            });

            if (!level) {
                return await interaction.editReply({
                    content: 'Voce tem que interagir para ganhar level.',
                });
            }

            const nextLevelExp = await client.nextLevelUp(level.userLevel);
            const userRank = await client.getUserWithRank(userId, guildId);

            if (!userRank) {
                return await interaction.editReply({
                    content: 'Voce tem que interagir para ganhar level.',
                });
            }

            const rank = await new Rank()
                .setAvatar(
                    interaction.user.displayAvatarURL({
                        forceStatic: true,
                        extension: 'png',
                    }),
                )
                .setBackground(
                    'image',
                    'https://raw.githubusercontent.com/blackdot404/carollinebot/ea2a029b88e1e53c6cbd0ca1e6b177542e8e0a7b/src/img/bg_level.png',
                )
                .setUsername(interaction.user.username)
                .setLevel(level.userLevel)
                .setBarColor('#9b59b6')
                .setRank(userRank.position)
                .setCurrentXp(level.userXp)
                .setRequiredXp(nextLevelExp)
                .build();

            return interaction.editReply({
                files: [
                    {
                        attachment: rank,
                        name: `rank-${userId}.png`,
                    },
                ],
            });
        } catch (error) {
            await interaction.editReply({
                content:
                    'Ocorreu um erro no sistema de level, fale com o administrador. :pleading_face: ',
            });
            logger.error('LEVEL', 'Erro no comando /level:', error);
        }
    },
};

export default levelCommand;
