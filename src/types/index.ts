import type {
    ButtonInteraction,
    ChatInputCommandInteraction,
    Client,
    ClientEvents,
    RESTPostAPIChatInputApplicationCommandsJSONBody,
    SlashCommandBuilder,
    SlashCommandOptionsOnlyBuilder,
    SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';

export type SlashCommandData =
    | SlashCommandBuilder
    | SlashCommandOptionsOnlyBuilder
    | SlashCommandSubcommandsOnlyBuilder
    | Omit<SlashCommandBuilder, 'addSubcommand' | 'addSubcommandGroup'>;

export interface Command {
    category?: string;
    data: SlashCommandData;
    execute: (
        interaction: ChatInputCommandInteraction,
        client: Client,
    ) => Promise<unknown>;
}

export interface ButtonHandler {
    data: {
        name: string;
    };
    execute: (
        interaction: ButtonInteraction,
        client: Client,
    ) => Promise<unknown>;
}

export interface BotEvent<K extends keyof ClientEvents = keyof ClientEvents> {
    name: K;
    once?: boolean;
    execute: (
        ...args: [...ClientEvents[K], Client]
    ) => Promise<unknown> | unknown;
}

export interface UserRankInfo {
    id: string;
    position: number;
}

export type CommandJson = RESTPostAPIChatInputApplicationCommandsJSONBody;

export type ClientFunctionRegistrar = (client: Client) => void;
