import { createEngine } from 'conjugation-engine/core';
import { frenchPack } from 'conjugation-engine/languages/fr';
import { dutchPack } from 'conjugation-engine/languages/nl';

/** Engine loaded with only the two packs Verbodrome uses (French and Dutch). */
export const engine = createEngine({ fr: frenchPack, nl: dutchPack });

export const conjugate: typeof engine.conjugate = options => engine.conjugate(options);
export const getCatalogue: typeof engine.getCatalogue = language => engine.getCatalogue(language);
export const renderParts: typeof engine.renderParts = (language, parts, context) => engine.renderParts(language, parts, context);
