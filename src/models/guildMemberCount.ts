import {
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface GuildMemberCountModel
    extends Model<
        InferAttributes<GuildMemberCountModel>,
        InferCreationAttributes<GuildMemberCountModel>
    > {
    guildId: string;
    channelId: string;
}

const guildMemberCount = sequelize.define<GuildMemberCountModel>(
    'guildMemberCount',
    {
        guildId: { type: DataTypes.STRING, allowNull: false, unique: true },
        channelId: DataTypes.STRING,
    },
);

export default guildMemberCount;
