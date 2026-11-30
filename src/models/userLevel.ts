import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserLevelModel
    extends Model<
        InferAttributes<UserLevelModel>,
        InferCreationAttributes<UserLevelModel>
    > {
    guildId: string;
    userId: string;
    userXp: CreationOptional<number>;
    userLevel: CreationOptional<number>;
}

const userLevel = sequelize.define<UserLevelModel>('userLevel', {
    guildId: { type: DataTypes.STRING, allowNull: false },
    userId: { type: DataTypes.STRING, allowNull: false },
    userXp: { type: DataTypes.INTEGER, defaultValue: 0 },
    userLevel: { type: DataTypes.INTEGER, defaultValue: 1 },
});

export default userLevel;
