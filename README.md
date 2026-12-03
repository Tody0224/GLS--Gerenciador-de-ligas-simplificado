# GLS -- Gerenciador de Ligas Simplificado

Aplicação web full-stack para criação e gerenciamento de regulações competitivas de Pokémon, autenticação de treinadores, lista de amigos, chat em tempo real, campeonatos (Suíço + Top Cut) e construção de equipes integradas à **PokéAPI**.

## Formatos de campeonato

- **Tradicional:** participantes entram, enviam uma equipe válida e disputam as fases Suíça e Top Cut.
- **Draft Snake simultâneo:** após as inscrições, cada participante envia um Pokémon sem ver os picks ainda pendentes dos demais. Cada treinador conquista seis Pokémon únicos. Se houver disputa pelo mesmo Pokémon, a prioridade segue a ordem Snake da rodada; quem perder escolhe novamente. A prioridade inicial é sorteada e inverte a cada rodada.

Depois do draft, cada participante monta e envia uma equipe com exatamente os seis Pokémon que conquistou. O organizador só pode iniciar a fase Suíça quando o draft terminar e houver equipes prontas suficientes.

## Como rodar localmente

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Gere o build do front-end e inicie o servidor da API:
   ```bash
   npm run build
   npm start
   ```
   O sistema ficará disponível em `http://localhost:3000` (usando `server/data/db.json` localmente ou `DATABASE_URL` se configurada).

Para executar os testes de regressão:
```bash
npm test
```

## Desenvolvimento

Consulte [AGENTS.md](./AGENTS.md) para o mapa da arquitetura, convenções e orientações de exploração e validação do código.

## Banco de dados online gratuito e sem expiração (Neon + Render)

1. Crie uma conta gratuita em **https://neon.tech** (plano Free não expira).
2. Crie um projeto e copie a **Connection String** (`postgresql://...`).
3. No painel do seu **Web Service** no **Render**, vá em **Environment**, adicione a variável `DATABASE_URL` colando a URL copiada e salve.
4. Acesse `https://seu-site.onrender.com/api/health` e confirme `"storage": "postgres"`.
