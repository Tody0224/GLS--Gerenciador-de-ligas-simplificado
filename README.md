# GLS -- Gerenciador de Ligas Simplificado

Aplicação web full-stack para criação e gerenciamento de regulações competitivas de Pokémon, autenticação de treinadores, lista de amigos, chat em tempo real, campeonatos (Suíço + Top Cut) e construção de equipes integradas à **PokéAPI**.

## Como rodar localmente

### Pelo Makefile no Windows

Instale as dependências e inicie a aplicação:

```bash
npm install
make run
```

O comando gera o frontend e inicia a aplicação em `http://localhost:3000`.

Sem o Make, use `npm run build` e depois `npm start`. Localmente, os dados ficam em `server/data/db.json`; com `DATABASE_URL`, o app usa PostgreSQL.

## Banco de dados online gratuito e sem expiração (Neon + Render)

1. Crie uma conta gratuita em **https://neon.tech** (plano Free não expira).
2. Crie um projeto e copie a **Connection String** (`postgresql://...`).
3. No painel do seu **Web Service** no **Render**, vá em **Environment**, adicione a variável `DATABASE_URL` colando a URL copiada e salve.
4. Acesse `https://seu-site.onrender.com/api/health` e confirme `"storage": "postgres"`.

## Acesso Rápido

- **Usuário de demonstração:** `treinador`
- **Senha:** `1234`
- Contas extras de demonstração: `cynthia` e `red` (senha `1234`).
