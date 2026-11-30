import {
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface GuildReactConfigModel
    extends Model<
        InferAttributes<GuildReactConfigModel>,
        InferCreationAttributes<GuildReactConfigModel>
    > {
    guildId: string;
    channelId: string;
}

const guildReactConfig = sequelize.define<GuildReactConfigModel>(
    'guildReactConfig',
    {
        guildId: DataTypes.STRING,
        channelId: DataTypes.STRING,
    },
);

export default guildReactConfig;
