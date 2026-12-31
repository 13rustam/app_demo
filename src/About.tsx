// What this demo is: a short card on the start page and the "About" tab
import { t, type Key } from './i18n';

export function Intro({ open, warn, report }: { open: () => void; warn: () => void; report: () => void }) {
  return <section className="intro"><h2>{t('inH')}</h2><p>{t('inX')}</p>
    <div className="try"><button onClick={open}>{t('inField')}</button><button onClick={warn}>{t('inWarn')}</button><button onClick={report}>{t('inRep')}</button></div></section>;
}
const LIST = (keys: Key[]) => <ul className="plain">{keys.map(k => <li key={k}>{t(k)}</li>)}</ul>;
export function About() {
  return <div className="report"><div className="page">
    <h1>{t('abH')}</h1><p>{t('ab1')}</p><p className="callout">{t('ab2')}</p>
    <section><h2>{t('abDo')}</h2>{LIST(['abDo1', 'abDo2', 'abDo3', 'abDo4', 'abDo5'])}</section>
    <section><h2>{t('abHow')}</h2>{LIST(['abHow1', 'abHow2', 'abHow3', 'abHow4'])}</section>
    <section><h2>{t('abWho')}</h2><p>{t('abWho1')}</p></section>
    <section><h2>{t('abSrc')}</h2><p>{t('abSrc1')} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0).</p></section>
  </div></div>;
}
