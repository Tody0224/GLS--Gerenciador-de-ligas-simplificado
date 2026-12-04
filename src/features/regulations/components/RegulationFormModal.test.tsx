import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RegulationFormModal } from './RegulationFormModal';

it('does not offer Legends Z-A when creating a regulation', () => {
  const markup = renderToStaticMarkup(
    <RegulationFormModal isOpen onClose={() => {}} onSubmit={() => {}} />
  );
  expect(markup).not.toContain('value="legends-za"');
  expect(markup).toContain('value="national-dex-latest"');
});
