import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { NATURES } from '../../../domain/constants/natures';
import { NatureSelect } from './NatureSelect';

it('oferece busca por texto e uma lista completa ordenada de naturezas', () => {
  const markup = renderToStaticMarkup(
    <NatureSelect value="Timid" onChange={() => {}} className="input" />
  );
  expect(markup).toContain('aria-label="Natureza"');
  expect(markup).toContain('list=');
  const select = markup.match(/<select\b[^>]*aria-label="Lista de naturezas"[^>]*>(.*?)<\/select>/)?.[1];
  expect(select).toBeDefined();
  const values = [...select!.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
  expect(values).toEqual(NATURES.map((nature) => nature.name));
  expect(select).toMatch(/value="Timid"[^>]*selected=""/);
  expect(select).toContain('Adamant (+ATQ, -ATQ.ESP)');
});

it('mantém a lista e suas opções visíveis no tema escuro', () => {
  const markup = renderToStaticMarkup(
    <NatureSelect value="Hardy" onChange={() => {}} className="input" />
  );
  expect(markup).toMatch(/<input\b[^>]*\[color-scheme:dark\]/);
  const select = markup.match(/<select\b[^>]*aria-label="Lista de naturezas"[^>]*>.*?<\/select>/)?.[0];
  expect(select).toContain('bg-slate-900');
  expect(select).toContain('text-white');
  expect(select).not.toContain('opacity-0');
  expect(select).toContain('class="bg-slate-900 text-white"');
});
