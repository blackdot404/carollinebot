import {
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserGuildModel
    extends Model<
        InferAttributes<UserGuildModel>,
        InferCreationAttributes<UserGuildModel>
    > {
    Guild: string;
    Channel: string;
    RoleChannel: string;
    Msg: string;
    Role: string;
}

const userGuild = sequelize.define<UserGuildModel>('userGuild', {
    Guild: DataTypes.STRING,
    Channel: DataTypes.STRING,
    RoleChannel: DataTypes.STRING,
    Msg: DataTypes.STRING,
    Role: DataTypes.STRING,
});

export default userGuild;
