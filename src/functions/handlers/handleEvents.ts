import fs from 'fs';
import path from 'path';
import type { Client, ClientEvents } from 'discord.js';
import type { BotEvent } from '../../types';
import { isScriptFile, loadModule } from '../../utils/moduleLoader';

export default (client: Client): void => {
    client.handleEvents = async () => {
        const eventsRoot = path.join(__dirname, '..', '..', 'events');
        const eventFolders = fs.readdirSync(eventsRoot);
        for (const folder of eventFolders) {
            const folderPath = path.join(eventsRoot, folder);
            const eventFiles = fs.readdirSync(folderPath).filter(isScriptFile);
            switch (folder) {
                case 'client':
                case 'guild':
                    for (const file of eventFiles) {
                        const event = loadModule<BotEvent<keyof ClientEvents>>(
                            path.join(folderPath, file),
                        );
                        if (event.once) {
                            client.once(event.name, (...args) =>
                                event.execute(...args, client),
                            );
                        } else {
                            client.on(event.name, (...args) =>
                                event.execute(...args, client),
                            );
                        }
                    }
                    break;

                default:
                    break;
            }
        }
    };
};
