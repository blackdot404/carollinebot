import { EmbedBuilder } from 'discord.js';
import userGuild from '../../models/userGuild';
import type { BotEvent } from '../../types';

const guildMemberAdd: BotEvent<'guildMemberAdd'> = {
    name: 'guildMemberAdd',
    async execute(member) {
        const data = await userGuild.findOne({
            where: { Guild: member.guild.id },
        });
        if (!data) return;
        if (member.user.bot) return;

        const channel = data.Channel;
        const roleChannel = data.RoleChannel;

        const { user, guild } = member;

        const welcomeChannel = guild.channels.cache.get(channel);

        const welcomeEmbed = new EmbedBuilder()
            .setTitle(':mega: Bem vindo(a) :mega:')
            .setDescription(
                `**${member}**, bem-vindo(a) ao servidor **${guild.name}**!
                \nLeia as regras para liberar o recrutamento
                \nAtualmente estamos com **${guild.memberCount} membros**.
                \nVeja também :point_down:
                \n`,
            )
            .addFields({
                name: ':scroll:Leia as Regras:',
                value: `<#${roleChannel}>`,
                inline: true,
            })
            .setColor(0x0099ff)
            .setFooter({
                text: `user: ${user.tag} | id: ${user.id}`,
                iconURL: user.displayAvatarURL(),
            })
            .setTimestamp()
            .setThumbnail(user.displayAvatarURL());

        await member.client.memberCounter(member.guild.id);
        if (welcomeChannel && welcomeChannel.isTextBased()) {
            await welcomeChannel.send({ embeds: [welcomeEmbed] });
        }
    },
};

export default guildMemberAdd;
