import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AllowedPokemonResultCard } from './AllowedPokemonResultCard';

it('renders AllowedPokemonResultCard with clickable sprite button to open details and add button', () => {
  const queryClient = new QueryClient();
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <AllowedPokemonResultCard
        pokemon={{ id: 25, name: 'pikachu', spriteUrl: 'https://example.com/25.png' }}
        isAlreadyInTeam={false}
        targetSlotLabel="Aba #1"
        onAddToTeam={() => {}}
        onOpenDetail={() => {}}
      />
    </QueryClientProvider>
  );

  expect(markup).toContain('title="Ver detalhes de pikachu"');
  expect(markup).toContain('aria-label="Ver detalhes de pikachu"');
  expect(markup).toContain('src="https://example.com/25.png"');
  expect(markup).toContain('Adicionar (Aba #1)');
});
