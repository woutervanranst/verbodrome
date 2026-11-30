import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createStore } from './storage/store';
import { loadLanguage } from './trainer/engine';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

// The trainer conjugates as soon as it renders, so the learner's language is fetched first.
loadLanguage(createStore().loadSettings().language)
  .then(() => root.render(<StrictMode><App /></StrictMode>))
  .catch(() => root.render(<p className="boot">Laden is mislukt. Controleer je verbinding en herlaad de pagina.</p>));
