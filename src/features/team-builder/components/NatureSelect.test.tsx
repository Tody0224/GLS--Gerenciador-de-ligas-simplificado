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
  expect(select).toContain('value="Timid" selected=""');
  expect(select).toContain('Adamant (+ATQ, -ATQ.ESP)');
});
