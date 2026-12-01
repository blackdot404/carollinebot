# Changelog

Todas as mudanças notáveis neste projeto serão documentadas aqui.

O formato segue **Keep a Changelog** (https://keepachangelog.com/pt-BR/1.0.0/) e este projeto adere a **Semantic Versioning** (https://semver.org/lang/pt-BR/).

## [Unreleased]

### Added
- Comando `/boss` (categoria `Tools`) para alertas de World Bosses do Black Desert Online 5 minutos antes e no horário exato do spawn, com configuração por servidor de canal, cargo ou `@here`, ícones estilizados dos bosses em `src/img/bosses/` e composição diagonal automática quando 2 ou mais bosses nascem juntos, agenda em `src/data/bdoBosses.json` preparada para múltiplas regiões e gerenciamento de horários exclusivo para o dono do bot (`add`/`rm`)

---

## [2.1.0] - 2026-12-01

### Added
- Containerização com `Dockerfile` multi-stage (`node:22-bookworm-slim` com dependências nativas para `canvas`/`canvafy` e usuário não-root `node`) e `.dockerignore`
- Orquestração via `docker-compose.yml` integrada à rede externa `pgsql_default` e volume persistente para `src/data` (configurável via `IMAGE_TAG`, `ENV_FILE_PATH` e `BOSS_DATA_PATH`)
- Workflows de GitHub Actions para CI na nuvem (`.github/workflows/ci.yml`: lint, typecheck, testes, build TypeScript e build Docker), deploy automático em Self-Hosted Runner (`.github/workflows/deploy.yml`) e rollback manual por tag SHA (`.github/workflows/rollback.yml`)
- Guia prático de estudo e operação para homelab em `docs/ci-cd-homelab.md`

---

## [2.0.0] - 2026-11-30

### Added
- Comando `/match` (categoria `Games`) integrado à API `jikan.aarecords.tech` (`/v4/random/characters` com cache-busting para evitar respostas repetidas da CDN), embed interativo, limite de 5 tentativas a cada 2 horas, reações configuráveis (`💖`, `🔄`, `❌`), propostas de compra por DM (com aceite, recusa ou contraproposta acima do valor calculado) e transferência automática após 24 horas sem resposta do dono
- Migração completa do código-fonte para **TypeScript** (`strict: true`) com build para `dist/` e execução em desenvolvimento via `tsx`
- Logger colorido padronizado no terminal com data e hora (`YYYY-MM-DD HH:mm:ss`) e níveis (`INFO`, `OK`, `WARN`, `ERROR`, `DEBUG`)
- Suíte de testes unitários com `node:test` (`pnpm test`)

### Changed
- **Breaking:** variáveis de ambiente do PostgreSQL padronizadas de `AIVEN_*` para `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` (atualize `.env` e painel da Discloud antes do deploy)
- **Breaking:** entrada da aplicação alterada para `dist/app.js` no `package.json` e `discloud.config`, exigindo `npm run build` (`tsc`) antes de iniciar
- ESLint atualizado para flat config (`eslint.config.mjs`) com `typescript-eslint`
- Respostas efêmeras atualizadas para `MessageFlags.Ephemeral` (removendo `ephemeral: true` depreciado)

### Fixed
- Registro de todos os modelos Sequelize antes de `sequelize.sync()` para evitar erro de tabela inexistente na inicialização
- Transação com lock ordenado no `/pagar`, incremento atômico de saldo por mensagem e correção de arredondamento decimal (`roundToFixed`)
- Prevenção de vazamento de memória e colisão de coletores no `/help`
- Validação de emojis personalizados e isolamento por servidor no `/tag`, além de suporte a reações parciais e busca por ID de cargo
- Desempate consistente por `userXp` entre `/level` e `/rank` e resposta de erro corrigida no `/rank`

### Removed
- Dependências não utilizadas (`@napi-rs/canvas`, `nodemon`, `eslint-config-standard`, `eslint-plugin-import`, `eslint-plugin-n`, `eslint-plugin-promise`) e download HTTP redundante no `/rules`

---

## [1.0.0] - 2025-09-10

### Added
- Estrutura base do bot com **Discord.js v14**
- `env.example` para variáveis de ambiente
- Configurações de **ESLint** e **Prettier**
- Arquivo `discloud.config` para deploy na Discloud
- `README.md` com instruções de setup e execução

### Changed
- (inicial)

### Fixed
- (inicial)
