import {
    AttachmentBuilder,
    Client,
    EmbedBuilder,
    type MessageMentionOptions,
} from 'discord.js';
import guildBdoBossConfig, {
    type GuildBdoBossConfigModel,
} from '../models/guildBdoBossConfig';
import { type BossAlertMatch, findAlertsAt, loadBossData } from './bdoBosses';
import {
    BOSS_ICON_ATTACHMENT_URL,
    BOSS_ICON_FILENAME,
    renderBossIconBuffer,
} from './bdoBossIcons';
import { logger } from './logger';

export const BOSS_CHECK_INTERVAL_MS = 30_000;
const MAX_SENT_ALERT_KEYS = 500;

let schedulerTimer: NodeJS.Timeout | null = null;
let isChecking = false;
const sentAlertKeys = new Set<string>();

function pruneSentAlertKeys(): void {
    while (sentAlertKeys.size > MAX_SENT_ALERT_KEYS) {
        const oldestKey = sentAlertKeys.values().next().value;
        if (oldestKey === undefined) break;
        sentAlertKeys.delete(oldestKey);
    }
}

export function buildBossAlertEmbed(
    alert: BossAlertMatch,
    thumbnailUrl?: string,
): EmbedBuilder {
    const bossList = alert.bosses.join(', ');
    const isPre5 = alert.type === 'pre5';

    const embed = new EmbedBuilder()
        .setColor(isPre5 ? 0xf39c12 : 0xe74c3c)
        .setTitle(
            isPre5
                ? '⏳ Boss do Black Desert em 5 minutos!'
                : '⚔️ Boss do Black Desert nasceu agora!',
        )
        .setDescription(
            isPre5
                ? `Prepare-se! **${bossList}** vai nascer às **${alert.time}**.`
                : `**${bossList}** nasceu agora às **${alert.time}**!`,
        )
        .addFields(
            { name: 'Região', value: alert.region, inline: true },
            { name: 'Horário', value: alert.time, inline: true },
            { name: 'Boss(es)', value: bossList, inline: false },
        )
        .setTimestamp();

    if (thumbnailUrl) {
        embed.setThumbnail(thumbnailUrl);
    }

    return embed;
}

export async function checkAndSendBossAlerts(
    client: Client,
    now: Date = new Date(),
): Promise<void> {
    if (isChecking) return;
    isChecking = true;

    try {
        const configs = await guildBdoBossConfig.findAll();
        if (configs.length === 0) return;

        const bossData = loadBossData();
        const configsByRegion = new Map<string, GuildBdoBossConfigModel[]>();

        for (const config of configs) {
            const region = config.region || 'SA';
            const group = configsByRegion.get(region);
            if (group) {
                group.push(config);
            } else {
                configsByRegion.set(region, [config]);
            }
        }

        for (const [region, regionConfigs] of configsByRegion) {
            const alerts = findAlertsAt(bossData, region, now);
            if (alerts.length === 0) continue;

            for (const alert of alerts) {
                let iconBuffer: Buffer | null = null;
                try {
                    iconBuffer = await renderBossIconBuffer(alert.bosses);
                } catch (error) {
                    logger.warn(
                        'BDO-BOSS',
                        `Erro ao gerar ícone de boss para alerta [${alert.bosses.join(', ')}]:`,
                        error,
                    );
                }

                const embed = buildBossAlertEmbed(
                    alert,
                    iconBuffer ? BOSS_ICON_ATTACHMENT_URL : undefined,
                );

                for (const config of regionConfigs) {
                    const key = `${config.guildId}:${alert.region}:${alert.dateKey}:${alert.time}:${alert.type}`;
                    if (sentAlertKeys.has(key)) continue;

                    sentAlertKeys.add(key);
                    pruneSentAlertKeys();

                    try {
                        const channel =
                            client.channels.cache.get(config.channelId) ??
                            (await client.channels
                                .fetch(config.channelId)
                                .catch(() => null));

                        if (!channel || !channel.isSendable()) {
                            logger.warn(
                                'BDO-BOSS',
                                `Canal inválido ou sem permissão de envio (${config.channelId}) na guild ${config.guildId}.`,
                            );
                            continue;
                        }

                        const mention = config.roleId
                            ? `<@&${config.roleId}>`
                            : '@here';
                        const allowedMentions: MessageMentionOptions =
                            config.roleId
                                ? { roles: [config.roleId] }
                                : { parse: ['everyone'] };

                        const files = iconBuffer
                            ? [
                                  new AttachmentBuilder(iconBuffer, {
                                      name: BOSS_ICON_FILENAME,
                                  }),
                              ]
                            : undefined;

                        await channel.send({
                            content: mention,
                            embeds: [embed],
                            files,
                            allowedMentions,
                        });
                    } catch (error) {
                        logger.error(
                            'BDO-BOSS',
                            `Erro ao enviar alerta de boss para guild ${config.guildId} (canal ${config.channelId}):`,
                            error,
                        );
                    }
                }
            }
        }
    } finally {
        isChecking = false;
    }
}

export function startBdoBossScheduler(client: Client): void {
    if (schedulerTimer) return;

    checkAndSendBossAlerts(client).catch((error) =>
        logger.error(
            'BDO-BOSS',
            'Erro ao verificar alertas de boss na inicialização:',
            error,
        ),
    );

    schedulerTimer = setInterval(() => {
        checkAndSendBossAlerts(client).catch((error) =>
            logger.error(
                'BDO-BOSS',
                'Erro no agendador de alertas de boss:',
                error,
            ),
        );
    }, BOSS_CHECK_INTERVAL_MS);
}
