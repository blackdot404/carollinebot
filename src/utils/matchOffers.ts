import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonInteraction,
    ButtonStyle,
    Client,
    EmbedBuilder,
    MessageCreateOptions,
    MessageFlags,
    ModalBuilder,
    ModalSubmitInteraction,
    TextInputBuilder,
    TextInputStyle,
} from 'discord.js';
import { Op } from 'sequelize';
import sequelize from '../database/connection';
import { roundToFixed } from '../functions/tools/toFixedNumber';
import Balance from '../models/guildBalance';
import matchCharacter from '../models/matchCharacter';
import matchOffer, { type MatchOfferModel } from '../models/matchOffer';
import type { JikanCharacter } from './jikan';
import { logger } from './logger';
import { MATCH_OFFER_TTL_MS, validateCounterOffer } from './matchGame';

export const MATCH_OFFER_PREFIX = 'matchOffer:';
const EXPIRY_CHECK_INTERVAL_MS = 60_000;

let expiryTimer: NodeJS.Timeout | null = null;
let processingExpired = false;

export interface CreateOfferParams {
    client: Client;
    guildId: string;
    channelId: string;
    character: JikanCharacter;
    sellerId: string;
    buyerId: string;
    basePrice: number;
}

export type CreateOfferResult =
    | { ok: true; offer: MatchOfferModel; deliveredViaDm: boolean }
    | { ok: false; reason: string };

type TransferResult =
    | { ok: true; offer: MatchOfferModel }
    | {
          ok: false;
          reason:
              | 'NOT_FOUND'
              | 'NOT_PENDING'
              | 'OWNER_CHANGED'
              | 'INSUFFICIENT_FUNDS';
          offer?: MatchOfferModel;
      };

async function sendUserOrChannel(
    client: Client,
    userId: string,
    fallbackChannelId: string,
    payload: MessageCreateOptions,
): Promise<{ deliveredViaDm: boolean }> {
    try {
        const user = await client.users.fetch(userId);
        await user.send(payload);
        return { deliveredViaDm: true };
    } catch (error) {
        logger.warn(
            'MATCH',
            `DM indisponível para usuário ${userId}; enviando no canal ${fallbackChannelId}:`,
            error instanceof Error ? error.message : error,
        );
        const channel = await client.channels
            .fetch(fallbackChannelId)
            .catch(() => null);
        if (channel && channel.isSendable()) {
            await channel.send({
                ...payload,
                content: payload.content
                    ? `<@${userId}> ${payload.content}`
                    : `<@${userId}>`,
            });
        }
        return { deliveredViaDm: false };
    }
}

export async function createPurchaseOffer(
    params: CreateOfferParams,
): Promise<CreateOfferResult> {
    const {
        client,
        guildId,
        channelId,
        character,
        sellerId,
        buyerId,
        basePrice,
    } = params;

    const existingOffer = await matchOffer.findOne({
        where: {
            guildId,
            malId: character.malId,
            status: { [Op.in]: ['PENDING_OWNER', 'PENDING_BUYER'] },
        },
    });

    if (existingOffer) {
        return {
            ok: false,
            reason:
                'Já existe uma negociação aberta para este personagem no momento.',
        };
    }

    const buyerBalance = await client.fetchBalance(buyerId, guildId);
    if (buyerBalance.balance < basePrice) {
        return {
            ok: false,
            reason: `Saldo insuficiente! Você precisa de **$${basePrice.toFixed(2)}**, mas tem **$${buyerBalance.balance.toFixed(2)}**.`,
        };
    }

    const expiresAt = new Date(Date.now() + MATCH_OFFER_TTL_MS);
    const offer = await matchOffer.create({
        guildId,
        channelId,
        malId: character.malId,
        characterName: character.name,
        sellerId,
        buyerId,
        basePrice,
        expiresAt,
    });

    const expiryUnix = Math.floor(expiresAt.getTime() / 1000);
    const dmEmbed = new EmbedBuilder()
        .setTitle('💌 Proposta de Compra de Match!')
        .setColor(0xf39c12)
        .setDescription(
            `<@${buyerId}> tirou **${character.name}** no \`/match\` e quer comprar o personagem de você!`,
        )
        .addFields(
            {
                name: '💰 Valor da proposta',
                value: `$${basePrice.toFixed(2)}`,
                inline: true,
            },
            {
                name: '⏳ Prazo de resposta',
                value: `<t:${expiryUnix}:R> (até <t:${expiryUnix}:f>)`,
                inline: true,
            },
        )
        .setFooter({
            text: 'Se você não responder em 24h, a transferência será concluída automaticamente pelo valor base.',
        })
        .setTimestamp();

    if (character.imageUrl) {
        dmEmbed.setThumbnail(character.imageUrl);
    }

    const buttonsRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`${MATCH_OFFER_PREFIX}accept:${offer.id}`)
            .setLabel(`Aceitar ($${basePrice.toFixed(2)})`)
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`${MATCH_OFFER_PREFIX}counter:${offer.id}`)
            .setLabel('Contraproposta')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`${MATCH_OFFER_PREFIX}reject:${offer.id}`)
            .setLabel('Recusar')
            .setStyle(ButtonStyle.Danger),
    );

    const { deliveredViaDm } = await sendUserOrChannel(
        client,
        sellerId,
        channelId,
        {
            embeds: [dmEmbed],
            components: [buttonsRow],
        },
    );

    logger.info(
        'MATCH',
        `Proposta #${offer.id} criada (${character.name}): comprador=${buyerId}, vendedor=${sellerId}, valor=$${basePrice.toFixed(2)}`,
    );

    return { ok: true, offer, deliveredViaDm };
}

export async function executeOfferTransfer(
    offerId: number,
    finalPrice: number,
    client: Client,
): Promise<TransferResult> {
    const preflight = await matchOffer.findByPk(offerId);
    if (!preflight) return { ok: false, reason: 'NOT_FOUND' };

    await client.fetchBalance(preflight.buyerId, preflight.guildId);
    await client.fetchBalance(preflight.sellerId, preflight.guildId);

    return sequelize.transaction(async (transaction) => {
        const offer = await matchOffer.findByPk(offerId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!offer) return { ok: false, reason: 'NOT_FOUND' };
        if (
            offer.status !== 'PENDING_OWNER' &&
            offer.status !== 'PENDING_BUYER'
        ) {
            return { ok: false, reason: 'NOT_PENDING', offer };
        }

        const characterRow = await matchCharacter.findOne({
            where: { guildId: offer.guildId, malId: offer.malId },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!characterRow || characterRow.ownerId !== offer.sellerId) {
            await offer.update({ status: 'CANCELLED' }, { transaction });
            return { ok: false, reason: 'OWNER_CHANGED', offer };
        }

        // Ordena os locks por userId para evitar deadlock em transações simultâneas
        const orderedIds = [offer.buyerId, offer.sellerId].sort();
        for (const id of orderedIds) {
            await Balance.findOne({
                where: { userId: id, guildId: offer.guildId },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
        }

        const buyer = await Balance.findOne({
            where: { userId: offer.buyerId, guildId: offer.guildId },
            transaction,
        });
        const seller = await Balance.findOne({
            where: { userId: offer.sellerId, guildId: offer.guildId },
            transaction,
        });

        if (!buyer || !seller || buyer.balance < finalPrice) {
            await offer.update({ status: 'CANCELLED' }, { transaction });
            return { ok: false, reason: 'INSUFFICIENT_FUNDS', offer };
        }

        await Balance.update(
            { balance: roundToFixed(buyer.balance - finalPrice) },
            {
                where: { userId: offer.buyerId, guildId: offer.guildId },
                transaction,
            },
        );

        await Balance.update(
            { balance: roundToFixed(seller.balance + finalPrice) },
            {
                where: { userId: offer.sellerId, guildId: offer.guildId },
                transaction,
            },
        );

        await characterRow.update(
            { ownerId: offer.buyerId, price: finalPrice },
            { transaction },
        );

        await offer.update({ status: 'COMPLETED' }, { transaction });

        return { ok: true, offer };
    });
}

async function replyEphemeral(
    interaction: ButtonInteraction | ModalSubmitInteraction,
    content: string,
): Promise<void> {
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

export async function handleMatchOfferInteraction(
    interaction: ButtonInteraction | ModalSubmitInteraction,
    client: Client,
): Promise<void> {
    const [, action, rawId] = interaction.customId.split(':');
    const offerId = Number(rawId);

    if (!Number.isInteger(offerId) || offerId <= 0) {
        await replyEphemeral(interaction, 'Proposta inválida.');
        return;
    }

    const offer = await matchOffer.findByPk(offerId);
    if (!offer) {
        await replyEphemeral(interaction, 'Proposta não encontrada.');
        return;
    }

    if (interaction.isButton()) {
        if (action === 'accept' || action === 'reject' || action === 'counter') {
            if (interaction.user.id !== offer.sellerId) {
                await replyEphemeral(
                    interaction,
                    'Apenas o dono atual do personagem pode responder a esta proposta.',
                );
                return;
            }

            if (offer.status !== 'PENDING_OWNER') {
                await interaction.update({ components: [] });
                await interaction.followUp({
                    content: 'Esta proposta já foi encerrada.',
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            if (action === 'counter') {
                const modal = new ModalBuilder()
                    .setCustomId(`${MATCH_OFFER_PREFIX}counterModal:${offer.id}`)
                    .setTitle(`Contraproposta — ${offer.characterName}`.slice(0, 45));

                const priceInput = new TextInputBuilder()
                    .setCustomId('counterPrice')
                    .setLabel(
                        `Novo valor (maior que $${offer.basePrice.toFixed(2)})`,
                    )
                    .setPlaceholder(
                        `Ex: ${(offer.basePrice + 10).toFixed(2)}`,
                    )
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                modal.addComponents(
                    new ActionRowBuilder<TextInputBuilder>().addComponents(
                        priceInput,
                    ),
                );

                await interaction.showModal(modal);
                return;
            }

            if (action === 'reject') {
                await offer.update({ status: 'REJECTED' });
                const rejectedEmbed = new EmbedBuilder()
                    .setTitle('❌ Proposta Recusada')
                    .setColor(0xe74c3c)
                    .setDescription(
                        `Você recusou a proposta de <@${offer.buyerId}> por **${offer.characterName}**.`,
                    )
                    .setTimestamp();

                await interaction.update({
                    embeds: [rejectedEmbed],
                    components: [],
                });

                await sendUserOrChannel(
                    client,
                    offer.buyerId,
                    offer.channelId,
                    {
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('❌ Proposta Recusada')
                                .setColor(0xe74c3c)
                                .setDescription(
                                    `<@${offer.sellerId}> recusou sua proposta de **$${offer.basePrice.toFixed(2)}** por **${offer.characterName}**.`,
                                )
                                .setTimestamp(),
                        ],
                    },
                );
                return;
            }

            // action === 'accept'
            const result = await executeOfferTransfer(
                offer.id,
                offer.basePrice,
                client,
            );

            if (!result.ok) {
                const msg =
                    result.reason === 'INSUFFICIENT_FUNDS'
                        ? `Transferência cancelada: <@${offer.buyerId}> não possui mais **$${offer.basePrice.toFixed(2)}**.`
                        : 'Não foi possível concluir esta transferência.';

                await interaction.update({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('⚠️ Proposta Cancelada')
                            .setColor(0x95a5a6)
                            .setDescription(msg)
                            .setTimestamp(),
                    ],
                    components: [],
                });
                return;
            }

            await interaction.update({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('✅ Venda Concluída!')
                        .setColor(0x2ecc71)
                        .setDescription(
                            `Você aceitou a proposta! **${offer.characterName}** foi transferido para <@${offer.buyerId}> e você recebeu **$${offer.basePrice.toFixed(2)}**.`,
                        )
                        .setTimestamp(),
                ],
                components: [],
            });

            await sendUserOrChannel(client, offer.buyerId, offer.channelId, {
                embeds: [
                    new EmbedBuilder()
                        .setTitle('💖 Match Confirmado!')
                        .setColor(0x2ecc71)
                        .setDescription(
                            `<@${offer.sellerId}> aceitou sua proposta! **${offer.characterName}** agora é seu por **$${offer.basePrice.toFixed(2)}**.`,
                        )
                        .setTimestamp(),
                ],
            });
            return;
        }

        if (action === 'buyerAccept' || action === 'buyerReject') {
            if (interaction.user.id !== offer.buyerId) {
                await replyEphemeral(
                    interaction,
                    'Apenas o comprador pode responder a esta contraproposta.',
                );
                return;
            }

            if (offer.status !== 'PENDING_BUYER' || offer.counterPrice === null) {
                await interaction.update({ components: [] });
                await interaction.followUp({
                    content: 'Esta contraproposta já foi encerrada.',
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }

            if (action === 'buyerReject') {
                await offer.update({ status: 'REJECTED' });
                await interaction.update({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('❌ Contraproposta Recusada')
                            .setColor(0xe74c3c)
                            .setDescription(
                                `Você recusou a contraproposta de **$${offer.counterPrice.toFixed(2)}** por **${offer.characterName}**.`,
                            )
                            .setTimestamp(),
                    ],
                    components: [],
                });

                await sendUserOrChannel(
                    client,
                    offer.sellerId,
                    offer.channelId,
                    {
                        embeds: [
                            new EmbedBuilder()
                                .setTitle('❌ Contraproposta Recusada')
                                .setColor(0xe74c3c)
                                .setDescription(
                                    `<@${offer.buyerId}> recusou sua contraproposta de **$${offer.counterPrice.toFixed(2)}** por **${offer.characterName}**.`,
                                )
                                .setTimestamp(),
                        ],
                    },
                );
                return;
            }

            const finalPrice = offer.counterPrice;
            const result = await executeOfferTransfer(
                offer.id,
                finalPrice,
                client,
            );

            if (!result.ok) {
                const msg =
                    result.reason === 'INSUFFICIENT_FUNDS'
                        ? `Saldo insuficiente para pagar **$${finalPrice.toFixed(2)}**.`
                        : 'Não foi possível concluir esta transferência.';

                await interaction.update({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('⚠️ Negociação Cancelada')
                            .setColor(0x95a5a6)
                            .setDescription(msg)
                            .setTimestamp(),
                    ],
                    components: [],
                });
                return;
            }

            await interaction.update({
                embeds: [
                    new EmbedBuilder()
                        .setTitle('💖 Contraproposta Aceita!')
                        .setColor(0x2ecc71)
                        .setDescription(
                            `Você comprou **${offer.characterName}** de <@${offer.sellerId}> por **$${finalPrice.toFixed(2)}**!`,
                        )
                        .setTimestamp(),
                ],
                components: [],
            });

            await sendUserOrChannel(client, offer.sellerId, offer.channelId, {
                embeds: [
                    new EmbedBuilder()
                        .setTitle('✅ Contraproposta Aceita!')
                        .setColor(0x2ecc71)
                        .setDescription(
                            `<@${offer.buyerId}> aceitou sua contraproposta! Você recebeu **$${finalPrice.toFixed(2)}** por **${offer.characterName}**.`,
                        )
                        .setTimestamp(),
                ],
            });
            return;
        }
    }

    if (interaction.isModalSubmit() && action === 'counterModal') {
        if (interaction.user.id !== offer.sellerId) {
            await replyEphemeral(
                interaction,
                'Apenas o dono atual pode enviar uma contraproposta.',
            );
            return;
        }

        if (offer.status !== 'PENDING_OWNER') {
            await replyEphemeral(
                interaction,
                'Esta proposta já foi respondida ou expirou.',
            );
            return;
        }

        const rawPrice = interaction.fields.getTextInputValue('counterPrice');
        const parsed = validateCounterOffer(rawPrice, offer.basePrice);

        if (!parsed.valid) {
            await replyEphemeral(interaction, `❌ ${parsed.reason}`);
            return;
        }

        const expiresAt = new Date(Date.now() + MATCH_OFFER_TTL_MS);
        await offer.update({
            status: 'PENDING_BUYER',
            counterPrice: parsed.value,
            expiresAt,
        });

        await replyEphemeral(
            interaction,
            `💬 Contraproposta de **$${parsed.value.toFixed(2)}** enviada para <@${offer.buyerId}>!`,
        );

        const expiryUnix = Math.floor(expiresAt.getTime() / 1000);
        const buyerEmbed = new EmbedBuilder()
            .setTitle('💬 Contraproposta Recebida!')
            .setColor(0x3498db)
            .setDescription(
                `<@${offer.sellerId}> fez uma contraproposta por **${offer.characterName}**!`,
            )
            .addFields(
                {
                    name: '💰 Novo valor',
                    value: `$${parsed.value.toFixed(2)}`,
                    inline: true,
                },
                {
                    name: '⏳ Validade',
                    value: `<t:${expiryUnix}:R>`,
                    inline: true,
                },
            )
            .setTimestamp();

        const buyerRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
                .setCustomId(`${MATCH_OFFER_PREFIX}buyerAccept:${offer.id}`)
                .setLabel(`Pagar $${parsed.value.toFixed(2)}`)
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`${MATCH_OFFER_PREFIX}buyerReject:${offer.id}`)
                .setLabel('Recusar')
                .setStyle(ButtonStyle.Danger),
        );

        await sendUserOrChannel(client, offer.buyerId, offer.channelId, {
            embeds: [buyerEmbed],
            components: [buyerRow],
        });
    }
}

export async function processExpiredOffers(client: Client): Promise<void> {
    if (processingExpired) return;
    processingExpired = true;

    try {
        const expiredOffers = await matchOffer.findAll({
            where: {
                status: { [Op.in]: ['PENDING_OWNER', 'PENDING_BUYER'] },
                expiresAt: { [Op.lte]: new Date() },
            },
        });

        for (const offer of expiredOffers) {
            if (offer.status === 'PENDING_OWNER') {
                const result = await executeOfferTransfer(
                    offer.id,
                    offer.basePrice,
                    client,
                );

                if (result.ok) {
                    logger.info(
                        'MATCH',
                        `Proposta #${offer.id} concluída automaticamente após 24h (${offer.characterName}).`,
                    );
                    await sendUserOrChannel(
                        client,
                        offer.buyerId,
                        offer.channelId,
                        {
                            embeds: [
                                new EmbedBuilder()
                                    .setTitle('⏰ Transferência Concluída (24h)')
                                    .setColor(0x2ecc71)
                                    .setDescription(
                                        `Como <@${offer.sellerId}> não respondeu em 24h, **${offer.characterName}** foi transferido automaticamente para você por **$${offer.basePrice.toFixed(2)}**!`,
                                    )
                                    .setTimestamp(),
                            ],
                        },
                    );
                    await sendUserOrChannel(
                        client,
                        offer.sellerId,
                        offer.channelId,
                        {
                            embeds: [
                                new EmbedBuilder()
                                    .setTitle('⏰ Venda Concluída Automaticamente (24h)')
                                    .setColor(0x2ecc71)
                                    .setDescription(
                                        `O prazo de 24h expirou sem resposta. **${offer.characterName}** foi transferido para <@${offer.buyerId}> e você recebeu **$${offer.basePrice.toFixed(2)}**.`,
                                    )
                                    .setTimestamp(),
                            ],
                        },
                    );
                } else if (result.reason === 'INSUFFICIENT_FUNDS') {
                    await sendUserOrChannel(
                        client,
                        offer.buyerId,
                        offer.channelId,
                        {
                            embeds: [
                                new EmbedBuilder()
                                    .setTitle('⚠️ Proposta Expirada sem Saldo')
                                    .setColor(0x95a5a6)
                                    .setDescription(
                                        `A proposta por **${offer.characterName}** completou 24h, mas você não tinha **$${offer.basePrice.toFixed(2)}** disponíveis.`,
                                    )
                                    .setTimestamp(),
                            ],
                        },
                    );
                }
            } else if (offer.status === 'PENDING_BUYER') {
                await offer.update({ status: 'EXPIRED' });
                logger.info(
                    'MATCH',
                    `Contraproposta #${offer.id} expirada após 24h sem resposta do comprador.`,
                );
            }
        }
    } finally {
        processingExpired = false;
    }
}

export function startMatchOfferExpiryJob(client: Client): void {
    if (expiryTimer) return;

    processExpiredOffers(client).catch((error) =>
        logger.error('MATCH', 'Erro ao processar propostas expiradas:', error),
    );

    expiryTimer = setInterval(() => {
        processExpiredOffers(client).catch((error) =>
            logger.error(
                'MATCH',
                'Erro no job de expiração de propostas:',
                error,
            ),
        );
    }, EXPIRY_CHECK_INTERVAL_MS);
}
