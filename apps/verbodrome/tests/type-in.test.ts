import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TypeIn } from '../src/ui/TypeIn';

const base = { language: 'fr', answer: null, onSubmit: () => {} } as const;

describe('the field for typing', () => {
  it('lets a learner check the answer', () => {
    const html = renderToStaticMarkup(createElement(TypeIn, base));
    expect(html).toContain('>Controleer</button>');
    expect(html).toContain('Enter om te controleren');
    expect(html).not.toContain('maxLength');
    expect(html).not.toContain('maxlength');
  });
});
