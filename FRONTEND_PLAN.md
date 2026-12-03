# Plano de Evolução de Front-End & UX — GLS (Gerenciador de Ligas Simplificado)

Este documento registra o roadmap completo de melhorias de interface, experiência competitiva e design system para que nenhuma frente seja esquecida entre versões.

---

## Etapa 1 — Nova Identidade Visual + Sistema de Toasts/Skeletons + Landing Page (Concluída em v0.13.0)

- **Identidade Visual & Tokens Semânticos (`tailwind.config.js`, `src/index.css`)**:
  - Tipografia esportiva/competitiva (`Plus Jakarta Sans` + `Inter` + `JetBrains Mono` com `tabular-nums` para EVs, IVs, rolls e placares).
  - Paleta profunda (`#060913` / `#0B1120` / `#111827`) com gradientes sutis de arena (`arena-grid`), bordas translúcidas (`gls-card`, `gls-surface`) e acentos de alto contraste (`indigo`, `emerald`, `amber`, `rose`).
  - Classe utilitária `.tabular-nums` aplicada globalmente em badges numéricos, calculadoras e placares.
- **Sistema Global de Toasts (`src/store/useToastStore.ts`, `src/components/feedback/ToastContainer.tsx`)**:
  - Notificações não-intrusivas no canto inferior direito (`success`, `error`, `info`, `warning`) com barra de progresso, fechamento manual e suporte a `aria-live`.
  - Integrado nas ações principais (login, logout, cópia de PokePaste, cópia de cálculos de dano, alteração de senha).
- **Skeletons Reutilizáveis (`src/components/feedback/LoadingSkeleton.tsx`)**:
  - Variantes estruturadas (`grid`, `table`, `panel`, `cards`) substituindo telas em branco e spinners genéricos durante carregamento de rotas e PokéAPI.
- **Landing Page Pública (`src/features/landing/LandingPage.tsx`, `src/app/router.tsx`)**:
  - Rota raiz `/` aberta ao público com apresentação do ecossistema competitivo (Team Builder + OTS, Calculadora de Dano, Speed Tiers, Snake Draft e Leilão de Pokémon), demonstração interativa dos pilares e acesso direto para **Entrar**, **Criar Conta** ou **Testar Conta Demo**.
  - Usuários já autenticados são redirecionados automaticamente para `/regulacoes` (ou podem visitar `/sobre` a qualquer momento).

---

## Etapa 2 — Redesign do Team Builder (Próxima)

- **Header Unificado & Barra Persistente dos 6 Slots**:
  - Manter os 6 slots da equipe visíveis e clicáveis no topo mesmo ao alternar entre **Montar Equipe**, **Comparação de Velocidade**, **Cobertura & Sinergias** e **Calculadora de Dano**.
  - Feedback visual via toast ao importar/exportar PokePaste, duplicar ou limpar slots.
- **Editor Competitivo Aprimorado**:
  - Barra de progresso visual de EVs (0 a 510) com alertas de desperdício (EVs não múltiplos de 4 no nível 50).
  - Pré-visualização lado a lado dos atributos finais calculados (Nível 50 vs. Nível 100) em tempo real.
  - Atalhos rápidos de spreads competitivos comuns (`252/252/4`, `Bulk Físico`, `Bulk Especial`, `Trick Room 0 Spe IV`).

---

## Etapa 3 — Upgrade Visual na Calculadora de Dano & Speed Tiers

- **Calculadora de Dano (`DamageCalculatorView.tsx`)**:
  - Seletor visual de Pokémon da regulation com sprite, tipos e busca instantânea em dropdown customizado (substituindo o `<select>` nativo).
  - Modo **Varredura contra a Equipe / Meta**: visualizar em tabela compacta o dano de um golpe contra múltiplos alvos simultaneamente.
  - Histórico rápido dos últimos cálculos realizados na sessão.
- **Comparação de Velocidade (`SpeedComparisonView.tsx`)**:
  - Régua visual horizontal / faixas comparativas mostrando claramente quem ultrapassa quem sob **Tailwind**, **Choice Scarf**, **Trick Room** e **Paralisia**.
  - Destaque automático de *speed ties* e margens de +1 ponto de velocidade.

---

## Etapa 4 — Melhoria Visual nos Torneios (Draft, Leilão, Suíço e Top Cut) + Mobile UX

- **Linha do Tempo de Fases do Torneio**:
  - Stepper visual no topo de `TournamentDetailPage.tsx` (`Inscrições → Draft / Leilão → Rodadas Suíças → Top Cut → Campeão`).
- **Salas de Draft & Leilão em Tempo Real**:
  - Destaque visual para o jogador da vez, histórico compacto de escolhas/arremates e indicador de saldo restante por treinador.
- **Responsividade Mobile & Atalhos de Teclado**:
  - Navegação inferior fixa (*bottom nav*) no mobile para acesso rápido às abas principais com uma mão.
  - Atalhos de teclado globais (`Esc` para fechar modais, `1-6` para alternar slots no Team Builder, `/` para focar busca).
