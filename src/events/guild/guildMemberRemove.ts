import { EmbedBuilder } from 'discord.js';
import userGuildSettings from '../../models/userGuildSettings';
import type { BotEvent } from '../../types';

const guildMemberRemove: BotEvent<'guildMemberRemove'> = {
    name: 'guildMemberRemove',
    async execute(member) {
        const data = await userGuildSettings.findOne({
            attributes: ['Guild', 'LogChannel'],
            where: { Guild: member.guild.id },
        });
        if (!data) return;
        if (member.user.bot) return;

        const { user, guild } = member;

        const leaveChannel = guild.channels.cache.get(data.LogChannel);
        if (!leaveChannel || !leaveChannel.isTextBased()) return;

        const leaveEmbed = new EmbedBuilder()
            .setDescription(`:mega: O ${user.username} saiu da guilda...`)
            .setColor(0xff001a)
            .setTimestamp();

        await member.client.memberCounter(member.guild.id);
        await leaveChannel.send({ embeds: [leaveEmbed] });
    },
};

export default guildMemberRemove;
