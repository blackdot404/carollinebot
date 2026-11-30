import {
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserGuildSettingsModel
    extends Model<
        InferAttributes<UserGuildSettingsModel>,
        InferCreationAttributes<UserGuildSettingsModel>
    > {
    Guild: string;
    LogChannel: string;
}

const userGuildSettings = sequelize.define<UserGuildSettingsModel>(
    'userGuildSettings',
    {
        Guild: DataTypes.STRING,
        LogChannel: DataTypes.STRING,
    },
);

export default userGuildSettings;
