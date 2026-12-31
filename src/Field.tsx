import { useEffect, useState } from 'react';
import { sowingOptions } from './advice';
import { attrs, CROP_COLOR, cropClass, CROPS, dayName, loadSeries, series, stepRange, type Metric, type Note, type Notes, type Salinity, type Year } from './data';
import { Chart } from './Chart';
import { crop, num, t, type Key } from './i18n';
import { Weather } from './Weather';

const METRICS: Metric[] = ['ndvi', 'ndre', 'ndwi', 'vv', 'lst'];

export function Field({ i, year, setYear, notes, setNote, close }: { i: number; year: Year; setYear: (y: Year) => void; notes: Notes; setNote: (k: string, n: Note) => void; close: () => void }) {
  const d = attrs.y[year], id = attrs.id[i], cls = d.cls[i], cropName = crop(attrs.classes[cls]);
  const [metric, setMetric] = useState<Metric>('ndvi'), [ready, setReady] = useState<Year | null>(null), [err, setErr] = useState(false);
  useEffect(() => { let on = true; setErr(false); loadSeries(year).then(() => on && setReady(year), () => on && setErr(true)); return () => { on = false; }; }, [year]);
  const key = `${id}|${year}`, note = notes[key] ?? {}, area = attrs.area[i];
  const shade = metric === 'ndvi' && d.weak[0][i] ? [d.weak[0][i], d.weak[1][i]] as [number, number] : metric === 'lst' && d.hot[0][i] ? [d.hot[0][i], d.hot[1][i]] as [number, number] : undefined;
  const hist = attrs.years.map(y => { const c = notes[`${id}|${y}`]?.crop; return c ? cropClass(c) : attrs.y[y].cls[i]; });
  const salinity = attrs.years.map(y => notes[`${id}|${y}`]?.salinity).filter(Boolean).pop() as Salinity | undefined ?? '';
  // the season after the last satellite year is over but not in the data yet: the user can enter its crop
  const gap = attrs.years[attrs.years.length - 1] + 1, gapKey = `${id}|${gap}`, gapCrop = notes[gapKey]?.crop ?? '';
  const recent = gapCrop ? [...hist.slice(1), cropClass(gapCrop)] : hist, options = sowingOptions(i, recent, salinity);
  const of = cls < 3 ? t(`of${cls}` as Key) : '', than = cls < 3 ? t(`than${cls}` as Key) : '';

  const warn: { t: string; x: string }[] = [];
  if (d.weak[0][i]) warn.push({ t: t('weak'), x: t('weakX', than, stepRange(d.weak[0][i], d.weak[1][i], year)) });
  if (d.hot[0][i]) warn.push({ t: t('hot'), x: t('hotX', than, stepRange(d.hot[0][i], d.hot[1][i], year)) });
  if (d.late[i]) warn.push({ t: t('late'), x: t('lateX', dayName(d.flood[i]!, year)) });
  if (attrs.always[i]) warn.push({ t: t('always'), x: t('alwaysX') });
  const cropOptions = CROPS.map(c => <option key={c} value={c}>{crop(c)}</option>);

  return <article>
    <header className="fieldhead">
      <button className="back" onClick={close}>← {t('back')}</button>
      <h1>{t('field', id)}</h1>
      <p><span className="chip" style={{ background: CROP_COLOR[cls] }} />{cropName}, {num(area, 1)} {t('ha')}{d.dbl[i] ? ', ' + t('twoCrops') : ''}</p>
      <p className="hint">{t('exF')}</p>
      {d.prob[i] < 60 && <p className="hint">{t('uncertain', d.prob[i])}</p>}
    </header>

    <section><h2>{t('history')}</h2>
      <div className="years">{attrs.years.map((y, j) => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}><b>{y}</b><span className="bar" style={{ background: CROP_COLOR[hist[j]] }} />{crop(notes[`${id}|${y}`]?.crop || attrs.classes[hist[j]])}</button>)}</div>
    </section>

    <section><h2>{t('warnIn', year)}</h2>
      {warn.length ? <ul className="warns">{warn.map(w => <li key={w.t}><b>{t('checkField', w.t)}</b><span>{w.x}</span></li>)}</ul>
        : <p className="quiet">{t(cls === 3 ? 'fallowNo' : 'nothing')}</p>}
    </section>

    <section><h2>{t('curve', year)}</h2>
      <div className="tabs" role="group" aria-label={t('whatShow')}>{METRICS.map(k => <button key={k} aria-pressed={k === metric} onClick={() => setMetric(k)}>{t(k)}</button>)}</div>
      {err ? <p className="quiet">{t('missing', year)}</p>
        : ready !== year ? <p className="quiet">{t('loading')}</p>
          : <Chart mine={series(i, year, metric)} peer={d.peer[metric][cls]} year={year} color={CROP_COLOR[cls]} peerName={cropName.toLowerCase()} digits={metric === 'vv' ? 1 : metric === 'lst' ? 0 : 2} unit={metric === 'vv' ? ' ' + t('dB') : metric === 'lst' ? '°C' : ''} shade={shade} />}
      <p className="hint">{t(`${metric}X` as Key)}</p>
    </section>

    {cls !== 3 && <section><h2>{t('scoreH', year)}</h2>
      <div className="score"><span style={{ width: `${d.pct[i]}%`, background: CROP_COLOR[cls] }} /></div>
      <p>{t('score', Math.min(99, d.pct[i]!), of, num(d.ndvi[i]!, 2))}</p>
      {cls === 0 ? <p><b>{t('rice1', num(d.yld[i]!, 1))}</b> {t('rice2', num(attrs.riceYield[year], 1))}</p> : <p className="hint">{t('noYield')}</p>}
    </section>}

    <section><h2>{t('waterH', year)}</h2>
      <dl>
        <div><dt>{t('used')}</dt><dd>{num(d.etc[i] * 10)} {t('m3ha')}</dd></div>
        {cls !== 3 && <div><dt>{t('needed')}</dt><dd>{num(d.mid[i] * 10)} {t('m3ha')}</dd></div>}
        {cls !== 3 && <div><dt>{t('whole')}</dt><dd>{num(d.mid[i] * 10 * area)} {t('m3')}</dd></div>}
      </dl>
      {cls === 0 && <p className="hint">{t('riceW', num(d.low[i] * 10), num(d.high[i] * 10))}</p>}
      <p className="hint">{t('modelled')} {attrs.canal[i] != null && t('canal', num(attrs.canal[i]!))}</p>
    </section>

    <section><h2>{t('optH', gap + 1)}</h2>
      <div className="form"><label className="wide">{t('gapQ', gap)}<select id="gapcrop" value={gapCrop} onChange={e => setNote(gapKey, { ...notes[gapKey], crop: e.target.value })}><option value="">{t('gapNo', gap)}</option>{cropOptions}</select></label></div>
      <p className="hint">{t('optNote')}</p>
      <ol className="options">{options.map((o, r) => <li key={o.crop}><details open={r === 0}><summary><b>{crop(o.crop)}</b><span>{num(o.need)} {t('m3ha')}</span><i style={{ width: `${Math.max(4, Math.min(100, o.score))}%` }} /></summary>
        <ul>{o.plus.map(x => <li key={x} className="plus">{x}</li>)}{o.minus.map(x => <li key={x} className="minus">{x}</li>)}</ul></details></li>)}</ol>
      <p className="hint">{t('optFoot')}</p>
    </section>

    <Weather lat={attrs.lat[i]} lon={attrs.lon[i]} rice={recent[2] === 0} />

    <section><h2>{t('checkH', year)}</h2>
      <div className="form" key={key}>
        <label>{t('realCrop')}<select id="crop" value={note.crop ?? ''} onChange={e => setNote(key, { ...note, crop: e.target.value })}><option value="">{t('notChecked')}</option>{cropOptions}</select></label>
        <label>{t('harvest')}<input id="yield" type="number" min="0" max="100" step="0.1" value={note.yield ?? ''} onChange={e => setNote(key, { ...note, yield: e.target.value })} /></label>
        <label className="wide">{t('salinity')}<select id="salt" value={note.salinity ?? ''} onChange={e => setNote(key, { ...note, salinity: e.target.value as Salinity })}><option value="">{t('unknown')}</option><option value="low">{t('sLow')}</option><option value="medium">{t('sMed')}</option><option value="high">{t('sHigh')}</option></select></label>
        <label className="wide">{t('note')}<textarea id="note" rows={2} value={note.note ?? ''} onChange={e => setNote(key, { ...note, note: e.target.value })} /></label>
      </div>
      <p className="hint">{t('savedNote')}</p>
    </section>
  </article>;
}
