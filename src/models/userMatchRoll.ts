import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserMatchRollModel
    extends Model<
        InferAttributes<UserMatchRollModel>,
        InferCreationAttributes<UserMatchRollModel>
    > {
    guildId: string;
    userId: string;
    rollsUsed: CreationOptional<number>;
    windowStartedAt: Date;
}

const userMatchRoll = sequelize.define<UserMatchRollModel>(
    'userMatchRoll',
    {
        guildId: { type: DataTypes.STRING, allowNull: false },
        userId: { type: DataTypes.STRING, allowNull: false },
        rollsUsed: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
        windowStartedAt: { type: DataTypes.DATE, allowNull: false },
    },
    {
        indexes: [{ unique: true, fields: ['guildId', 'userId'] }],
    },
);

export default userMatchRoll;
