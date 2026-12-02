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
   O sistema ficará disponível em `http://localhost:3000`.

   *(Para desenvolvimento com hot-reload, rode `npm start` em um terminal e `npm run dev` em outro.)*

## Como publicar no Render

Configure o serviço no Render como **Web Service** (não Static Site):

- **Runtime:** `Node`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`

## Acesso Rápido

- **Usuário de demonstração:** `treinador`
- **Senha:** `1234`
- Contas extras de demonstração: `cynthia` e `red` (senha `1234`).
