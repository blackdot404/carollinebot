import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface GuildBalanceModel
    extends Model<
        InferAttributes<GuildBalanceModel>,
        InferCreationAttributes<GuildBalanceModel>
    > {
    userId: string;
    guildId: string;
    balance: CreationOptional<number>;
}

const guildBalance = sequelize.define<GuildBalanceModel>('guildBalance', {
    userId: DataTypes.STRING,
    guildId: DataTypes.STRING,
    balance: { type: DataTypes.FLOAT, defaultValue: 0.0 },
});

export default guildBalance;
