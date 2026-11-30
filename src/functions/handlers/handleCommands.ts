import fs from 'fs';
import path from 'path';
import { Client, REST, Routes } from 'discord.js';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';
import { isScriptFile, loadModule } from '../../utils/moduleLoader';

export default (client: Client): void => {
    client.handleCommands = async () => {
        const commandsRoot = path.join(__dirname, '..', '..', 'commands');
        const commandFolders = fs.readdirSync(commandsRoot);

        for (const folder of commandFolders) {
            const folderPath = path.join(commandsRoot, folder);
            const commandFiles = fs
                .readdirSync(folderPath)
                .filter(isScriptFile);

            const { commands, commandArray } = client;
            for (const file of commandFiles) {
                const command = loadModule<Command>(
                    path.join(folderPath, file),
                );
                command.category = folder;
                commands.set(command.data.name, command);
                commandArray.push(command.data.toJSON());
                logger.info(
                    'COMANDOS',
                    `Leitura do comando /${command.data.name} efetuada com sucesso.`,
                );
            }
        }

        const clientId = process.env.BOT_ID;
        const botToken = process.env.BOT_TOKEN;

        if (!clientId || !botToken) {
            logger.error(
                'DISCORD-API',
                'BOT_ID ou BOT_TOKEN não definidos no ambiente.',
            );
            return;
        }

        const rest = new REST({ version: '10' }).setToken(botToken);

        try {
            logger.info(
                'DISCORD-API',
                'Importando comandos (/) da aplicação para o Discord.',
            );
            await rest.put(Routes.applicationCommands(clientId), {
                body: client.commandArray,
            });

            logger.success(
                'DISCORD-API',
                'Importação dos comandos (/) da aplicação efetuada com sucesso.',
            );
        } catch (error) {
            logger.error('DISCORD-API', 'Erro ao registrar comandos:', error);
        }
    };
};
