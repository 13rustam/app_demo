import { useEffect, useState } from 'react';
import { isoDate, num, t, weekday, type Key } from './i18n';
import { alerts, forecast, type Day } from './forecast';

export function Weather({ lat, lon, rice }: { lat: number; lon: number; rice: boolean }) {
  const [days, setDays] = useState<Day[] | null>(null), [err, setErr] = useState<Key | ''>(''), [n, retry] = useState(0);
  const la = lat.toFixed(1), lo = lon.toFixed(1);
  useEffect(() => {
    let on = true; setDays(null); setErr('');
    forecast(+la, +lo).then(d => on && setDays(d), e => on && setErr(e instanceof TypeError ? 'wxOff' : e.message));
    return () => { on = false; };
  }, [la, lo, n]);
  const a = days ? alerts(days, rice) : [];
  const lo16 = days ? Math.min(...days.map(d => d.tmin)) : 0, hi16 = days ? Math.max(...days.map(d => d.tmax)) : 1;
  return <section><h2>{t('wxH')}</h2>
    {err ? <p className="quiet">{t(err)} <button className="link" onClick={() => retry(n + 1)}>{t('retry')}</button></p> : !days ? <p className="quiet">{t('wxLoad')}</p> : <>
      {a.length ? <ul className="warns">{a.map(x => <li key={x.title}><b>{x.title}</b><span>{x.text}</span></li>)}</ul> : <p className="quiet">{t('wxNone')}</p>}
      <div className="wx" role="table" aria-label={t('wxH')}><div className="wxrow head" role="row"><span>{t('day')}</span><span>{t('lowHigh')}</span><span>{t('rain')}</span><span>{t('gusts')}</span></div>
        {days.map((d, i) => <div role="row" key={d.date} className={'wxrow' + (i > 6 ? ' far' : '')}>
          <span>{weekday(d.date)} {isoDate(d.date)}</span>
          <span className="temp"><em>{Math.round(d.tmin)}</em><i><u style={{ left: `${(d.tmin - lo16) / (hi16 - lo16 || 1) * 100}%`, right: `${(hi16 - d.tmax) / (hi16 - lo16 || 1) * 100}%` }} /></i><em>{Math.round(d.tmax)}</em></span>
          <span>{d.rain > 0 ? num(d.rain, 1) : '0'}</span><span>{Math.round(d.gust ?? 0)}</span></div>)}</div>
      <p className="hint">{t('wxFoot')} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p></>}
  </section>;
}
