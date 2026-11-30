import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import sequelize from '../../database/connection';
import matchCharacter from '../../models/matchCharacter';
import userMatchRoll from '../../models/userMatchRoll';
import type { Command } from '../../types';
import { fetchRandomCharacter, type JikanCharacter } from '../../utils/jikan';
import { logger } from '../../utils/logger';
import {
    buildMatchEmbed,
    calculateCharacterPrice,
    evaluateRollWindow,
    MATCH_COLLECTOR_TIMEOUT_MS,
    MATCH_EMOJIS,
    MATCH_MAX_ROLLS,
} from '../../utils/matchGame';
import { createPurchaseOffer } from '../../utils/matchOffers';

type ConsumeRollResult =
    | { ok: true; remainingRolls: number; nextResetAt: Date }
    | { ok: false; nextResetAt: Date };

async function consumeRoll(
    guildId: string,
    userId: string,
): Promise<ConsumeRollResult> {
    return sequelize.transaction(async (transaction) => {
        const now = new Date();
        const [record] = await userMatchRoll.findOrCreate({
            where: { guildId, userId },
            defaults: { guildId, userId, rollsUsed: 0, windowStartedAt: now },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        const evaluation = evaluateRollWindow(
            record.rollsUsed,
            record.windowStartedAt,
            now,
        );

        if (evaluation.shouldReset) {
            await record.update(
                { rollsUsed: 1, windowStartedAt: now },
                { transaction },
            );
            return {
                ok: true,
                remainingRolls: MATCH_MAX_ROLLS - 1,
                nextResetAt: evaluation.nextResetAt,
            };
        }

        if (!evaluation.canRoll) {
            return { ok: false, nextResetAt: evaluation.nextResetAt };
        }

        const nextUsed = record.rollsUsed + 1;
        await record.update({ rollsUsed: nextUsed }, { transaction });

        return {
            ok: true,
            remainingRolls: MATCH_MAX_ROLLS - nextUsed,
            nextResetAt: evaluation.nextResetAt,
        };
    });
}

async function refundRoll(guildId: string, userId: string): Promise<void> {
    await sequelize.transaction(async (transaction) => {
        const record = await userMatchRoll.findOne({
            where: { guildId, userId },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (record && record.rollsUsed > 0) {
            await record.update(
                { rollsUsed: record.rollsUsed - 1 },
                { transaction },
            );
        }
    });
}

const VALID_REACTION_EMOJIS: readonly string[] = [
    MATCH_EMOJIS.ACCEPT,
    MATCH_EMOJIS.RETRY,
    MATCH_EMOJIS.REJECT,
];

const matchCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('match')
        .setDescription(
            'Roleta um personagem aleatório da Jikan API para tentar dar match!',
        ),
    async execute(interaction, client) {
        if (!interaction.guild) return;

        const guildId = interaction.guild.id;
        const userId = interaction.user.id;
        const playerTag = interaction.user.username;

        const firstRoll = await consumeRoll(guildId, userId);
        if (!firstRoll.ok) {
            const resetUnix = Math.floor(
                firstRoll.nextResetAt.getTime() / 1000,
            );
            await interaction.reply({
                content: `⏳ Você usou todas as **${MATCH_MAX_ROLLS} tentativas** deste ciclo! Suas tentativas recarregam <t:${resetUnix}:R>.`,
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        await interaction.deferReply();

        let currentChar: JikanCharacter;
        try {
            currentChar = await fetchRandomCharacter();
        } catch (error) {
            await refundRoll(guildId, userId);
            logger.error('MATCH', 'Erro ao consultar Jikan API:', error);
            await interaction.editReply({
                content:
                    '⚠️ Não foi possível buscar um personagem na Jikan API agora. Sua tentativa foi devolvida, tente novamente em instantes!',
            });
            return;
        }

        let remainingRolls = firstRoll.remainingRolls;
        let currentPrice = calculateCharacterPrice(currentChar.favorites);
        let existingOwner = await matchCharacter.findOne({
            where: { guildId, malId: currentChar.malId },
        });

        const initialEmbed = buildMatchEmbed(currentChar, {
            playerTag,
            playerId: userId,
            ownerId: existingOwner?.ownerId ?? null,
            price: existingOwner?.price ?? currentPrice,
            remainingRolls,
        });

        await interaction.editReply({ embeds: [initialEmbed] });
        const message = await interaction.fetchReply();

        for (const emoji of VALID_REACTION_EMOJIS) {
            await message.react(emoji);
        }

        const collector = message.createReactionCollector({
            time: MATCH_COLLECTOR_TIMEOUT_MS,
            filter: (reaction, user) =>
                user.id === userId &&
                VALID_REACTION_EMOJIS.includes(reaction.emoji.name ?? ''),
        });

        let finished = false;
        let busy = false;

        collector.on('collect', async (reaction) => {
            if (busy || finished) return;
            busy = true;

            try {
                const emoji = reaction.emoji.name;

                if (emoji === MATCH_EMOJIS.REJECT) {
                    finished = true;
                    collector.stop('rejected');
                    await interaction.editReply({
                        embeds: [
                            buildMatchEmbed(currentChar, {
                                playerTag,
                                playerId: userId,
                                ownerId: existingOwner?.ownerId ?? null,
                                price: existingOwner?.price ?? currentPrice,
                                remainingRolls,
                                color: 0x95a5a6,
                                statusNote:
                                    '❌ Você recusou este personagem.',
                            }),
                        ],
                    });
                    return;
                }

                if (emoji === MATCH_EMOJIS.RETRY) {
                    const nextRoll = await consumeRoll(guildId, userId);
                    if (!nextRoll.ok) {
                        finished = true;
                        collector.stop('no_rolls');
                        const resetUnix = Math.floor(
                            nextRoll.nextResetAt.getTime() / 1000,
                        );
                        await interaction.editReply({
                            embeds: [
                                buildMatchEmbed(currentChar, {
                                    playerTag,
                                    playerId: userId,
                                    ownerId: existingOwner?.ownerId ?? null,
                                    price:
                                        existingOwner?.price ?? currentPrice,
                                    remainingRolls: 0,
                                    color: 0xe67e22,
                                    statusNote: `⏳ Acabaram suas **${MATCH_MAX_ROLLS} tentativas**! Novas tentativas <t:${resetUnix}:R>.`,
                                }),
                            ],
                        });
                        return;
                    }

                    try {
                        currentChar = await fetchRandomCharacter();
                    } catch (error) {
                        await refundRoll(guildId, userId);
                        logger.error(
                            'MATCH',
                            'Erro ao roletar novo personagem na Jikan API:',
                            error,
                        );
                        await interaction.followUp({
                            content:
                                '⚠️ A Jikan API falhou ao buscar o próximo personagem. Sua tentativa foi devolvida!',
                            flags: MessageFlags.Ephemeral,
                        });
                        return;
                    }

                    remainingRolls = nextRoll.remainingRolls;
                    currentPrice = calculateCharacterPrice(
                        currentChar.favorites,
                    );
                    existingOwner = await matchCharacter.findOne({
                        where: { guildId, malId: currentChar.malId },
                    });

                    await reaction.users.remove(userId).catch(() => {});

                    await interaction.editReply({
                        embeds: [
                            buildMatchEmbed(currentChar, {
                                playerTag,
                                playerId: userId,
                                ownerId: existingOwner?.ownerId ?? null,
                                price: existingOwner?.price ?? currentPrice,
                                remainingRolls,
                            }),
                        ],
                    });
                    collector.resetTimer();
                    return;
                }

                if (emoji === MATCH_EMOJIS.ACCEPT) {
                    finished = true;
                    collector.stop('accepted');

                    const latestOwner = await matchCharacter.findOne({
                        where: { guildId, malId: currentChar.malId },
                    });

                    if (!latestOwner) {
                        try {
                            await matchCharacter.create({
                                guildId,
                                malId: currentChar.malId,
                                ownerId: userId,
                                characterName: currentChar.name,
                                imageUrl: currentChar.imageUrl,
                                favorites: currentChar.favorites,
                                price: currentPrice,
                            });

                            logger.success(
                                'MATCH',
                                `${playerTag} deu match com ${currentChar.name} (#${currentChar.malId}) na guild ${guildId}.`,
                            );

                            await interaction.editReply({
                                embeds: [
                                    buildMatchEmbed(currentChar, {
                                        playerTag,
                                        playerId: userId,
                                        ownerId: userId,
                                        price: currentPrice,
                                        remainingRolls,
                                        color: 0x2ecc71,
                                        statusNote: `💖 **Match confirmado!** ${currentChar.name} agora é seu!`,
                                    }),
                                ],
                            });
                            return;
                        } catch {
                            // Outro usuário reivindicou segundos antes; recarrega o dono atual
                        }
                    }

                    const actualOwner =
                        latestOwner ??
                        (await matchCharacter.findOne({
                            where: { guildId, malId: currentChar.malId },
                        }));

                    if (!actualOwner) return;

                    if (actualOwner.ownerId === userId) {
                        await interaction.editReply({
                            embeds: [
                                buildMatchEmbed(currentChar, {
                                    playerTag,
                                    playerId: userId,
                                    ownerId: userId,
                                    price: actualOwner.price,
                                    remainingRolls,
                                    color: 0x2ecc71,
                                    statusNote:
                                        '👑 Você já é o(a) dono(a) deste personagem!',
                                }),
                            ],
                        });
                        return;
                    }

                    const offerResult = await createPurchaseOffer({
                        client,
                        guildId,
                        channelId: interaction.channelId,
                        character: currentChar,
                        sellerId: actualOwner.ownerId,
                        buyerId: userId,
                        basePrice: actualOwner.price,
                    });

                    if (!offerResult.ok) {
                        await interaction.editReply({
                            embeds: [
                                buildMatchEmbed(currentChar, {
                                    playerTag,
                                    playerId: userId,
                                    ownerId: actualOwner.ownerId,
                                    price: actualOwner.price,
                                    remainingRolls,
                                    color: 0xe74c3c,
                                    statusNote: `❌ ${offerResult.reason}`,
                                }),
                            ],
                        });
                        return;
                    }

                    const deliveryNote = offerResult.deliveredViaDm
                        ? `📩 Proposta de **$${actualOwner.price.toFixed(2)}** enviada na DM de <@${actualOwner.ownerId}>! Se não houver resposta em **24h**, o personagem será transferido automaticamente.`
                        : `📩 <@${actualOwner.ownerId}> está com a DM fechada, então a proposta de **$${actualOwner.price.toFixed(2)}** foi enviada neste canal! Se não houver resposta em **24h**, a transferência será concluída automaticamente.`;

                    await interaction.editReply({
                        embeds: [
                            buildMatchEmbed(currentChar, {
                                playerTag,
                                playerId: userId,
                                ownerId: actualOwner.ownerId,
                                price: actualOwner.price,
                                remainingRolls,
                                color: 0xf39c12,
                                statusNote: deliveryNote,
                            }),
                        ],
                    });
                }
            } finally {
                busy = false;
            }
        });

        collector.on('end', async (_collected, reason) => {
            if (finished || reason !== 'time') return;
            finished = true;

            await interaction
                .editReply({
                    embeds: [
                        buildMatchEmbed(currentChar, {
                            playerTag,
                            playerId: userId,
                            ownerId: existingOwner?.ownerId ?? null,
                            price: existingOwner?.price ?? currentPrice,
                            remainingRolls,
                            color: 0x95a5a6,
                            statusNote:
                                '⌛ Tempo esgotado! Rode `/match` novamente se quiser tentar outro.',
                        }),
                    ],
                })
                .catch(() => {});
        });
    },
};

export default matchCommand;
