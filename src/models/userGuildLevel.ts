import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserGuildLevelModel
    extends Model<
        InferAttributes<UserGuildLevelModel>,
        InferCreationAttributes<UserGuildLevelModel>
    > {
    guildId: string;
    channelId: string;
    useEmbed: CreationOptional<boolean>;
}

const userGuildLevel = sequelize.define<UserGuildLevelModel>('userGuildLevel', {
    guildId: { type: DataTypes.STRING, allowNull: false },
    channelId: { type: DataTypes.STRING, allowNull: false },
    useEmbed: { type: DataTypes.BOOLEAN, defaultValue: false },
});

export default userGuildLevel;
