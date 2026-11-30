import {
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface UserReactsModel
    extends Model<
        InferAttributes<UserReactsModel>,
        InferCreationAttributes<UserReactsModel>
    > {
    idEmoji: string;
    strName: string;
    idRole: string;
    strRole: string;
    idGroup: number;
    idGuild: string;
}

const userReacts = sequelize.define<UserReactsModel>('userReacts', {
    idEmoji: DataTypes.STRING,
    strName: DataTypes.STRING,
    idRole: DataTypes.STRING,
    strRole: DataTypes.STRING,
    idGroup: DataTypes.INTEGER,
    idGuild: DataTypes.STRING,
});

export default userReacts;
