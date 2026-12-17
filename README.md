# GLS -- Gerenciador de Ligas Simplificado

SPA full-stack para organizar ligas competitivas de Pokémon. O GLS reúne autenticação de treinadores, regulações customizadas, Pokédex, construção e análise de equipes, relacionamento entre jogadores, campeonatos e arena integrada ao Pokémon Showdown.

## Principais funcionalidades

- **Regulações:** formatos customizáveis com geração, limite de membros, whitelist, banlist, seleção de mecânicas permitidas (como Mega Evoluções e Gigantamax, que ocultam automaticamente formas alternativas desmarcadas) e importação/exportação em JSON.
- **Pokédex competitiva:** catálogo integrado à PokéAPI com filtros por tipos, habilidades, golpes, geração e disponibilidade competitiva.
- **Team Builder:** EVs, IVs, nature, habilidade, item, golpes, imagem shiny quando disponível, validação por regulação, PokePaste e Open Team Sheet.
- **Análise competitiva:** cálculo de stats e dano, speed tiers, comparação de velocidade, cobertura ofensiva e defensiva e sinergia da equipe.
- **Campeonatos:** inscrições por convite, snapshots de regulação, votação de bans/unbans, envio de equipes, rodadas Suíças e chaveamento Top Cut.
- **Arena Pokémon Showdown integrada:** modal de batalha conectado diretamente ao servidor oficial do Pokémon Showdown (`sim3.psim.us` via HTTPS/WSS), com fila de prontidão para os dois jogadores, autenticação automática via proxy de `getassertion`, modo espectador e atualização automática de placar ao término do jogo.
- **Social:** pedidos de amizade, lista de amigos, mensagens, anexos de regulação/equipe e convites de campeonato.
- **Sincronização:** Zustand com persistência local no navegador, API Express e PostgreSQL opcional. Os dados da conta são atualizados por polling a cada 15 segundos enquanto a aba está visível.

Equipes e regulações são sincronizadas com a conta quando a API está disponível. Dados locais existentes são enviados após entrar na conta; sessões anteriores à sincronização precisam entrar novamente. Alterações pendentes permanecem no navegador e são reenviadas quando a conexão retorna: aguarde a sincronização antes de limpar os dados do site. Dados apagados do navegador antes de serem sincronizados não podem ser recuperados pela conta. O armazenamento local JSON do servidor também precisa ser persistente e ter backups.

Evite editar a mesma conta em várias abas simultaneamente; aguarde a sincronização antes de continuar em outra aba.

## Formatos de campeonato

- **Tradicional:** participantes entram, enviam uma equipe válida e disputam as fases Suíça e Top Cut.
- **Draft Snake simultâneo:** após as inscrições, cada participante envia um Pokémon sem ver os picks ainda pendentes dos demais. Cada treinador conquista seis Pokémon únicos. Se houver disputa pelo mesmo Pokémon, a prioridade segue a ordem Snake da rodada; quem perder escolhe novamente. A prioridade inicial é sorteada e inverte a cada rodada.
- **Leilão de Pokémon (`pokemon_auction`):** cada treinador recebe um orçamento inicial em créditos para disputar lotes em tempo real até montar um elenco exclusivo de **10 Pokémon** (mantendo reserva mínima de 1 crédito por vaga restante). Em cada partida do Suíço e do Top Cut, os jogadores escolhem secretamente **6 Pokémon** do elenco e definem **4 ativos em campo**, revelados após a conclusão do confronto.

As partidas podem ser disputadas diretamente pela arena Showdown integrada (com registro automático do vencedor e avanço de MD1/MD3) ou ter o placar registrado manualmente pelo organizador.

Depois do draft ou do leilão, o organizador inicia a fase Suíça assim que todos os elencos/equipes estiverem concluídos.

Antes do início do campeonato, draft ou leilão, participantes podem propor o banimento ou desbanimento de Pokémon e alterar seu voto enquanto a proposta estiver aberta. A aprovação exige maioria dos participantes atuais. O autor pode cancelar sua proposta aberta, e o organizador pode excluir qualquer sugestão; excluir uma proposta aprovada não desfaz a decisão. A decisão atualiza a regulação vinculada dos inscritos e a regulação original do organizador, e equipes afetadas por um banimento precisam ser reenviadas. A entrada ou saída de participantes recalcula o eleitorado; o início da competição cancela votações abertas.

## Team Builder e regulações de campeonatos

- As pesquisas de Pokémon permitem ordenar pelos seis atributos base, em ordem crescente ou decrescente. A ordenação considera todos os resultados filtrados antes da paginação e carrega os atributos quando necessário.
- O catálogo inclui itens equipáveis com efeito em combate, Mega Stones, cristais Z e frutas utilizáveis por golpes como Natural Gift, também disponíveis na importação de equipes. Itens usados pelo treinador, como poções, não são incluídos; a disponibilidade depende do jogo e da regulação.
- Na seleção de golpes, filtre pela prioridade e ordene pelo poder ou precisão, em ordem crescente ou decrescente. Golpes sem valor numérico aparecem ao final da ordenação.
- O gênero disponível depende da espécie e da forma; a importação e a exportação usam os marcadores `(M)` e `(F)` do Pokémon Showdown.
- Na Pokédex Nacional, o jogo de referência é o jogo elegível mais recente com golpes cadastrados para o Pokémon na PokéAPI. Champions tem prioridade quando há dados disponíveis; jogos Legends e remakes (BDSP, ORAS, HGSS e FireRed/LeafGreen) são desconsiderados. A lista inclui tutor, lembrança e golpes de pré-evoluções. A disponibilidade individual não garante a legalidade de todas as combinações de golpes.
- Regulações importadas de campeonatos ficam vinculadas ao snapshot e são atualizadas com os bans recebidos do campeonato. Para editar uma versão independente, duplique a regulação.

## Como rodar localmente

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Para compilar e iniciar a aplicação completa (frontend + API + arena Showdown) em um único comando:
   ```bash
   npm run dev
   ```
   O sistema ficará disponível em `http://localhost:3000` (usando `server/data/db.json` localmente ou `DATABASE_URL` se configurada).

3. Para rodar separadamente a API já compilada:
   ```bash
   npm run build
   npm start
   ```

## Scripts

| Comando | Função |
| --- | --- |
| `npm run dev` | Compila o frontend (`dist/`) e inicia o servidor Express na porta `3000`. |
| `npm run dev:client` | Inicia apenas o servidor Vite de desenvolvimento com hot reload. |
| `npm run build` | Executa o TypeScript (`tsc`) e gera o build de produção em `dist/`. |
| `npm start` | Inicia a API Express e serve o build em `dist/`. |
| `npm test` | Executa os testes de regressão com Vitest. |
| `npm run preview` | Serve localmente o build gerado pelo Vite. |

## Armazenamento e ambiente

Em desenvolvimento local, sem variáveis configuradas, a API usa `server/data/db.json`. Em produção, basta definir `DATABASE_URL` (por exemplo, PostgreSQL gratuito do Neon no Render); as tabelas são criadas automaticamente na inicialização da API. Veja o modelo em `.env.example`.

Variáveis aceitas pelo servidor:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP do Express. |
| `DATABASE_URL` | vazio | String de conexão PostgreSQL (usa JSON local se omitida). |
| `DATA_DIR` | `server/data` | Diretório usado para o `db.json` no modo local. |
| `SHOWDOWN_CLIENT_URL` | `/showdown-client` | Base da URL da arena embutida do Showdown. |
| `SHOWDOWN_WS_URL` | `wss://sim3.psim.us/showdown/websocket` | WebSocket do servidor Showdown usado pela ponte de arbitragem. |
| `SHOWDOWN_BRIDGE_SECRET` | valor interno padrão | Segredo HMAC usado para assinar tokens temporários da arena. |

O endpoint `GET /api/health` informa se o armazenamento ativo é `postgres` ou `local`.

## Desenvolvimento

Consulte [AGENTS.md](./AGENTS.md) para o mapa da arquitetura, convenções e orientações de exploração e validação do código.

Visão geral da arquitetura:

- `src/features/`: páginas e componentes de cada módulo.
- `src/domain/`: modelos, regras de negócio, validadores, serializadores e calculadoras puras.
- `src/store/`: estado Zustand, persistência local e sincronização com a API.
- `src/services/`: PokéAPI, cache IndexedDB, imagens e utilitários técnicos.
- `server/index.js`: API Express, armazenamento local/PostgreSQL, proxy de `getassertion` e HTML da arena Showdown.
- `server/showdownBridge.js`: ponte WebSocket com o servidor oficial do Pokémon Showdown para pareamento e registro automático de placares.
- `showdown/embed-snippet.html`: script/CSS injetado na arena embutida do Showdown.

## Deploy no Render + Neon

O arquivo `render.yaml` já configura o serviço pronto para o Render:

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`

Não é necessário clonar nem compilar o repositório do Pokémon Showdown durante o build do Render: o servidor serve diretamente o cliente clássico embutido carregando os assets oficiais de `play.pokemonshowdown.com` e conectando em `sim3.psim.us:443`.

1. Crie uma conta gratuita no [Neon](https://neon.tech) e copie a **Connection String** (`postgresql://...`).
2. No painel do Web Service no [Render](https://render.com), abra **Environment**, adicione `DATABASE_URL` (e opcionalmente `SHOWDOWN_BRIDGE_SECRET`) e salve.
3. Acesse `https://seu-site.onrender.com/api/health` e confirme `"storage": "postgres"`.
