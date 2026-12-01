# Guia de Estudo e Operação — CI/CD e Docker no Homelab (`meu-homelab`)

Este guia documenta a arquitetura, a configuração inicial em um servidor local fictício **meu-homelab** (`192.168.1.100`) e um roteiro prático de laboratório para dominar o fluxo de **CI/CD com GitHub Actions, Docker Compose, Self-Hosted Runner e Rollback**.

---

## Visão Geral do Fluxo

O pipeline do `carollinebot` separa **integração contínua (CI)** na nuvem do GitHub e **entrega contínua (CD)** diretamente no seu homelab:

```text
  PR / Push para main
          │
          ▼
┌──────────────────────────────┐
│  CI (GitHub Cloud: ubuntu)   │  .github/workflows/ci.yml
│  job: quality                │
│  lint → typecheck → test     │
│  → build → docker build      │
└──────────────┬───────────────┘
               │ (apenas push na main com conclusion == success)
               ▼
┌──────────────────────────────┐
│  Deploy (Homelab)            │  .github/workflows/deploy.yml
│  runner: [self-hosted,linux] │
│  build carollinebot:<sha7>   │
│  docker compose up -d        │
│  smoke check + image prune   │
└──────────────────────────────┘

  Ação manual (workflow_dispatch)
          │
          ▼
┌──────────────────────────────┐
│  Rollback (Homelab)          │  .github/workflows/rollback.yml
│  input: image_tag (<sha7>)   │
│  docker compose up --no-build│
│  smoke check                 │
└──────────────────────────────┘
```

### Por que essa arquitetura funciona bem no homelab?

1. **CI na nuvem (`ubuntu-latest`):** Todo Pull Request ou push para `main` executa `pnpm run lint`, `pnpm run typecheck`, `pnpm test`, `pnpm run build` e testa o `docker build -t carollinebot:ci .`. Nada quebrado entra na `main`.
2. **CD no Self-Hosted Runner local sem abrir portas no roteador:** O runner instalado no `meu-homelab` abre conexões *de saída* (HTTPS polling) para o GitHub. O GitHub **não** precisa acessar seu IP residencial via SSH nem webhook público — não é necessário configurar *port forwarding* no roteador.
3. **Rollback instantâneo por tag SHA:** Cada deploy gera uma imagem local tagueada com os 7 primeiros caracteres do commit (`carollinebot:<sha7>`) além de `carollinebot:latest`. Se algo der errado em produção, o workflow `Rollback (Homelab)` sobe a imagem anterior com `--no-build`, sem recompilar nada.
4. **Controle de concorrência:** Tanto `Deploy (Homelab)` quanto `Rollback (Homelab)` compartilham o grupo `deploy-carollinebot` (`cancel-in-progress: false`), evitando que duas implantações rodem ao mesmo tempo no mesmo container.

---

## Pré-requisitos no Servidor (`meu-homelab`)

Antes de começar os passos, acesse o seu servidor via SSH (ajuste usuário, porta e IP para os do seu ambiente):

```bash
ssh -p <PORTA_SSH> deploy-user@192.168.1.100
```

Verifique se o container `postgresql` e a rede Docker externa `pgsql_default` estão ativos, e se o usuário `deploy-user` consegue executar o Docker sem `sudo`:

```bash
docker ps --filter "name=postgresql"
docker network ls --filter "name=pgsql_default"
docker compose version
```

> [!NOTE]
> Se o comando `docker ps` pedir permissão de root, adicione o usuário ao grupo `docker` (`sudo usermod -aG docker deploy-user`) e abra uma nova sessão SSH antes de instalar o runner.

---

## Passo 1 — Preparar pasta e `.env` no servidor

Os workflows `Deploy (Homelab)` e `Rollback (Homelab)` usam `$HOME/carollinebot` do usuário que executa o runner (por exemplo `/home/deploy-user/carollinebot`), esperando `.env` dentro dela e montando `data/` em `/app/src/data` no container para persistir dados de bosses/eventos fora do ciclo de vida do container.

No `meu-homelab` (`192.168.1.100`), crie a estrutura de diretórios:

```bash
mkdir -p "$HOME/carollinebot/data"
```

Crie o arquivo `"$HOME/carollinebot/.env"` com permissão restrita (`chmod 600`). Como o container do bot entra na mesma rede Docker do banco (`pgsql_default`), o `DB_HOST` deve apontar diretamente para o nome do container PostgreSQL (`postgresql`) na porta interna `5432`:

```bash
cat <<'EOF' > "$HOME/carollinebot/.env"
## Variables for the start project
BOT_TOKEN=SEU_TOKEN_DO_BOT_AQUI
BOT_ID=SEU_CLIENT_ID_DO_BOT_AQUI

## Variables for the sequelize
DB_HOST=postgresql
DB_PORT=5432
DB_NAME=NOME_DO_BANCO
DB_USER=USUARIO_DO_BANCO
DB_PASSWORD=SENHA_DO_BANCO
EOF

chmod 600 "$HOME/carollinebot/.env"
```

Confirme o resultado:

```bash
ls -la "$HOME/carollinebot/"
```

Você deve ver `data/` e `.env` com permissões `-rw-------`.

---

## Passo 2 — Instalar o GitHub Actions Self-Hosted Runner (`systemd`)

1. No GitHub, abra o repositório `carollinebot` e acesse:
   **Settings > Actions > Runners > New self-hosted runner**.
2. Selecione **Linux** e arquitetura **x64**.
3. Copie o **token de registro** exibido na tela (ele expira após alguns minutos) e os comandos da etapa *Download* e *Configure*.
4. No `meu-homelab` (como `deploy-user`), crie uma pasta para o runner (por exemplo `~/actions-runner`) e execute o download, extração e configuração exibidos pelo GitHub:

```bash
mkdir -p ~/actions-runner && cd ~/actions-runner
# Cole aqui os comandos curl + tar mostrados na tela do GitHub para a versão mais recente
```

5. Execute `./config.sh` com a URL do repositório e o token gerado no GitHub:

```bash
./config.sh --url https://github.com/<SEU_USUARIO>/carollinebot --token SEU_TOKEN_DE_REGISTRO
```

   - **Runner group:** pressione `Enter` (padrão `Default`).
   - **Name of runner:** por exemplo `meu-homelab`.
   - **Additional labels:** pressione `Enter` (os rótulos padrão `self-hosted,Linux,X64` já atendem `runs-on: [self-hosted, linux]`).
   - **Work folder:** pressione `Enter` (`_work`).

6. Instale e inicie o runner como serviço `systemd` para que ele suba automaticamente com o servidor:

```bash
sudo ./svc.sh install
sudo ./svc.sh start
sudo ./svc.sh status
```

7. Volte para **Settings > Actions > Runners** no GitHub e confirme que `meu-homelab` aparece com status **Idle** (bolinha verde).

> [!TIP]
> Se você adicionou o usuário ao grupo `docker` depois de instalar o serviço do runner, reinicie o serviço com `sudo ./svc.sh stop && sudo ./svc.sh start` para que o processo herde o grupo `docker`.

---

## Passo 3 — Proteger a branch `main` (Branch Protection)

Para garantir que nenhuma alteração chegue à `main` (nem dispare deploy no homelab) sem passar pelo CI:

1. No GitHub, acesse **Settings > Branches** (ou **Rules > Rulesets**).
2. Clique em **Add branch protection rule** e informe o padrão **`main`**.
3. Marque as opções:
   - **Require a pull request before merging** (impede `git push` direto na `main`).
   - **Require status checks to pass before merging**:
     - Opcionalmente marque **Require branches to be up to date before merging**.
     - No campo de busca de status checks, adicione **`quality`** (o nome do job definido em `.github/workflows/ci.yml`, workflow `CI`).
4. Salve a regra.

> [!IMPORTANT]
> O status check `quality` só aparece na busca do GitHub depois que o workflow `CI` tiver rodado pelo menos uma vez no repositório. Se ainda não aparecer, abra um PR inicial (como o desta branch) para registrá-lo.

---

## Passo 4 — Roteiro de Estudo Prático (Labs)

Execute os três laboratórios em sequência para validar todo o ciclo na prática.

### Lab 1 — Ver o CI bloquear um PR com erro proposital

Objetivo: comprovar que o pipeline impede código quebrado de chegar à `main`.

1. Crie uma branch de teste a partir da `main`:
   ```bash
   git checkout main && git pull
   git checkout -b test/lab-ci-fail
   ```
2. Introduza um erro proposital de lint ou teste (por exemplo, uma variável não utilizada em `src/` ou uma asserção falsa em `tests/`).
3. Faça commit, push e abra um Pull Request no GitHub contra `main`.
4. Acompanhe a aba **Checks** do PR:
   - O workflow **CI** (`quality`) vai falhar na etapa `Lint` ou `Test`.
   - Verifique que o botão de **Merge pull request** permanece bloqueado pela regra da `main`.

### Lab 2 — Corrigir, aprovar CI, fazer merge e acompanhar o Deploy automático

Objetivo: observar o fluxo completo nuvem -> homelab até o container subir no Portainer.

1. Na mesma branch `test/lab-ci-fail`, reverta o erro proposital e faça um novo commit + push (ou feche o PR de teste e faça merge de um PR válido).
2. Aguarde o job `quality` ficar verde no PR e clique em **Merge pull request**.
3. Acesse a aba **Actions** no GitHub:
   - O workflow **CI** rodará novamente no commit de merge na `main`.
   - Assim que concluir com sucesso, o workflow **Deploy (Homelab)** será disparado automaticamente no runner `meu-homelab`.
4. No `meu-homelab` (via SSH ou pelo console do **Portainer**):
   - No **Portainer**, verifique em **Containers** que `carollinebot` está `running` e conectado à rede `pgsql_default`.
   - No terminal SSH, acompanhe os logs e confira a imagem em execução:
     ```bash
     docker ps --filter "name=carollinebot"
     docker logs -f carollinebot
     ```

### Lab 3 — Simular um Rollback por tag SHA

Objetivo: treinar recuperação rápida para uma versão anterior já compilada localmente no servidor.

1. Primeiro, liste no `meu-homelab` as tags da imagem `carollinebot` armazenadas no host:
   ```bash
   docker images carollinebot --format "table {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}"
   ```
   Anote uma tag de 7 caracteres anterior à atual (por exemplo `a1b2c3d`).
   *(Se este foi seu primeiro deploy e só houver uma tag SHA, faça mais um pequeno commit de docs/teste via PR para gerar uma segunda imagem `carollinebot:<novo-sha>`).*
2. No GitHub, acesse **Actions > Rollback (Homelab) > Run workflow**.
3. No campo **`image_tag`**, digite a tag SHA anterior (ex.: `a1b2c3d`) e clique em **Run workflow**.
4. Acompanhe a execução no runner local:
   - `Validate target image tag` confirma que `carollinebot:<image_tag>` existe localmente.
   - `Rollback container` executa `docker compose up -d --no-build --remove-orphans` apontando `IMAGE_TAG` para a tag informada.
   - `Smoke check after rollback` valida que o container permanece em execução após 8 segundos.
5. Confirme no servidor ou no Portainer qual imagem o container está usando agora:
   ```bash
   docker inspect -f '{{.Config.Image}}' carollinebot
   docker logs --tail 25 carollinebot
   ```

---

## Comandos Úteis de Diagnóstico (`meu-homelab`)

```bash
# Status e logs do serviço do GitHub Actions Runner
cd ~/actions-runner && sudo ./svc.sh status
journalctl -u actions.runner.* -n 50 --no-pager

# Status do container e inspeção de rede / variáveis
docker inspect -f 'running={{.State.Running}} image={{.Config.Image}}' carollinebot
docker network inspect pgsql_default --format '{{range .Containers}}{{.Name}} {{end}}'

# Logs recentes do bot
docker logs --tail 100 -f carollinebot
```
