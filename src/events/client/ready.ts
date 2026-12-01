import { ActivityType, Events } from 'discord.js';
import type { BotEvent } from '../../types';
import { startBdoBossScheduler } from '../../utils/bdoBossScheduler';
import { logger } from '../../utils/logger';
import { startMatchOfferExpiryJob } from '../../utils/matchOffers';

const ready: BotEvent<Events.ClientReady> = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        logger.success('INSTANCIA', `${client.user.tag} online!`);
        startMatchOfferExpiryJob(client);
        startBdoBossScheduler(client);

        const status = [
            {
                name: '📌 /help saiba mais',
                type: ActivityType.Listening,
            },
            {
                name: '🥰 Avatar by @.pessoinha',
                type: ActivityType.Streaming,
            },
        ];

        setInterval(() => {
            const random = Math.floor(Math.random() * status.length);
            client.user.setActivity(status[random]);
        }, 10000);
    },
};

export default ready;
