import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import {
    Client,
    Collection,
    GatewayIntentBits,
    Partials,
} from 'discord.js';
import sequelize from './database/connection';
import type { ClientFunctionRegistrar } from './types';
import { logger } from './utils/logger';
import { isScriptFile, loadModule } from './utils/moduleLoader';

const {
    Guilds,
    GuildMembers,
    GuildMessages,
    GuildMessageTyping,
    GuildMessageReactions,
    DirectMessageReactions,
    GuildWebhooks,
    GuildIntegrations,
    GuildEmojisAndStickers,
} = GatewayIntentBits;

const { User, Message, GuildMember, ThreadMember, Channel, Reaction } =
    Partials;

const client = new Client({
    intents: [
        Guilds,
        GuildMembers,
        GuildMessages,
        GuildMessageTyping,
        GuildMessageReactions,
        DirectMessageReactions,
        GuildWebhooks,
        GuildIntegrations,
        GuildEmojisAndStickers,
    ],
    partials: [User, Message, GuildMember, ThreadMember, Channel, Reaction],
});

client.commands = new Collection();
client.buttons = new Collection();
client.commandArray = [];

const functionsRoot = path.join(__dirname, 'functions');
const functionFolders = fs.readdirSync(functionsRoot);
for (const folder of functionFolders) {
    const folderPath = path.join(functionsRoot, folder);
    const functionFiles = fs.readdirSync(folderPath).filter(isScriptFile);

    for (const file of functionFiles) {
        const registerFn = loadModule<ClientFunctionRegistrar>(
            path.join(folderPath, file),
        );
        registerFn(client);
    }
}

async function bootstrap(): Promise<void> {
    const modelsRoot = path.join(__dirname, 'models');
    for (const file of fs.readdirSync(modelsRoot).filter(isScriptFile)) {
        loadModule(path.join(modelsRoot, file));
    }

    await sequelize.sync({});
    logger.success('DATABASE', 'Conexão com o banco de dados efetuada.');

    await client.handleEvents();
    await client.handleComponents();
    await client.handleCommands();
    await client.login(process.env.BOT_TOKEN);
}

bootstrap().catch((error: unknown) => {
    logger.error('BOOTSTRAP', 'Erro fatal ao iniciar o bot:', error);
    process.exit(1);
});
