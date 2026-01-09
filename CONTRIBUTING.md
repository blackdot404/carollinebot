# Contribuindo para carollinebot

Obrigado por querer contribuir! Este projeto usa **Node.js** e **Discord.js v14**. Siga as instruções abaixo para configurar o ambiente, padronizar o código e abrir seu Pull Request.

## Como começar

1. **Faça um fork** e clone o repositório:
   ```bash
   git clone https://github.com/SEU_USUARIO/carollinebot.git
   cd carollinebot
   ```

2. **Instale as dependências**:
   ```bash
   npm install
   ```

3. **Configure o `.env`** a partir de `env.example`:
   ```bash
   cp env.example .env
   ```
   Preencha as variáveis obrigatórias (BOT_TOKEN, BOT_ID, AIVEN_DB, AIVEN_USER, AIVEN_PWD, AIVEN_HOST, AIVEN_PORT). **Nunca** faça commit do `.env`.

4. **Execute em modo desenvolvimento**:
   ```bash
   npm run dev
   ```

> Entrada principal: `src/app.js`. Versão atual: `1.0.0`.

## Padrões de código

- Utilize **ESLint** e **Prettier** antes de abrir PR.
- Comandos recomendados:
  ```bash
  npx eslint .
  npx prettier --write .
  ```

- Estilo de commits: **Conventional Commits** (https://www.conventionalcommits.org).
  Exemplos:
  - `feat: adiciona comando /rank`
  - `fix: corrige avatar nulo no /rank`
  - `chore: ajusta configuração da Discloud`
  - `docs: atualiza README com scripts exatos`

## Fluxo de branches

- `main` → estável
- `feat/*` → novas funcionalidades
- `fix/*` → correções
- `chore/*` → manutenção
- `docs/*` → documentação

Exemplo:
```bash
git checkout -b feat/nome-da-feature
# trabalhe, comite (commits pequenos e claros), empurre seu branch
git push origin feat/nome-da-feature
```

## Abrindo Pull Requests

Antes de abrir um PR, confirme:
- [ ] O código **compila** e o bot **sobe** sem erros
- [ ] `lint` e `format` foram executados
- [ ] Alterações documentadas no **CHANGELOG.md**
- [ ] Cobriu cenários de erro (ex.: usuário não encontrado, permissões, etc.)
- [ ] Descreveu no PR o **o quê** e **por quê**, com prints/gifs quando relevante

## Executando o bot

- **Desenvolvimento**:
  ```bash
  npm run dev
  ```

- **Execução normal**:
  ```bash
  node .
  ```

## Publicação / Release

- Use **SemVer**: `major.minor.patch`.
- Atualize o **CHANGELOG.md** e o `version` no `package.json`.
- Crie uma **release** no GitHub, descrevendo as mudanças.

## Código de Conduta (resumo)

- Seja respeitoso(a) e colaborativo(a).
- Evite linguagem ofensiva.
- Foque em sugestões concretas e reprodutíveis.
- Conflitos devem ser resolvidos de forma aberta e cordial.

> Dúvidas? Abra uma **issue** com o prefixo `[question]`.
