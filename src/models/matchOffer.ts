import {
    CreationOptional,
    DataTypes,
    InferAttributes,
    InferCreationAttributes,
    Model,
} from 'sequelize';
import sequelize from '../database/connection';

export type MatchOfferStatus =
    | 'PENDING_OWNER'
    | 'PENDING_BUYER'
    | 'COMPLETED'
    | 'REJECTED'
    | 'EXPIRED'
    | 'CANCELLED';

export interface MatchOfferModel
    extends Model<
        InferAttributes<MatchOfferModel>,
        InferCreationAttributes<MatchOfferModel>
    > {
    id: CreationOptional<number>;
    guildId: string;
    channelId: string;
    malId: number;
    characterName: string;
    sellerId: string;
    buyerId: string;
    basePrice: number;
    counterPrice: CreationOptional<number | null>;
    status: CreationOptional<MatchOfferStatus>;
    expiresAt: Date;
}

const matchOffer = sequelize.define<MatchOfferModel>('matchOffer', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    guildId: { type: DataTypes.STRING, allowNull: false },
    channelId: { type: DataTypes.STRING, allowNull: false },
    malId: { type: DataTypes.INTEGER, allowNull: false },
    characterName: { type: DataTypes.STRING, allowNull: false },
    sellerId: { type: DataTypes.STRING, allowNull: false },
    buyerId: { type: DataTypes.STRING, allowNull: false },
    basePrice: { type: DataTypes.FLOAT, allowNull: false },
    counterPrice: { type: DataTypes.FLOAT, allowNull: true },
    status: {
        type: DataTypes.STRING,
        defaultValue: 'PENDING_OWNER',
        allowNull: false,
    },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
});

export default matchOffer;
