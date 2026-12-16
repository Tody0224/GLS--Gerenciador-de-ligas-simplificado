import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { UnifiedPokemonFilterBar } from './UnifiedPokemonFilterBar';
import { EMPTY_UNIFIED_FILTER_STATE } from '../../domain/calculators/unifiedPokemonFilter';

it('renders UnifiedPokemonFilterBar with search input, tags button and handles active tags', () => {
  const markupWithTags = renderToStaticMarkup(
    <UnifiedPokemonFilterBar
      value={{
        ...EMPTY_UNIFIED_FILTER_STATE,
        types: ['fire'],
        moves: ['trick-room'],
        abilities: ['intimidate'],
        nameTerms: ['charizard'],
      }}
      onChange={() => {}}
      liveText=""
      onLiveTextChange={() => {}}
      enableAbilities
      enableMoves
      enableSpeedFilters
    />
  );

  // Verifies tags rendered in the single bar
  expect(markupWithTags).toContain('Tipo: Fogo');
  expect(markupWithTags).toContain('Golpe: trick room');
  expect(markupWithTags).toContain('Hab: intimidate');
  expect(markupWithTags).toContain('Nome: charizard');
  expect(markupWithTags).toContain('aria-label="Filtro unificado por tags"');
  expect(markupWithTags).toContain('Limpar');
});

it('renders UnifiedPokemonFilterBar empty state with custom placeholder, tag trigger and rightSlot', () => {
  const markupEmpty = renderToStaticMarkup(
    <UnifiedPokemonFilterBar
      value={EMPTY_UNIFIED_FILTER_STATE}
      onChange={() => {}}
      liveText=""
      onLiveTextChange={() => {}}
      rightSlot={<select aria-label="Ordenar"><option>Pokédex (#)</option></select>}
      placeholder="Pesquisa unificada..."
    />
  );

  expect(markupEmpty).toContain('placeholder="Pesquisa unificada..."');
  expect(markupEmpty).toContain('Tags');
  expect(markupEmpty).toContain('Pokédex (#)');
});
