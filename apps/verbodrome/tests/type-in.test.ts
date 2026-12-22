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

  it('can say something else, and stop at a length', () => {
    const html = renderToStaticMarkup(createElement(TypeIn, { ...base, submitLabel: 'Stuur', hint: 'Enter om te sturen', maxLength: 60 }));
    expect(html).toContain('>Stuur</button>');
    expect(html).toContain('Enter om te sturen');
    expect(html).not.toContain('Enter om te controleren');
    expect(html).toMatch(/<input[^>]*maxlength="60"/i);
  });
});
