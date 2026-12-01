import {
    ChannelType,
    EmbedBuilder,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import guildBdoBossConfig from '../../models/guildBdoBossConfig';
import type { Command } from '../../types';
import {
    addBossSchedule,
    type BdoBossData,
    DAY_KEYS,
    DAY_LABELS_PT,
    type DayKey,
    type DaySchedule,
    getNextBossSpawn,
    isBotOwner,
    loadBossData,
    removeBossSchedule,
} from '../../utils/bdoBosses';
import { createBossIconAttachment } from '../../utils/bdoBossIcons';

const DAY_CHOICES = DAY_KEYS.map((key) => ({
    name: DAY_LABELS_PT[key],
    value: key,
}));

const EMBED_COLOR_PRIMARY = 0xe67e22;
const EMBED_COLOR_SUCCESS = 0x2ecc71;
const EMBED_COLOR_INFO = 0x3498db;
const MAX_FIELD_VALUE_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 4096;

function resolveRegionKey(
    data: BdoBossData,
    input: string | null | undefined,
): string | null {
    const candidate = (input ?? 'SA').trim().toUpperCase();
    const matched = Object.keys(data.regions).find(
        (region) => region.toUpperCase() === candidate,
    );
    return matched ?? null;
}

function truncateText(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength - 3)}...`;
}

function formatDayScheduleLines(daySchedule: DaySchedule | undefined): string {
    if (!daySchedule) return '_Nenhum boss agendado._';

    const entries = Object.entries(daySchedule)
        .filter(([, bosses]) => Array.isArray(bosses) && bosses.length > 0)
        .sort(([a], [b]) => a.localeCompare(b));

    if (entries.length === 0) return '_Nenhum boss agendado._';

    return entries
        .map(([time, bosses]) => `**${time}** — ${bosses.join(', ')}`)
        .join('\n');
}

const bossCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('boss')
        .setDescription(
            'Configura e consulta alertas de World Bosses do Black Desert.',
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('config')
                .setDescription(
                    'Define o canal e a região para os alertas de boss.',
                )
                .addChannelOption((option) =>
                    option
                        .setName('canal')
                        .setDescription('Canal onde os alertas serão enviados.')
                        .addChannelTypes(
                            ChannelType.GuildText,
                            ChannelType.GuildAnnouncement,
                        )
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('regiao')
                        .setDescription('Região do servidor (padrão: SA)')
                        .setRequired(false),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('cargo')
                .setDescription(
                    'Define o cargo mencionado nos alertas (vazio para @here).',
                )
                .addRoleOption((option) =>
                    option
                        .setName('cargo')
                        .setDescription(
                            'Cargo a mencionar nos alertas (deixe vazio para usar @here).',
                        )
                        .setRequired(false),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('desativar')
                .setDescription(
                    'Desativa os alertas de World Boss neste servidor.',
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('status')
                .setDescription(
                    'Mostra a configuração atual dos alertas de boss do servidor.',
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('proximo')
                .setDescription('Mostra o próximo World Boss que vai nascer.'),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('horarios')
                .setDescription('Lista os horários dos World Bosses.')
                .addStringOption((option) =>
                    option
                        .setName('dia')
                        .setDescription('Dia da semana para consultar.')
                        .addChoices(...DAY_CHOICES)
                        .setRequired(false),
                )
                .addStringOption((option) =>
                    option
                        .setName('regiao')
                        .setDescription('Região do servidor (padrão: SA)')
                        .setRequired(false),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('add')
                .setDescription(
                    'Adiciona um boss à tabela de horários (apenas dono do bot).',
                )
                .addStringOption((option) =>
                    option
                        .setName('dia')
                        .setDescription('Dia da semana.')
                        .addChoices(...DAY_CHOICES)
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('hora')
                        .setDescription('Horário no formato HH:MM.')
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('boss')
                        .setDescription('Nome do boss.')
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('regiao')
                        .setDescription('Região do servidor (padrão: SA)')
                        .setRequired(false),
                ),
        )
        .addSubcommand((subcommand) =>
            subcommand
                .setName('rm')
                .setDescription(
                    'Remove um boss da tabela de horários (apenas dono do bot).',
                )
                .addStringOption((option) =>
                    option
                        .setName('dia')
                        .setDescription('Dia da semana.')
                        .addChoices(...DAY_CHOICES)
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('hora')
                        .setDescription('Horário no formato HH:MM.')
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('boss')
                        .setDescription('Nome do boss.')
                        .setRequired(true),
                )
                .addStringOption((option) =>
                    option
                        .setName('regiao')
                        .setDescription('Região do servidor (padrão: SA)')
                        .setRequired(false),
                ),
        ),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        if (!interaction.guild) {
            await interaction.reply({
                content: 'Este comando só pode ser usado em um servidor.',
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        const guildId = interaction.guild.id;
        const isAdmin = Boolean(
            interaction.memberPermissions?.has(
                PermissionFlagsBits.Administrator,
            ),
        );

        switch (subcommand) {
            case 'config': {
                if (!isAdmin) {
                    await interaction.reply({
                        content:
                            '🔒 Apenas administradores podem configurar os alertas de boss.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const channel = interaction.options.getChannel('canal', true);
                const rawRegion = interaction.options.getString('regiao');
                const bossData = loadBossData();
                const region = resolveRegionKey(bossData, rawRegion);

                if (!region) {
                    const available = Object.keys(bossData.regions).join(', ');
                    await interaction.reply({
                        content: `❌ Região inválida. Regiões disponíveis: **${available}**.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const existing = await guildBdoBossConfig.findOne({
                    where: { guildId },
                });

                let currentRoleId: string | null = null;
                if (existing) {
                    currentRoleId = existing.roleId ?? null;
                    await existing.update({
                        channelId: channel.id,
                        region,
                    });
                } else {
                    await guildBdoBossConfig.create({
                        guildId,
                        channelId: channel.id,
                        roleId: null,
                        region,
                    });
                }

                const mentionLabel = currentRoleId
                    ? `<@&${currentRoleId}>`
                    : '@here';

                const embed = new EmbedBuilder()
                    .setColor(EMBED_COLOR_SUCCESS)
                    .setTitle('✅ Alertas de Boss Configurados')
                    .addFields(
                        {
                            name: 'Canal',
                            value: `<#${channel.id}>`,
                            inline: true,
                        },
                        { name: 'Região', value: region, inline: true },
                        {
                            name: 'Menção atual',
                            value: mentionLabel,
                            inline: true,
                        },
                    )
                    .setTimestamp();

                await interaction.reply({
                    embeds: [embed],
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            case 'cargo': {
                if (!isAdmin) {
                    await interaction.reply({
                        content:
                            '🔒 Apenas administradores podem alterar o cargo dos alertas de boss.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const existing = await guildBdoBossConfig.findOne({
                    where: { guildId },
                });

                if (!existing) {
                    await interaction.reply({
                        content:
                            '⚠️ Os alertas ainda não foram configurados neste servidor. Use `/boss config` primeiro.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const role = interaction.options.getRole('cargo');
                const newRoleId = role ? role.id : null;
                await existing.update({ roleId: newRoleId });

                const mentionLabel = newRoleId ? `<@&${newRoleId}>` : '@here';
                await interaction.reply({
                    content: `✅ Menção dos alertas atualizada para ${mentionLabel}.`,
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            case 'desativar': {
                if (!isAdmin) {
                    await interaction.reply({
                        content:
                            '🔒 Apenas administradores podem desativar os alertas de boss.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const deleted = await guildBdoBossConfig.destroy({
                    where: { guildId },
                });

                await interaction.reply({
                    content:
                        deleted > 0
                            ? '🔕 Alertas de World Boss desativados neste servidor.'
                            : 'ℹ️ Os alertas de World Boss já estavam desativados neste servidor.',
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            case 'status': {
                const config = await guildBdoBossConfig.findOne({
                    where: { guildId },
                });

                if (!config) {
                    await interaction.reply({
                        content:
                            'ℹ️ Os alertas de World Boss ainda não foram configurados neste servidor. Um administrador pode usar `/boss config`.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const bossData = loadBossData();
                const region = config.region || 'SA';
                const nextSpawn = getNextBossSpawn(bossData, region);
                const mentionLabel = config.roleId
                    ? `<@&${config.roleId}>`
                    : '@here';

                const nextValue = nextSpawn
                    ? `**${nextSpawn.bosses.join(', ')}**\n${DAY_LABELS_PT[nextSpawn.dayKey]} às **${nextSpawn.time}** (<t:${nextSpawn.timestampUnix}:R>)`
                    : 'Nenhum horário cadastrado para esta região.';

                const icon = nextSpawn
                    ? await createBossIconAttachment(nextSpawn.bosses)
                    : null;

                const embed = new EmbedBuilder()
                    .setColor(EMBED_COLOR_INFO)
                    .setTitle('📋 Status dos Alertas de World Boss')
                    .addFields(
                        {
                            name: 'Canal',
                            value: `<#${config.channelId}>`,
                            inline: true,
                        },
                        {
                            name: 'Menção',
                            value: mentionLabel,
                            inline: true,
                        },
                        { name: 'Região', value: region, inline: true },
                        {
                            name: 'Próximo Boss',
                            value: nextValue,
                            inline: false,
                        },
                    )
                    .setTimestamp();

                if (icon) {
                    embed.setThumbnail(icon.thumbnailUrl);
                }

                await interaction.reply({
                    embeds: [embed],
                    files: icon ? [icon.attachment] : [],
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            case 'proximo': {
                const config = await guildBdoBossConfig.findOne({
                    where: { guildId },
                });
                const bossData = loadBossData();
                const region =
                    resolveRegionKey(bossData, config?.region) ?? 'SA';
                const nextSpawn = getNextBossSpawn(bossData, region);

                if (!nextSpawn) {
                    await interaction.reply({
                        content: `⚠️ Nenhum boss encontrado na agenda da região **${region}**.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const icon = await createBossIconAttachment(nextSpawn.bosses);

                const embed = new EmbedBuilder()
                    .setColor(EMBED_COLOR_PRIMARY)
                    .setTitle('⚔️ Próximo World Boss do Black Desert')
                    .setDescription(`**${nextSpawn.bosses.join(', ')}**`)
                    .addFields(
                        { name: 'Região', value: region, inline: true },
                        {
                            name: 'Dia',
                            value: DAY_LABELS_PT[nextSpawn.dayKey],
                            inline: true,
                        },
                        {
                            name: 'Horário',
                            value: `${nextSpawn.time} (<t:${nextSpawn.timestampUnix}:R>)`,
                            inline: true,
                        },
                    )
                    .setTimestamp();

                if (icon) {
                    embed.setThumbnail(icon.thumbnailUrl);
                }

                await interaction.reply({
                    embeds: [embed],
                    files: icon ? [icon.attachment] : [],
                });
                return;
            }

            case 'horarios': {
                const bossData = loadBossData();
                const rawDay = interaction.options.getString(
                    'dia',
                ) as DayKey | null;
                const rawRegion = interaction.options.getString('regiao');

                let region: string | null;
                if (rawRegion) {
                    region = resolveRegionKey(bossData, rawRegion);
                    if (!region) {
                        const available = Object.keys(bossData.regions).join(
                            ', ',
                        );
                        await interaction.reply({
                            content: `❌ Região inválida. Regiões disponíveis: **${available}**.`,
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }
                } else {
                    const config = await guildBdoBossConfig.findOne({
                        where: { guildId },
                    });
                    region = resolveRegionKey(bossData, config?.region) ?? 'SA';
                }

                const regionSchedule = bossData.regions[region];
                if (!regionSchedule) {
                    await interaction.reply({
                        content: `⚠️ Região **${region}** não encontrada.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                if (rawDay) {
                    const formatted = formatDayScheduleLines(
                        regionSchedule.schedule[rawDay],
                    );
                    const embed = new EmbedBuilder()
                        .setColor(EMBED_COLOR_PRIMARY)
                        .setTitle(
                            `📅 Horários de World Boss — ${DAY_LABELS_PT[rawDay]} (${region})`,
                        )
                        .setDescription(
                            truncateText(formatted, MAX_DESCRIPTION_LENGTH),
                        )
                        .setFooter({
                            text: `Fuso horário: ${regionSchedule.timezone}`,
                        })
                        .setTimestamp();

                    await interaction.reply({ embeds: [embed] });
                    return;
                }

                const embed = new EmbedBuilder()
                    .setColor(EMBED_COLOR_PRIMARY)
                    .setTitle(`📅 Tabela Semanal de World Bosses (${region})`)
                    .setFooter({
                        text: `Fuso horário: ${regionSchedule.timezone}`,
                    })
                    .setTimestamp();

                for (const dayKey of DAY_KEYS) {
                    const formatted = formatDayScheduleLines(
                        regionSchedule.schedule[dayKey],
                    );
                    embed.addFields({
                        name: DAY_LABELS_PT[dayKey],
                        value: truncateText(formatted, MAX_FIELD_VALUE_LENGTH),
                        inline: false,
                    });
                }

                await interaction.reply({ embeds: [embed] });
                return;
            }

            case 'add': {
                if (!isBotOwner(interaction.user.id)) {
                    await interaction.reply({
                        content:
                            '🔒 Apenas o dono do bot pode alterar os horários dos bosses.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const dayKey = interaction.options.getString(
                    'dia',
                    true,
                ) as DayKey;
                const time = interaction.options.getString('hora', true).trim();
                const bossName = interaction.options.getString('boss', true);
                const rawRegion = interaction.options.getString('regiao');
                const bossData = loadBossData();
                const region = resolveRegionKey(bossData, rawRegion);

                if (!region) {
                    const available = Object.keys(bossData.regions).join(', ');
                    await interaction.reply({
                        content: `❌ Região inválida. Regiões disponíveis: **${available}**.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const result = addBossSchedule(region, dayKey, time, bossName);
                if (!result.ok) {
                    await interaction.reply({
                        content: `❌ ${result.reason}`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                await interaction.reply({
                    content: `✅ Boss adicionado em **${region}** — **${DAY_LABELS_PT[dayKey]}** às **${time}**: ${result.bosses.join(', ')}.`,
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            case 'rm': {
                if (!isBotOwner(interaction.user.id)) {
                    await interaction.reply({
                        content:
                            '🔒 Apenas o dono do bot pode alterar os horários dos bosses.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const dayKey = interaction.options.getString(
                    'dia',
                    true,
                ) as DayKey;
                const time = interaction.options.getString('hora', true).trim();
                const bossName = interaction.options.getString('boss', true);
                const rawRegion = interaction.options.getString('regiao');
                const bossData = loadBossData();
                const region = resolveRegionKey(bossData, rawRegion);

                if (!region) {
                    const available = Object.keys(bossData.regions).join(', ');
                    await interaction.reply({
                        content: `❌ Região inválida. Regiões disponíveis: **${available}**.`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const result = removeBossSchedule(
                    region,
                    dayKey,
                    time,
                    bossName,
                );
                if (!result.ok) {
                    await interaction.reply({
                        content: `❌ ${result.reason}`,
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }

                const remainingText =
                    result.bosses.length > 0
                        ? `Restantes nesse horário: ${result.bosses.join(', ')}.`
                        : 'Nenhum boss restante nesse horário.';

                await interaction.reply({
                    content: `✅ Boss removido de **${region}** — **${DAY_LABELS_PT[dayKey]}** às **${time}**. ${remainingText}`,
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
        }
    },
};

export default bossCommand;
