import { loadLanguage } from '../src/trainer/engine';
import { buildManifest } from './manifest';
import { SCHOOLWIJS_LANGS } from './variants';

// The build imports this module and nothing after it, so the Schoolwijs languages are loaded here.
await Promise.all(SCHOOLWIJS_LANGS.map(loadLanguage));

export default JSON.stringify(buildManifest(), null, 2);
