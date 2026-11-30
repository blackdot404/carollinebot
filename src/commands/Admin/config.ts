import {
    EmbedBuilder,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import userGuild from '../../models/userGuild';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

const configCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('config')
        .setDescription('Configura algumas informações basicas para o bot.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption((option) =>
            option
                .setName('canal-boasvindas')
                .setDescription('Canal de mensagem de boas vidas.')
                .setRequired(true),
        )
        .addChannelOption((option) =>
            option
                .setName('canal-regras')
                .setDescription('Canal com as regras do servidor.')
                .setRequired(true),
        )
        .addRoleOption((option) =>
            option
                .setName('cargo')
                .setDescription(
                    'Seta o cargo que o usuario irá receber quando concordar com as regras.',
                )
                .setRequired(true),
        )
        .addStringOption((option) =>
            option
                .setName('mensagem')
                .setDescription('Seta a mensagem de boas vindas.')
                .setRequired(true),
        ),
    async execute(interaction) {
        if (!interaction.guild) return;

        const { options } = interaction;
        const Channel = options.getChannel('canal-boasvindas', true);
        const Msg = options.getString('mensagem', true);
        const Role = options.getRole('cargo', true);
        const RoleChannel = options.getChannel('canal-regras', true);

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const embedSucess = new EmbedBuilder()
            .setDescription('🥰 Configuração inicial efetuada!!')
            .setColor(0x0099ff);

        const embedFailed = new EmbedBuilder()
            .setDescription(
                '🤫 Você não possui a permissão necessaria para esse procedimento.',
            )
            .setColor(10944512);

        if (
            !interaction.guild.members.me?.permissions.has(
                PermissionFlagsBits.SendMessages,
            )
        ) {
            await interaction.editReply({
                embeds: [embedFailed],
            });
            return;
        }

        const data = await userGuild.findOne({
            where: { Guild: interaction.guild.id },
        });

        if (!data) {
            await userGuild
                .create({
                    Guild: interaction.guild.id,
                    Channel: Channel.id,
                    RoleChannel: RoleChannel.id,
                    Msg,
                    Role: Role.id,
                })
                .then(() =>
                    interaction.editReply({
                        embeds: [embedSucess],
                    }),
                )
                .catch((err: unknown) => {
                    logger.error(
                        'CONFIG',
                        'Erro ao salvar configuração inicial:',
                        err,
                    );
                    return interaction.editReply({
                        embeds: [embedFailed],
                    });
                });
        } else {
            await userGuild
                .update(
                    {
                        Channel: Channel.id,
                        RoleChannel: RoleChannel.id,
                        Msg,
                        Role: Role.id,
                    },
                    { where: { Guild: interaction.guild.id } },
                )
                .then(() =>
                    interaction.editReply({
                        embeds: [embedSucess],
                    }),
                )
                .catch((err: unknown) => {
                    logger.error(
                        'CONFIG',
                        'Erro ao atualizar configuração inicial:',
                        err,
                    );
                    return interaction.editReply({
                        embeds: [embedFailed],
                    });
                });
        }
    },
};

export default configCommand;
