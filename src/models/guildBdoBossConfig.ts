import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface GuildBdoBossConfigModel
    extends Model<
        InferAttributes<GuildBdoBossConfigModel>,
        InferCreationAttributes<GuildBdoBossConfigModel>
    > {
    guildId: string;
    channelId: string;
    roleId: CreationOptional<string | null>;
    region: CreationOptional<string>;
}

const guildBdoBossConfig = sequelize.define<GuildBdoBossConfigModel>(
    'guildBdoBossConfig',
    {
        guildId: { type: DataTypes.STRING, allowNull: false, unique: true },
        channelId: { type: DataTypes.STRING, allowNull: false },
        roleId: { type: DataTypes.STRING, allowNull: true },
        region: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'SA',
        },
    },
);

export default guildBdoBossConfig;
