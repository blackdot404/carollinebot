import { readdirSync } from 'fs';
import path from 'path';
import type { Client } from 'discord.js';
import type { ButtonHandler } from '../../types';
import { isScriptFile, loadModule } from '../../utils/moduleLoader';

export default (client: Client): void => {
    client.handleComponents = async () => {
        const componentsRoot = path.join(__dirname, '..', '..', 'components');
        const componentFolders = readdirSync(componentsRoot);
        for (const folder of componentFolders) {
            const folderPath = path.join(componentsRoot, folder);
            const componentFiles = readdirSync(folderPath).filter(isScriptFile);

            const { buttons } = client;

            switch (folder) {
                case 'buttons':
                    for (const file of componentFiles) {
                        const button = loadModule<ButtonHandler>(
                            path.join(folderPath, file),
                        );
                        buttons.set(button.data.name, button);
                    }
                    break;

                default:
                    break;
            }
        }
    };
};
