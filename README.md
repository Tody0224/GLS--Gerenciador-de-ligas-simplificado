# GLS -- Gerenciador de Ligas Simplificado

Aplicação web full-stack para criação e gerenciamento de regulações competitivas de Pokémon, autenticação de treinadores, lista de amigos, chat em tempo real, campeonatos (Suíço + Top Cut) e construção de equipes integradas à **PokéAPI**.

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

## Desenvolvimento

Consulte [AGENTS.md](./AGENTS.md) para o mapa da arquitetura, convenções e orientações de exploração e validação do código.

## Banco de dados online gratuito e sem expiração (Neon + Render)

1. Crie uma conta gratuita em **https://neon.tech** (plano Free não expira).
2. Crie um projeto e copie a **Connection String** (`postgresql://...`).
3. No painel do seu **Web Service** no **Render**, vá em **Environment**, adicione a variável `DATABASE_URL` colando a URL copiada e salve.
4. Acesse `https://seu-site.onrender.com/api/health` e confirme `"storage": "postgres"`.

## Acesso Rápido

- **Usuário de demonstração:** `treinador`
- **Senha:** `1234`
- Contas extras de demonstração: `cynthia` e `red` (senha `1234`).
