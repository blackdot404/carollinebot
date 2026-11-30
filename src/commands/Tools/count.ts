import {
    EmbedBuilder,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import guildMemberCount from '../../models/guildMemberCount';
import type { Command } from '../../types';

const countCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('count')
        .setDescription(
            'Seta o canal de voz para contar a quantidade de pessoas no servidor do discord.',
        )
        .addChannelOption((option) =>
            option
                .setName('canal')
                .setDescription(
                    'Canal de voz que ira atualizar a quantidade de membros.',
                )
                .setRequired(true),
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    async execute(interaction) {
        if (!interaction.guild) return;

        const channelId = interaction.options.getChannel('canal', true);

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const userMemberCount = await guildMemberCount.findOne({
            where: { guildId: interaction.guild.id },
        });

        if (!userMemberCount) {
            await guildMemberCount.create({
                guildId: interaction.guild.id,
                channelId: channelId.id,
            });

            const embed = new EmbedBuilder()
                .setDescription(
                    '🥰 Canal de voz para contagem de membro setado!',
                )
                .setTimestamp()
                .setColor(10944512);

            return interaction.editReply({
                embeds: [embed],
            });
        }

        await guildMemberCount.update(
            {
                guildId: interaction.guild.id,
                channelId: channelId.id,
            },
            { where: { guildId: interaction.guild.id } },
        );

        const embed = new EmbedBuilder()
            .setDescription(
                '🥰 Canal de voz para contagem de membro atualizado!',
            )
            .setTimestamp()
            .setColor(10944512);

        return interaction.editReply({
            embeds: [embed],
        });
    },
};

export default countCommand;
