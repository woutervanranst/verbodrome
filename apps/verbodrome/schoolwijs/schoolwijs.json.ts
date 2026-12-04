import { LANGS } from '../src/config/languages';
import { loadLanguage } from '../src/trainer/engine';
import { buildManifest } from './manifest';

// The build imports this module and nothing after it, so the languages are loaded here.
await Promise.all(LANGS.map(loadLanguage));

export default JSON.stringify(buildManifest(), null, 2);
