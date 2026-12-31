import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import { attrs, CROP_COLOR, hasData, hasWarn, layers, notesCsv, readNotes, saveNotes, WARN, WARN_KEYS, type Note, type Notes, type Year } from './data';
import { Field } from './Field';
import { crop, getLang, isoDate, LANGS, num, setLang, t, type Key } from './i18n';
import { GROWTH, MapView, WATER, type Layer } from './MapView';
import { About, Intro } from './About';
import { Report, SpotCard } from './Report';
import { Weather } from './Weather';

const LAYERS: [Layer, Key][] = [['crop', 'lCrop'], ['growth', 'lGrowth'], ['water', 'lWater'], ['warn', 'lWarn']];

function App() {
  const [lang, setL] = useState(getLang), [tab, setTab] = useState<'map' | 'report' | 'about'>('map');
  const [year, setYear] = useState<Year>(attrs.years[attrs.years.length - 1]), [layer, setLayer] = useState<Layer>('crop'), [only, setOnly] = useState<number | null>(null);
  const [sat, setSat] = useState(false), [leaks, setLeaks] = useState(false), [sel, setSel] = useState<number | null>(null), [spot, setSpot] = useState<number | null>(null), [fly, setFly] = useState(0);
  const [notes, setNotes] = useState<Notes>(readNotes), [q, setQ] = useState(''), [miss, setMiss] = useState(''), [full, setFull] = useState(false);

  const sum = useMemo(() => {
    const d = attrs.y[year], ha = [0, 0, 0, 0];
    d.cls.forEach((c, i) => { ha[c] += attrs.area[i]; });
    const warn = WARN_KEYS.map(k => attrs.id.map((_, i) => i).filter(i => hasWarn(i, year, k)).sort((a, b) => attrs.area[b] - attrs.area[a]));
    return { ha, warn, total: ha.reduce((a, b) => a + b, 0) };
  }, [year]);

  const setNote = (k: string, n: Note) => {
    const clean = Object.fromEntries(Object.entries(n).filter(([, v]) => v)) as Note, all = { ...notes };
    if (Object.keys(clean).length) all[k] = clean; else delete all[k];
    setNotes(all); if (!saveNotes(all)) setFull(true);
  };
  const pick = (i: number | null) => { setSel(i); setSpot(null); };
  const go = (i: number) => { pick(i); setFly(f => f + 1); };
  const showSpot = (i: number | null) => { setTab('map'); setLeaks(true); setSel(null); setSpot(i); setFly(f => f + 1); };
  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const s = q.trim().toLowerCase().replace(/^id_/, '').replace(/^0+(?=.)/, ''), i = attrs.id.indexOf(s);
    if (i >= 0) { setMiss(''); go(i); } else setMiss(t('miss', q.trim(), attrs.id[0]));
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([notesCsv(notes)], { type: 'text/csv' })); a.download = 'field_checks.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const pickLayer = (l: Layer) => { setLayer(l); setOnly(null); };
  const nNotes = Object.keys(notes).length, r = (a: number, b: number) => `${num(a)} – ${num(b)}`;

  const legend = layer === 'crop' ? attrs.classes.map((c, j) => ({ c: CROP_COLOR[j], t: crop(c), v: `${num(sum.ha[j])} ${t('ha')}`, j }))
    : layer === 'warn' ? WARN_KEYS.map((k, j) => ({ c: WARN[k].color, t: t(k), v: num(sum.warn[j].length), j }))
      : layer === 'growth' ? (['g0', 'g1', 'g2', 'g3', 'g4'] as Key[]).map((k, j) => ({ c: GROWTH.colors[j], t: t(k), v: '', j: -1 }))
        : [t('notIrr'), t('below', num(5000)), r(5000, 7000), r(7000, 9000), r(9000, 20000), r(20000, 30000), t('above', num(30000))].map((x, j) => ({ c: WATER.colors[j], t: x, v: '', j: -1 }));

  return <div className="shell">
    <header className="top noprint">
      <strong>{t('title')}</strong>
      <nav>{(['map', 'report', 'about'] as const).map(k => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{t(k === 'map' ? 'tabMap' : k === 'report' ? 'tabReport' : 'tabAbout')}</button>)}</nav>
      <div className="langs" role="group" aria-label={t('language')}>{LANGS.map(([l, n]) => <button key={l} lang={l} aria-pressed={l === lang} onClick={() => { setLang(l); setL(l); setMiss(''); }}>{n}</button>)}</div>
    </header>
    <p className="demobar"><b>{t('demo')}</b> {t('demoX')}</p>
    {tab === 'report' && <Report year={year} setYear={setYear} showSpot={showSpot} />}
    {tab === 'about' && <About />}
    <div className="app" hidden={tab !== 'map'}>
      <aside className="panel" key={`${spot}|${sel}`}>
        {spot != null ? <SpotCard i={spot} close={() => { setSpot(null); setTab('report'); }} />
          : sel != null ? <Field key={sel} i={sel} year={year} setYear={setYear} notes={notes} setNote={setNote} close={() => setSel(null)} /> : <article>
            <header className="fieldhead"><h1>{t('cropsIn', year)}</h1>
              <p>{t('head1', num(attrs.id.length), num(sum.total), isoDate(attrs.y[year].last, true))}</p>
              <p className="quiet">{t('head2')}</p></header>
            <Intro open={() => go(layers.example)} warn={() => { pickLayer('warn'); pick(null); setFly(f => f + 1); }} report={() => setTab('report')} />
            <section>
              <div className="stack">{sum.ha.map((h, j) => <span key={j} style={{ width: `${h / sum.total * 100}%`, background: CROP_COLOR[j] }} />)}</div>
              <dl>{attrs.classes.map((c, j) => <div key={c}><dt><span className="chip" style={{ background: CROP_COLOR[j] }} />{crop(c)}</dt><dd>{num(sum.ha[j])} {t('ha')}</dd></div>)}</dl>
              <p className="hint">{t('mapped')}</p></section>
            <section><h2>{t('toCheck', year)}</h2>
              {WARN_KEYS.map((k, j) => <details key={k} className="warnlist" onToggle={e => { if (e.currentTarget.open) { setLayer('warn'); setOnly(j); } }} name="warn">
                <summary><span className="chip" style={{ background: WARN[k].color }} />{t(k)}<b>{num(sum.warn[j].length)}</b></summary>
                {sum.warn[j].length > 40 && <p className="hint">{t('largest')}</p>}
                <div className="ids">{sum.warn[j].slice(0, 40).map(i => <button key={i} onClick={() => go(i)}>{attrs.id[i]}<small>{num(attrs.area[i], 1)} {t('ha')}</small></button>)}</div>
              </details>)}
              <p className="hint">{t('warnNote')}</p></section>
            {tab === 'map' && <Weather lat={layers.weather[0]} lon={layers.weather[1]} rice={false} />}
            <section><h2>{t('yourChecks')}</h2>
              {nNotes ? <><p>{t('records', nNotes)}</p><button className="main" onClick={download}>{t('download')}</button></> : <p className="quiet">{t('noChecks')}</p>}
            </section>
          </article>}
        {full && <p className="hint pad">{t('noSave')}</p>}
      </aside>
      <main>
        <MapView year={year} layer={layer} only={only} sat={sat} sel={sel} pick={pick} fly={fly} leaks={leaks} spot={spot} pickSpot={i => { setSel(null); setSpot(i); }} on={tab === 'map'} />
        <div className="bar-top">
          <div className="tabs" role="group" aria-label={t('year')}>{attrs.years.map(y => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}</div>
          <div className="tabs" role="group" aria-label={t('mapShows')}>{LAYERS.map(([l, k]) => <button key={l} aria-pressed={l === layer} onClick={() => pickLayer(l)}>{t(k)}</button>)}</div>
          <button className="toggle" aria-pressed={leaks} onClick={() => { setLeaks(!leaks); setSpot(null); }}>{t('leaks')}</button>
          <button className="toggle" aria-pressed={sat} onClick={() => setSat(!sat)}>{t('satellite')}</button>
          <form onSubmit={find}><input id="find" value={q} onChange={e => { setQ(e.target.value); setMiss(''); }} placeholder={t('fieldNo')} aria-label={t('findLabel')} /><button>{t('find')}</button></form>
          {miss && <p className="miss" role="status">{miss}</p>}
        </div>
        <div className="legend"><b>{t(layer === 'crop' ? 'legCrop' : layer === 'warn' ? 'legWarn' : layer === 'growth' ? 'legGrowth' : 'legWater', year)}</b>
          {legend.map(l => l.j < 0 ? <span key={l.t}><i style={{ background: l.c }} />{l.t}</span>
            : <button key={l.t} aria-pressed={only === l.j} onClick={() => setOnly(only === l.j ? null : l.j)}><i style={{ background: l.c }} />{l.t}<em>{l.v}</em></button>)}
          {(layer === 'crop' || layer === 'warn') && <small>{t('legClick')}</small>}
        </div>
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(hasData ? <App /> : <p style={{ padding: 24 }}>{t('noData')}</p>);
