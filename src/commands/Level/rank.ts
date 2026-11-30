import { GuildMember, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Top } from 'canvafy';
import Level from '../../models/userGuildLevel';
import Users from '../../models/userLevel';
import type { Command } from '../../types';
import { logger } from '../../utils/logger';

const rankCommand: Command = {
    data: new SlashCommandBuilder()
        .setName('rank')
        .setDescription('Mostra o TOP 10 do servidor.'),

    async execute(interaction, client) {
        if (!interaction.guild) return;

        const guild = interaction.guild;
        const guildId = guild.id;
        const userId = interaction.user.id;

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const existingLevel = await Level.findOne({ where: { guildId } });
        if (!existingLevel) {
            return interaction.editReply({
                content: 'Sistema de level nao esta ativo.',
            });
        }

        try {
            const topUsers = await Users.findAll({
                order: [
                    ['userLevel', 'DESC'],
                    ['userXp', 'DESC'],
                ],
                limit: 10,
                attributes: ['userId', 'userLevel'],
                where: { guildId },
            });

            if (topUsers.length === 0) {
                return interaction.editReply({
                    content: 'O rank do seu servidor esta vazio.',
                });
            }

            // IDs como string (evita perda de precisão)
            const ids = topUsers.map((u) => String(u.userId));

            // Tenta buscar membros em lote (requer GuildMembers intent)
            let fetchedMembers: Map<string, GuildMember> = new Map();
            try {
                const col = await guild.members.fetch({
                    user: ids,
                });
                fetchedMembers = col;
            } catch (e) {
                logger.warn(
                    'RANK',
                    'Falha ao buscar membros em lote (intent?):',
                    e instanceof Error ? e.message : e,
                );
            }

            const usersData = await Promise.all(
                topUsers.map(async (u, index) => {
                    const id = String(u.userId);

                    // 1) Tenta membro da guild
                    const member = fetchedMembers.get(id);
                    let user = member?.user;

                    // 2) Se não tiver, tenta buscar o User global
                    if (!user) {
                        try {
                            user = await client.users.fetch(id, {
                                force: true,
                            });
                        } catch {
                            // se falhar, continua com undefined e usa fallback
                        }
                    }

                    const name =
                        member?.displayName ??
                        user?.globalName ??
                        user?.username ??
                        `Desconhecido (${id})`;

                    const avatar =
                        member?.displayAvatarURL?.({ size: 256 }) ??
                        user?.displayAvatarURL?.({ size: 256 }) ??
                        'https://cdn.discordapp.com/embed/avatars/0.png';

                    return {
                        top: index + 1,
                        avatar,
                        tag: name,
                        score: Number(u.userLevel) || 0,
                    };
                }),
            );

            const top = await new Top()
                .setOpacity(0.6)
                .setScoreMessage('Level:')
                .setabbreviateNumber(false)
                .setBackground('color', '#000')
                .setColors({
                    box: '#212121',
                    username: '#ffffff',
                    score: '#ffffff',
                    firstRank: '#f7c716',
                    secondRank: '#9e9e9e',
                    thirdRank: '#94610f',
                })
                .setUsersData(usersData)
                .build();

            return interaction.editReply({
                files: [
                    { attachment: top, name: `top-${userId}-${guildId}.png` },
                ],
            });
        } catch (error) {
            logger.error('RANK', 'Erro no comando /rank:', error);
            return interaction.editReply({
                content:
                    'Ocorreu um erro no sistema de level, fale com o administrador. :pleading_face: ',
            });
        }
    },
};

export default rankCommand;
