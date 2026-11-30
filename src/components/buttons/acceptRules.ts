import { MessageFlags } from 'discord.js';
import type { ButtonHandler } from '../../types';
import userGuild from '../../models/userGuild';

const acceptRules: ButtonHandler = {
    data: {
        name: 'acceptRules',
    },
    async execute(interaction) {
        if (!interaction.inCachedGuild()) return;

        const data = await userGuild.findOne({
            attributes: ['Guild', 'Role'],
            where: { Guild: interaction.guild.id },
        });

        if (!data) return;

        const rule = interaction.guild.roles.cache.get(data.Role);
        if (!rule) return;

        if (
            interaction.member.roles.cache.some((role) => role.id === data.Role)
        ) {
            return interaction.reply({
                content: 'Você já possui o cargo para utilizar o servidor!',
                flags: MessageFlags.Ephemeral,
            });
        }

        await interaction.member.roles.add(rule);
        return interaction.reply({
            content: 'Acesso ao servidor liberado, bem-vindo(a)!! 🥰',
            flags: MessageFlags.Ephemeral,
        });
    },
};

export default acceptRules;
