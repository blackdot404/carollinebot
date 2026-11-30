import type { BotEvent } from '../../types';
import { resolveReactionRole } from '../../utils/reactionRole';

const messageReactionAdd: BotEvent<'messageReactionAdd'> = {
    name: 'messageReactionAdd',
    async execute(messageReaction, user) {
        const resolved = await resolveReactionRole(messageReaction, user);
        if (!resolved) return;

        if (!resolved.member.roles.cache.has(resolved.role.id)) {
            await resolved.member.roles.add(resolved.role);
        }
    },
};

export default messageReactionAdd;
