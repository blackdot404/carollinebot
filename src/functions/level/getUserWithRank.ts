import type { Client } from 'discord.js';
import { Op } from 'sequelize';
import User from '../../models/userLevel';

export default (client: Client): void => {
    client.getUserWithRank = async (userId: string, guildId: string) => {
        const user = await User.findOne({ where: { guildId, userId } });
        if (!user) return undefined;

        const higherCount = await User.count({
            where: {
                guildId,
                [Op.or]: [
                    { userLevel: { [Op.gt]: user.userLevel } },
                    {
                        userLevel: user.userLevel,
                        userXp: { [Op.gt]: user.userXp },
                    },
                ],
            },
        });

        return {
            id: userId,
            position: higherCount + 1,
        };
    };
};
