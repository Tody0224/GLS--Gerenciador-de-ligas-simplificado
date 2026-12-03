# Guia para agentes de código

Leia este arquivo antes de explorar o repositório. O objetivo é localizar rapidamente o código relevante sem carregar arquivos grandes ou dependências sem necessidade.

## Contexto do projeto

GLS é uma SPA de gerenciamento de equipes e campeonatos Pokémon, com React, TypeScript, Zustand, TanStack Query, Vite e uma API Express.

## Mapa do código

- `src/app/`: roteamento e layout autenticado.
- `src/features/<feature>/`: páginas e componentes específicos de cada funcionalidade.
- `src/components/`: componentes reutilizáveis entre funcionalidades.
- `src/domain/`: modelos, constantes, validadores, serializers e cálculos de regras de negócio.
- `src/store/`: estado Zustand, persistência local e sincronização com a API.
- `src/services/`: integrações e operações técnicas, como PokéAPI, cache IndexedDB e imagens.
- `server/index.js`: inicialização Express, armazenamento local/PostgreSQL e todas as rotas HTTP. É atualmente um arquivo monolítico; procure rotas com `rg` e leia apenas os trechos necessários.
- `server/data/db.json`: dados do fallback local; não o altere para implementar comportamento da aplicação.

Fluxo comum: página em `features/` → store ou serviço → lógica pura em `domain/`. Mantenha regras de negócio fora dos componentes quando já houver um módulo de domínio apropriado.

## Comandos

- `npm run dev`: inicia o Vite em `localhost:5173`; `/api` é encaminhado para `localhost:3000`.
- `npm run build`: executa `tsc` e gera o build Vite em `dist/`.
- `npm test`: executa os testes de regressão com Vitest.
- `npm start`: inicia o Express em `localhost:3000` e serve `dist/`; gere o build antes.
- Para mudanças TypeScript, execute `npm test` quando houver cobertura relacionada e `npm run build` como verificação mínima.

## Convenções e pontos de atenção

- TypeScript está em modo `strict`. Reutilize os modelos e validadores de `domain/`; evite casts que ocultem erros.
- A interface está em português; preserve textos e convenções existentes nos componentes alterados.
- Stores Zustand podem persistir dados no navegador. Não altere suas chaves de persistência sem migração compatível.
- A API usa PostgreSQL quando `DATABASE_URL` está configurada e JSON local como fallback. Preserve a compatibilidade dos formatos retornados e persistidos.
- `src/services/pokeapi/client.ts` centraliza chamadas e cache IndexedDB. `endpoints.ts` transforma dados da PokéAPI, herda golpes dos ancestrais e expande filtros de golpes pela cadeia evolutiva.
- Campeonatos guardam snapshots da regulação; a sincronização entre store, servidor e participantes é responsabilidade de `useTournamentsStore`.
- Antes de renomear ou mover arquivos, busque imports e rotas com `rg`; prefira não reorganizar uma pasta apenas para padronizar idioma.

## Exploração eficiente

1. Localize a página ou símbolo com `rg`/`glob`, restringindo a busca a `src/` ou à funcionalidade correspondente.
2. Siga apenas o fluxo necessário entre página, store, serviço e domínio.
3. Para rotas de servidor, busque o caminho `app.get`, `app.post`, `app.put` ou `app.delete` em `server/index.js` e leia a faixa correspondente.
4. Não leia `node_modules/`, `dist/` ou `server/data/db.json` salvo quando a tarefa exigir explicitamente.
5. Valide o comportamento diretamente afetado e execute `npm run build` para mudanças de código.
