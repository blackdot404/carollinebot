import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export interface MatchCharacterModel
    extends Model<
        InferAttributes<MatchCharacterModel>,
        InferCreationAttributes<MatchCharacterModel>
    > {
    guildId: string;
    malId: number;
    ownerId: string;
    characterName: string;
    imageUrl: CreationOptional<string | null>;
    favorites: CreationOptional<number>;
    price: number;
}

const matchCharacter = sequelize.define<MatchCharacterModel>(
    'matchCharacter',
    {
        guildId: { type: DataTypes.STRING, allowNull: false },
        malId: { type: DataTypes.INTEGER, allowNull: false },
        ownerId: { type: DataTypes.STRING, allowNull: false },
        characterName: { type: DataTypes.STRING, allowNull: false },
        imageUrl: { type: DataTypes.STRING, allowNull: true },
        favorites: { type: DataTypes.INTEGER, defaultValue: 0, allowNull: false },
        price: { type: DataTypes.FLOAT, allowNull: false },
    },
    {
        indexes: [{ unique: true, fields: ['guildId', 'malId'] }],
    },
);

export default matchCharacter;
