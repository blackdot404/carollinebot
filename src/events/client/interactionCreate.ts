import {
    MessageFlags,
    type RepliableInteraction,
} from 'discord.js';
import type { BotEvent } from '../../types';
import { logger } from '../../utils/logger';
import {
    handleMatchOfferInteraction,
    MATCH_OFFER_PREFIX,
} from '../../utils/matchOffers';

async function replyInteractionError(
    interaction: RepliableInteraction,
): Promise<void> {
    const content =
        'Houve um problema para executar o comando, fale com um administrador.';
    try {
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content });
        } else {
            await interaction.reply({
                content,
                flags: MessageFlags.Ephemeral,
            });
        }
    } catch {
        // Interação expirada ou já encerrada; evita unhandled rejection.
    }
}

const interactionCreate: BotEvent<'interactionCreate'> = {
    name: 'interactionCreate',
    async execute(interaction, client) {
        if (interaction.isChatInputCommand()) {
            const command = client.commands.get(interaction.commandName);
            if (!command) return;

            try {
                await command.execute(interaction, client);
            } catch (error) {
                logger.error(
                    'INTERACTION',
                    `Erro ao executar /${interaction.commandName}:`,
                    error,
                );
                await replyInteractionError(interaction);
            }
        } else if (interaction.isButton()) {
            if (interaction.customId.startsWith(MATCH_OFFER_PREFIX)) {
                try {
                    await handleMatchOfferInteraction(interaction, client);
                } catch (error) {
                    logger.error(
                        'MATCH',
                        `Erro ao processar botão "${interaction.customId}":`,
                        error,
                    );
                    await replyInteractionError(interaction);
                }
                return;
            }

            const button = client.buttons.get(interaction.customId);
            if (!button) {
                logger.warn(
                    'BUTTON',
                    `Nenhuma ação registrada para "${interaction.customId}".`,
                );
                return;
            }

            try {
                await button.execute(interaction, client);
            } catch (error) {
                logger.error(
                    'BUTTON',
                    `Erro ao executar botão "${interaction.customId}":`,
                    error,
                );
                await replyInteractionError(interaction);
            }
        } else if (
            interaction.isModalSubmit() &&
            interaction.customId.startsWith(MATCH_OFFER_PREFIX)
        ) {
            try {
                await handleMatchOfferInteraction(interaction, client);
            } catch (error) {
                logger.error(
                    'MATCH',
                    `Erro ao processar modal "${interaction.customId}":`,
                    error,
                );
                await replyInteractionError(interaction);
            }
        }
    },
};

export default interactionCreate;
