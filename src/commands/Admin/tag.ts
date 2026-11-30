import {
    EmbedBuilder,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import userReacts from '../../models/userReacts';
import guildReactConfig from '../../models/guildReactConfig';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

export interface ParsedCustomEmoji {
    name: string;
    id: string;
}

export function parseCustomEmoji(input: string): ParsedCustomEmoji | null {
    const match = /^<a?:([a-zA-Z0-9_]+):(\d+)>$/.exec(input.trim());
    return match ? { name: match[1], id: match[2] } : null;
}

const tagCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('tag')
        .setDescription('Configura o sistema de cargo do bot.')
        .addSubcommand((subcommand) =>
            subcommand
                .setName('add')
                .setDescription('Adiciona emoji ao sistema de reação.')
                .addStringOption((option) =>
                    option
                        .setName('emoji')
                        .setDescription('Insira o ID do emoji')
                        .setRequired(true),
                )
                .addRoleOption((option) =>
                    option
                        .setName('cargo')
                        .setDescription(
                            'Insira o cargo que irá receber esse emoji',
                        )
                        .setRequired(true),
                )
                .addIntegerOption((option) =>
                    option
                        .setName('grupo')
                        .setDescription(
                            'Inserir um id para agrupar o sistema de tag',
                        )
                        .setRequired(true),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('rm')
                .setDescription('Remove emoji do sistema de reação.')
                .addStringOption((option) =>
                    option
                        .setName('emoji')
                        .setDescription('Insira o ID do emoji')
                        .setRequired(true),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('at')
                .setDescription(
                    'Ativa o sistema de reação de um grupo especifico.',
                )
                .addIntegerOption((option) =>
                    option
                        .setName('grupo')
                        .setDescription('Insira o grupo que deseja ativar')
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('titulo')
                        .setDescription(
                            'Insira um titulo para o sistema de reacao.',
                        )
                        .setRequired(true),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('config')
                .setDescription(
                    'Configura o canal de texto para emoji, um canal por servidor.',
                )
                .addChannelOption((option) =>
                    option
                        .setName('canal')
                        .setDescription('Insira o canal de texto')
                        .setRequired(true),
                ),
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
    async execute(interaction, client) {
        if (!interaction.guild) return;

        const guildId = interaction.guild.id;
        const subcommand = interaction.options.getSubcommand();

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const userData = await guildReactConfig.findOne({
            where: { guildId },
        });

        switch (subcommand) {
            case 'add': {
                const rawEmoji = interaction.options.getString('emoji', true);
                const idRole = interaction.options.getRole('cargo', true);
                const idGroup = interaction.options.getInteger('grupo', true);
                const parsedEmoji = parseCustomEmoji(rawEmoji);

                if (!parsedEmoji) {
                    await interaction.editReply({
                        content:
                            '👎 Informe um emoji personalizado válido do servidor (ex: `<:nome:123456789>`).',
                    });
                    break;
                }

                if (userData === null) {
                    const embedFailed = new EmbedBuilder()
                        .setDescription(
                            '🤖 Você ainda não configurou o bot, use o comando /tag config',
                        )
                        .setColor(10944512);

                    await interaction.editReply({
                        embeds: [embedFailed],
                    });
                    break;
                }

                const userReact = await userReacts.findOne({
                    attributes: ['idEmoji'],
                    where: { idGuild: guildId, idEmoji: parsedEmoji.id },
                });

                const embedFailed = new EmbedBuilder()
                    .setDescription(
                        '👎 Você está tentando inserir um Emoji que já está cadastrado.',
                    )
                    .setColor(10944512);
                const embedSucess = new EmbedBuilder()
                    .setDescription('🌌 Emoji & Cargo cadastrado com sucesso!!')
                    .setColor(0x0099ff);

                if (userReact) {
                    await interaction.editReply({
                        embeds: [embedFailed],
                    });
                    break;
                }

                await userReacts
                    .create({
                        idEmoji: parsedEmoji.id,
                        strName: parsedEmoji.name,
                        idRole: idRole.id,
                        strRole: idRole.name,
                        idGroup,
                        idGuild: userData.guildId,
                    })
                    .then(() =>
                        interaction.editReply({
                            embeds: [embedSucess],
                        }),
                    )
                    .catch((err: unknown) => {
                        logger.error('TAG', 'Erro ao cadastrar emoji:', err);
                        return interaction.editReply({
                            content:
                                'Erro na importação por gentileza procurar um administrador.',
                        });
                    });
                break;
            }
            case 'rm': {
                const rawEmoji = interaction.options.getString('emoji', true);
                const parsedEmoji = parseCustomEmoji(rawEmoji);

                if (!parsedEmoji) {
                    await interaction.editReply({
                        content:
                            '👎 Informe um emoji personalizado válido do servidor (ex: `<:nome:123456789>`).',
                    });
                    break;
                }

                const userReact = await userReacts.findOne({
                    attributes: ['idEmoji'],
                    where: { idGuild: guildId, idEmoji: parsedEmoji.id },
                });

                const embedFailed = new EmbedBuilder()
                    .setDescription(
                        '👎 Esse emoji não está cadastrado no sistema.',
                    )
                    .setColor(10944512);
                const embedSucess = new EmbedBuilder()
                    .setDescription('🧺 Emoji apagado com sucesso.')
                    .setColor(0x0099ff);

                if (!userReact) {
                    await interaction.editReply({
                        embeds: [embedFailed],
                    });
                    break;
                }

                await userReacts
                    .destroy({
                        where: { idGuild: guildId, idEmoji: parsedEmoji.id },
                    })
                    .then(() =>
                        interaction.editReply({
                            embeds: [embedSucess],
                        }),
                    );
                break;
            }
            case 'at': {
                const idGroup = interaction.options.getInteger('grupo', true);
                const tituloEmbed = interaction.options.getString(
                    'titulo',
                    true,
                );

                const userReact = await userReacts.findAll({
                    attributes: ['idGuild', 'idEmoji', 'idRole', 'strName'],
                    where: { idGuild: interaction.guild.id, idGroup },
                });

                if (userReact.length === 0) {
                    await interaction.editReply({
                        content: '👎 Nenhum emoji encontrado para esse grupo.',
                    });
                    break;
                }

                if (userData === null) {
                    const embedFailed = new EmbedBuilder()
                        .setDescription(
                            '🤖 Você ainda não configurou o bot, use o comando /tag config',
                        )
                        .setColor(10944512);

                    await interaction.editReply({
                        embeds: [embedFailed],
                    });
                    break;
                }

                const channel = client.channels.cache.get(userData.channelId);
                if (!channel || !channel.isSendable()) {
                    await interaction.editReply({
                        content:
                            '🤖 Não foi possível encontrar o canal de reações configurado.',
                    });
                    break;
                }

                const embedSucessEmojis = new EmbedBuilder()
                    .setTitle(tituloEmbed)
                    .setDescription(
                        userReact
                            .map(
                                (item) =>
                                    `<:${item.strName}:${item.idEmoji}> <@&${item.idRole}>`,
                            )
                            .join('\n'),
                    )
                    .setColor(0x0099ff)
                    .setTimestamp();

                const messageId = await channel.send({
                    embeds: [embedSucessEmojis],
                });

                for (const item of userReact) {
                    const emoji = interaction.guild.emojis.cache.get(
                        item.idEmoji,
                    );
                    if (!emoji) continue;

                    messageId
                        .react(emoji)
                        .then(() =>
                            logger.info(
                                'TAG',
                                `Reagindo à mensagem ${messageId.id} com emoji ${item.idEmoji}.`,
                            ),
                        )
                        .catch((err: unknown) =>
                            logger.error(
                                'TAG',
                                `Erro ao reagir à mensagem ${messageId.id}:`,
                                err,
                            ),
                        );
                }

                await interaction.editReply({
                    content: '🎉 Sistema de reações ativado com sucesso!',
                });

                break;
            }
            case 'config': {
                const channelId = interaction.options.getChannel('canal', true);

                if (!userData) {
                    await guildReactConfig.create({
                        guildId: interaction.guild.id,
                        channelId: channelId.id,
                    });

                    await interaction.editReply({
                        content: '🎉 Canal de reações configurado com sucesso!',
                    });

                    break;
                }

                await guildReactConfig.update(
                    { channelId: channelId.id },
                    { where: { guildId: interaction.guild.id } },
                );

                await interaction.editReply({
                    content: '🎉 Canal de reações atualizado com sucesso!',
                });

                break;
            }
            default:
                break;
        }
    },
};

export default tagCommand;
