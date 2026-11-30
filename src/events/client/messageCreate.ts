import { LevelUp } from 'canvafy';
import Balance from '../../models/guildBalance';
import Level from '../../models/userGuildLevel';
import UserLevel from '../../models/userLevel';
import type { BotEvent } from '../../types';
import { logger } from '../../utils/logger';

const messageCreate: BotEvent<'messageCreate'> = {
    name: 'messageCreate',
    async execute(message, client) {
        if (!message.guild || message.author.bot) return;

        const guildId = message.guild.id;
        const userId = message.author.id;

        // sistema de moedas (incremento atômico evita perda em mensagens simultâneas)
        const randomAmount = await client.toFixedNumber(
            Math.random() * (0.7 - 0.3) + 0.3,
        );
        const storedBalance = await client.fetchBalance(userId, guildId);

        await Balance.increment('balance', {
            by: randomAmount,
            where: {
                userId: storedBalance.userId,
                guildId: storedBalance.guildId,
            },
        });

        // sistema de level
        const existingLevel = await Level.findOne({ where: { guildId } });
        if (!existingLevel) return;

        const randomExp = Math.floor(Math.random() * 10) + 1;
        const storedLevel = await client.fetchLevel(userId, guildId);
        const nextLevelExp = await client.nextLevelUp(storedLevel.userLevel);
        let currentExp = storedLevel.userXp + randomExp;

        const guild = client.guilds.cache.get(guildId);
        const channel = guild?.channels.cache.get(existingLevel.channelId);

        if (!channel || !channel.isTextBased()) return;

        logger.info(
            'LEVEL',
            `${message.author.username} ganhou ${randomExp} XP! Total: ${currentExp}/${nextLevelExp}`,
        );

        if (currentExp >= nextLevelExp) {
            currentExp -= nextLevelExp;

            const newLevel = storedLevel.userLevel + 1;

            await UserLevel.update(
                { userXp: currentExp, userLevel: newLevel },
                { where: { guildId, userId } },
            );

            if (existingLevel.useEmbed) {
                const levelUp = await new LevelUp()
                    .setAvatar(
                        message.author.displayAvatarURL({
                            forceStatic: true,
                            extension: 'png',
                        }),
                    )
                    .setBackground(
                        'image',
                        'https://raw.githubusercontent.com/blackdot404/carollinebot/refs/heads/main/src/img/levelUpBackground.png',
                    )
                    .setUsername(message.author.username)
                    .setAvatarBorder('#f5f5f5')
                    .setOverlayOpacity(0.7)
                    .setLevels(storedLevel.userLevel, newLevel)
                    .build();

                return channel.send({
                    content: `Parabéns <@${storedLevel.userId}>! Subiu de nível 👍`,
                    files: [
                        {
                            attachment: levelUp,
                            name: `levelUp-${message.member?.id ?? userId}.png`,
                        },
                    ],
                });
            }

            return channel.send({
                content: `Parabéns <@${storedLevel.userId}>! Subiu para o nível ${newLevel} 👍`,
            });
        }

        await UserLevel.update(
            { userXp: currentExp },
            { where: { guildId, userId } },
        );
    },
};

export default messageCreate;
