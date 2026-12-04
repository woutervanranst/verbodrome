import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Assign } from '../schoolwijs/Assign';
import { openingLanguage } from '../schoolwijs/assignment';
import { connect, createHost } from '../schoolwijs/host';
import { App } from './App';
import { browserStorage } from './storage/local';
import { createStore, DEFAULT_SETTINGS } from './storage/store';
import { loadLanguage } from './trainer/engine';
import { applyTheme } from './ui/theme';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

async function start(): Promise<void> {
  // Inside Schoolwijs the saved settings are there once the app is connected.
  const session = await connect();
  if (session) applyTheme('light');
  if (session?.context.mode === 'assign') {
    const language = openingLanguage(session.context) ?? DEFAULT_SETTINGS.language;
    await loadLanguage(language);
    root.render(<StrictMode><Assign session={session} language={language} /></StrictMode>);
    session.ready();
    return;
  }
  const host = session && createHost(session, browserStorage());
  // The trainer conjugates as soon as it renders, so the learner's language is fetched first.
  await loadLanguage(host?.language ?? createStore().loadSettings().language);
  root.render(<StrictMode><App host={host} /></StrictMode>);
  session?.ready();
}

start().catch(() => root.render(<p className="boot">Laden is mislukt. Controleer je verbinding en herlaad de pagina.</p>));
