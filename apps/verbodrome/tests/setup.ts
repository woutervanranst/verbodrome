import { LANGS } from '../src/config/languages';
import { loadLanguage } from '../src/trainer/engine';

// The app fetches a language's pack when the language is first practised; the tests want them all.
await Promise.all(LANGS.map(loadLanguage));
