import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from '../../types';

const saldoCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('saldo')
        .setDescription('Retorna saldo em banco do usuario especifico.')
        .addUserOption((option) =>
            option
                .setName('target')
                .setDescription('Qual usuario voce quer consultar.'),
        ),
    async execute(interaction, client) {
        if (!interaction.guild || !client.user) return;

        const selectedUser =
            interaction.options.getUser('target') || interaction.user;

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const storedBalance = await client.getBalance(
            selectedUser.id,
            interaction.guild.id,
        );

        if (!storedBalance) {
            return await interaction.editReply({
                content: `${selectedUser.tag}, usuario nao tem conta no banco.`,
            });
        }

        const embed = new EmbedBuilder()
            .setTitle(`Saldo de ${selectedUser.username}:`)
            .setTimestamp()
            .addFields([
                {
                    name: `:coin: $${storedBalance.balance}`,
                    value: '\u200b',
                },
            ])
            .setFooter({
                text: client.user.tag,
                iconURL: client.user.displayAvatarURL(),
            })
            .setColor(10944512);

        await interaction.editReply({ embeds: [embed] });
    },
};

export default saldoCommand;
