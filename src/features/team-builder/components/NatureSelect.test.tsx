import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { NatureSelect } from './NatureSelect';

it('reúne digitação e abertura da lista em um único campo, sem sugestões nativas', () => {
  const markup = renderToStaticMarkup(
    <NatureSelect value="Timid" onChange={() => {}} className="input" />
  );
  expect(markup).toContain('role="combobox"');
  expect(markup).toContain('value="Timid"');
  expect(markup).toContain('aria-label="Abrir lista de naturezas"');
  expect(markup).not.toContain('<datalist');
  expect(markup).not.toContain('<select');
  expect(markup).not.toMatch(/\slist=/);
});
