import type { ReactNode } from 'react';
import latin from '../assets/flags/la.svg';
import type { Lang } from '../config/languages';

/** Drawn here rather than as emoji, which Windows shows as two letters. */
const DRAWN: Readonly<Record<Exclude<Lang, 'la'>, ReactNode>> = {
  fr: <><rect width="20" height="40" fill="#0055A4" /><rect x="20" width="20" height="40" fill="#fff" /><rect x="40" width="20" height="40" fill="#EF4135" /></>,
  it: <><rect width="20" height="40" fill="#009246" /><rect x="20" width="20" height="40" fill="#fff" /><rect x="40" width="20" height="40" fill="#CE2B37" /></>,
  de: <><rect width="60" height="14" fill="#000" /><rect y="13.3" width="60" height="14" fill="#DD0000" /><rect y="26.6" width="60" height="13.4" fill="#FFCE00" /></>,
  es: <><rect width="60" height="40" fill="#AA151B" /><rect y="10" width="60" height="20" fill="#F1BF00" /></>,
  en: <>
    <rect width="60" height="40" fill="#012169" />
    <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
    <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
    <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="13" />
    <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="7.5" />
  </>,
};

/** The flag that stands for a language. Decorative: the language's name is always next to it. */
export function Flag({ language, width = 30 }: { language: Lang; width?: number }) {
  const height = Math.round(width * 2 / 3);
  if (language === 'la') return <img className="flag" src={latin} width={width} height={height} alt="" />;
  return <svg className="flag" viewBox="0 0 60 40" width={width} height={height} aria-hidden="true">{DRAWN[language]}</svg>;
}
