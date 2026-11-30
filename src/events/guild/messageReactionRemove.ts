import type { BotEvent } from '../../types';
import { resolveReactionRole } from '../../utils/reactionRole';

const messageReactionRemove: BotEvent<'messageReactionRemove'> = {
    name: 'messageReactionRemove',
    async execute(messageReaction, user) {
        const resolved = await resolveReactionRole(messageReaction, user);
        if (!resolved) return;

        if (resolved.member.roles.cache.has(resolved.role.id)) {
            await resolved.member.roles.remove(resolved.role);
        }
    },
};

export default messageReactionRemove;
