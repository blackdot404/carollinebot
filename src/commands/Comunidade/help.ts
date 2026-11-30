import fs from 'fs';
import path from 'path';
import {
    ActionRowBuilder,
    ComponentType,
    EmbedBuilder,
    SlashCommandBuilder,
    StringSelectMenuBuilder,
} from 'discord.js';
import type { Command } from '../../types';
import { isScriptFile, loadModule } from '../../utils/moduleLoader';

interface CommandSummary {
    name: string;
    description: string;
}

const helpCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('Lista todos os comandos disponivel no Bot.'),
    async execute(interaction, client) {
        if (!client.user || !interaction.channel) return;

        const botUser = client.user;
        const userId = interaction.user.id;
        const commandsRoot = path.join(__dirname, '..');
        const commandFolders = fs
            .readdirSync(commandsRoot)
            .filter((folder) => !folder.startsWith('.'));

        const commandsByCategory: Record<string, CommandSummary[]> = {};

        for (const folder of commandFolders) {
            const folderPath = path.join(commandsRoot, folder);
            const commandFiles = fs
                .readdirSync(folderPath)
                .filter(isScriptFile);

            const commands: CommandSummary[] = [];

            for (const file of commandFiles) {
                const command = loadModule<Command>(
                    path.join(folderPath, file),
                );
                commands.push({
                    name: command.data.name,
                    description: command.data.description,
                });
            }

            commandsByCategory[folder] = commands;
        }

        const dropDownOptions = Object.keys(commandsByCategory).map(
            (folder) => ({
                label: folder,
                value: folder,
            }),
        );

        const selectMenu = new StringSelectMenuBuilder()
            .setCustomId('category-select')
            .setPlaceholder('Selecione a Categoria')
            .addOptions(
                ...dropDownOptions.map((option) => ({
                    label: option.label,
                    value: option.value,
                })),
            );

        const embed = new EmbedBuilder()
            .setTitle('Menu de Ajuda')
            .setDescription(
                'Selecione a categoria no menu a baixo para poder ver os comandos disponiveis. E se deseja reportar erros ou da sugestao considere acessar o [servidor de suporte](https://discord.gg/DqJSRPGjqQ)',
            )
            .setImage('https://c.tenor.com/1NTLzvJ1yQ8AAAAC/tenor.gif')
            .setThumbnail(botUser.displayAvatarURL())
            .setFooter({ text: `${botUser.username}` })
            .setTimestamp();

        const row =
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
                selectMenu,
            );

        await interaction.reply({ embeds: [embed], components: [row] });

        const collector = interaction.channel.createMessageComponentCollector({
            componentType: ComponentType.StringSelect,
            filter: (i) => i.customId === 'category-select',
        });

        collector.on('collect', async (i) => {
            const userInteractionId = i.user.id;

            if (userInteractionId !== userId) {
                await i.reply({
                    content: 'Use o comando /help para falar comigo.',
                    ephemeral: true,
                });
                return;
            }

            const selectedCategory = i.values[0];
            const categoryCommands = commandsByCategory[selectedCategory] ?? [];

            const categoryEmbed = new EmbedBuilder()
                .setTitle(`Comandos ${selectedCategory}`)
                .setDescription(
                    'Lista todos os comandos disponiveis nesta categoria.',
                )
                .setThumbnail(botUser.displayAvatarURL())
                .addFields(
                    categoryCommands.map((command) => ({
                        name: command.name,
                        value: command.description,
                    })),
                );

            await i.update({ embeds: [categoryEmbed] });
        });
    },
};

export default helpCommand;
