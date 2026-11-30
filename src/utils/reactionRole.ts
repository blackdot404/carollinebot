import type {
    GuildMember,
    MessageReaction,
    PartialMessageReaction,
    PartialUser,
    Role,
    User,
} from 'discord.js';
import guildReactConfig from '../models/guildReactConfig';
import userReacts from '../models/userReacts';

export interface ResolvedReactionRole {
    member: GuildMember;
    role: Role;
}

export async function resolveReactionRole(
    reaction: MessageReaction | PartialMessageReaction,
    user: User | PartialUser,
): Promise<ResolvedReactionRole | null> {
    if (user.bot) return null;

    if (reaction.partial) {
        try {
            await reaction.fetch();
        } catch {
            return null;
        }
    }

    const guild = reaction.message.guild;
    if (!guild || !reaction.emoji.id) return null;

    const config = await guildReactConfig.findOne({
        attributes: ['channelId'],
        where: { guildId: guild.id },
    });

    if (!config || reaction.message.channel.id !== config.channelId) {
        return null;
    }

    const data = await userReacts.findOne({
        attributes: ['idRole', 'strRole'],
        where: {
            idGuild: guild.id,
            idEmoji: reaction.emoji.id,
        },
    });

    if (!data) return null;

    const member =
        guild.members.cache.get(user.id) ??
        (await guild.members.fetch(user.id).catch(() => null));
    const role =
        guild.roles.cache.get(data.idRole) ??
        guild.roles.cache.find((r) => r.name === data.strRole);

    if (!member || !role) return null;

    return { member, role };
}
