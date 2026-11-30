import type { Collection } from 'discord.js';
import type { GuildBalanceModel } from '../models/guildBalance';
import type { UserLevelModel } from '../models/userLevel';
import type {
    ButtonHandler,
    Command,
    CommandJson,
    UserRankInfo,
} from './index';

declare module 'discord.js' {
    interface Client {
        commands: Collection<string, Command>;
        buttons: Collection<string, ButtonHandler>;
        commandArray: CommandJson[];
        handleEvents: () => Promise<void>;
        handleCommands: () => Promise<void>;
        handleComponents: () => Promise<void>;
        fetchBalance: (
            userId: string,
            guildId: string,
        ) => Promise<GuildBalanceModel>;
        getBalance: (
            userId: string,
            guildId: string,
        ) => Promise<GuildBalanceModel | false>;
        fetchLevel: (
            userId: string,
            guildId: string,
        ) => Promise<UserLevelModel>;
        getUserWithRank: (
            userId: string,
            guildId: string,
        ) => Promise<UserRankInfo | undefined>;
        nextLevelUp: (level: number) => Promise<number>;
        memberCounter: (guildId: string) => Promise<void>;
        toFixedNumber: (number: number, places?: number) => Promise<number>;
    }
}
