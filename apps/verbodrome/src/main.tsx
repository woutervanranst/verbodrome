import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyPreferences, connect, createHost } from '../schoolwijs/host';
import { App } from './App';
import { browserStorage } from './storage/local';
import { createStore } from './storage/store';
import { loadLanguage } from './trainer/engine';
import { watchKeyboard } from './ui/keyboard';
import { applyTheme } from './ui/theme';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
watchKeyboard(window);

async function start(): Promise<void> {
  // Inside Schoolwijs the saved settings are there once the app is connected.
  const session = await connect();
  if (session) {
    applyTheme('light');
    applyPreferences(session.context.preferences);
  }
  const host = session && createHost(session, browserStorage(), window.location.search);
  // The trainer conjugates as soon as it renders, so the learner's language is fetched first.
  await loadLanguage(host?.language ?? createStore().loadSettings().language);
  root.render(<StrictMode><App host={host} /></StrictMode>);
  session?.ready();
}

start().catch(() => root.render(<p className="boot">Laden is mislukt. Controleer je verbinding en herlaad de pagina.</p>));
