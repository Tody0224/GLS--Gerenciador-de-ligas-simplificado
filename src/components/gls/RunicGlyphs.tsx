import React from 'react';

export interface RunicGlyphProps {
  className?: string;
  strokeWidth?: number;
}

const baseProps = (className = 'w-4 h-4', strokeWidth = 1.65) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'square' as const,
  strokeLinejoin: 'miter' as const,
  className,
  'aria-hidden': true,
});

/** Runa Geométrica — Regulações / Protocolo (Linha 1, Coluna 1) */
export const GlsGlyphRegulations: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M8 4.5H15.5L19.5 11.5" />
    <path d="M7.5 4.5L3.5 11.5L7.5 18.5H15.5" />
    <path d="M6.5 11.5L10.5 7.5" />
    <path d="M9.5 14.5H13.5" />
    <path d="M13 8.5L15 11.5" />
  </svg>
);

/** Runa Geométrica — Pokédex / Arquivo (Linha 2, Coluna 3) */
export const GlsGlyphPokedex: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M8.5 5L4.5 11.5L8.5 18.5" />
    <path d="M15.5 5L19.5 11.5H11" />
    <path d="M6 11.5H11.5" />
    <path d="M11 11.5L10 15" />
  </svg>
);

/** Runa Geométrica — Equipes / Formação (Linha 1, Coluna 5) */
export const GlsGlyphTeams: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M8 4.5H15.5" />
    <path d="M4.5 10L8.5 18.5" />
    <path d="M19.5 10L15.5 18.5" />
    <path d="M8.5 12H16.5" />
    <path d="M10.5 9L14.5 15.5" />
  </svg>
);

/** Runa Geométrica — Campeonatos / Chaveamento (Linha 5, Coluna 3) */
export const GlsGlyphTournaments: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M4.5 12L10.5 5.5L19.5 12" />
    <path d="M7.5 18.5H15.5" />
    <path d="M9.5 8.5L14 16" />
    <path d="M7 11.5L11.5 16" />
    <path d="M13 8.5L16.5 12" />
  </svg>
);

/** Runa Geométrica — Social / Rede (Linha 3, Coluna 4) */
export const GlsGlyphSocial: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M10 5.5H16.5L19.5 11.5H14.5" />
    <path d="M4 12L7.5 18.5L13 10.5" />
    <path d="M6.5 15.5H15.5" />
    <path d="M10.5 7.5L9 11" />
  </svg>
);

/** Runa Geométrica — Arena / Batalha (Linha 4, Coluna 2) */
export const GlsGlyphBattle: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M4.5 11.5L8.5 5H15.5L19.5 11.5L15.5 18.5" />
    <path d="M5.5 13L8.5 18.5" />
    <path d="M10 8.5L14.5 14" />
    <path d="M14.5 8.5L10.5 15.5" />
  </svg>
);

/** Runa Geométrica — Sistema / Núcleo (Linha 6, Coluna 4) */
export const GlsGlyphSystem: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M7.5 5.5H15.5" />
    <path d="M6 12L11.5 7.5L17.5 14" />
    <path d="M9.5 11.5L13.5 15" />
    <path d="M6.5 18.5H16.5" />
  </svg>
);

/** Runa Geométrica — Calculadora / Precisão (Linha 2, Coluna 2) */
export const GlsGlyphCalculator: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M7.5 5H15.5" />
    <path d="M10 5L14.5 12L10.5 18.5H16.5L19.5 12.5" />
    <path d="M12.5 8.5L10.5 12.5L15.5 15.5" />
  </svg>
);

/** Runa Geométrica — Velocidade / Vetor (Linha 6, Coluna 1) */
export const GlsGlyphSpeed: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M4.5 11.5L8.5 5H16" />
    <path d="M8.5 8.5H15.5L19 13.5L15.5 18.5" />
    <path d="M11 8.5L8.5 14" />
    <path d="M14.5 11L12.5 15.5" />
  </svg>
);

/** Runa Geométrica — Sinergia / Matriz (Linha 5, Coluna 5) */
export const GlsGlyphSynergy: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M8 5H15.5" />
    <path d="M4.5 11.5L8 18.5H15.5L19.5 11.5" />
    <path d="M9 8.5L10.5 13" />
    <path d="M13 8.5L14.5 13" />
    <path d="M10 15.5H14" />
  </svg>
);

/** Runa Geométrica — Autenticação / Acesso (Linha 1, Coluna 4) */
export const GlsGlyphAuth: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M8.5 4.5L4.5 11.5L8.5 18.5" />
    <path d="M9.5 6.5L6.5 11.5L9.5 16.5" />
    <path d="M10.5 9.5H16" />
    <path d="M19.5 11.5L15.5 18.5" />
    <path d="M12.5 12L14 15" />
  </svg>
);

/** Runa Geométrica — Nó / Marcador (Linha 3, Coluna 3) */
export const GlsGlyphHexNode: React.FC<RunicGlyphProps> = ({ className, strokeWidth }) => (
  <svg {...baseProps(className, strokeWidth)}>
    <path d="M4.5 11.5L8.5 5.5H15.5" />
    <path d="M8.5 18.5H15.5L19.5 12" />
    <path d="M8.5 6.5L12.5 12.5" />
    <path d="M10.5 14H13.5" />
  </svg>
);
