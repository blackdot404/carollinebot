import path from 'path';
import {
    ActionRowBuilder,
    AttachmentBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import userGuild from '../../models/userGuild';
import type { Command } from '../../types';

const rulesCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('rules')
        .setDescription('Integra o sistema de regras ao servidor.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    async execute(interaction, client) {
        if (!interaction.guild) return;

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const data = await userGuild.findOne({
            attributes: ['Guild', 'RoleChannel'],
            where: { Guild: interaction.guild.id },
        });

        if (!data) {
            const embedFailed = new EmbedBuilder()
                .setDescription(
                    '🤖 Você ainda não configurou o bot, use o comando ```/config```',
                )
                .setColor(10944512);

            await interaction.editReply({
                embeds: [embedFailed],
            });
            return;
        }

        const embedSucess = new EmbedBuilder()
            .setDescription('🥰 Sistema de Regras implementado com sucesso!!')
            .setColor(0x0099ff);

        const channel = client.channels.cache.get(data.RoleChannel);
        if (!channel || !channel.isSendable()) {
            const embedFailed = new EmbedBuilder()
                .setDescription(
                    '🤖 Não foi possível encontrar o canal de regras configurado.',
                )
                .setColor(10944512);

            await interaction.editReply({
                embeds: [embedFailed],
            });
            return;
        }

        const attachment = new AttachmentBuilder(
            path.join(process.cwd(), 'src', 'img', 'rules.png'),
            { name: 'rules.png' },
        );

        const button = new ButtonBuilder()
            .setCustomId('acceptRules')
            .setLabel('✔️Concordo')
            .setStyle(ButtonStyle.Success);

        const rulesEmbed = new EmbedBuilder()
            .setTitle('📌 Regras da Comunidade')
            .setColor(0x0099ff)
            .setDescription(`### Reveja e compreenda completamente as regras da comunidade listadas abaixo. O não cumprimento dessas diretrizes poderá resultar em uma ação da equipe de moderação.
                            \n- **Termos de Serviço e Diretrizes Comunitárias do Discord**
                            \nOs termos do Discord são aplicados neste servidor a todo momento, portanto, se familiarize com eles: https://dis.gd/terms & https://dis.gd/guidelines.
                            \n- **Comportamento dos Usuários**
                            \nMantenha o respeito com todos os usuários e com as singularidades do Servidor. Brincadeira permitidas até onde o outro usuário permitir.
                            \n- **Conteúdo NSFW**
                            \nConteúdo NSFW ou NSFL  é proibido, qualquer propagação deste conteúdo será banido permanentemente.
                            \n- **Spam**
                            \nSpam de qualquer tipo não é permitido em nenhum canal. Nosso objetivo é manter todos os canais limpos e organizados, sem ter um monte de spam presente.
                            \n- **Divulgação**
                            \nQualquer tipo de divulgação não é permitida neste servidor, serão atendidos com sua remoção temporária ou permanente deste servidor.
                            \n- **Administração do Servidor**
                            \nO servidor é composto pelo <@&368802280453177344>. Cada um tem sua jurisdição no servidor, portanto, respeite.
                            \nSe você concorda com todas as regras listadas clique no botão abaixo, para que o recrutamento seja liberado.
                            `);

        await channel.send({
            files: [attachment],
            embeds: [rulesEmbed],
            components: [
                new ActionRowBuilder<ButtonBuilder>().addComponents(button),
            ],
        });

        await interaction.editReply({
            embeds: [embedSucess],
        });
    },
};

export default rulesCommand;
