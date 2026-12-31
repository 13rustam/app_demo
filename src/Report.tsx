// The "District report" tab: water, agriculture, risks, recommendations, leakage hotspots
import { useMemo, useState } from 'react';
import { attrs, CROP_COLOR, district, type Spot, type Year } from './data';
import { crop, month, num, t, type Key } from './i18n';

type Level = 'high' | 'medium' | 'low';
const level = (v: number, high: number, medium: number): Level => v >= high ? 'high' : v >= medium ? 'medium' : 'low';
const FAR = 800;                                  // metres from a mapped canal

/** Sums over the field map for one year. */
function facts(year: Year) {
  const d = attrs.y[year], A = attrs.area, n = A.length, prev = attrs.y[year - 1], all = attrs.years.map(y => attrs.y[y].cls);
  const f = { crop: 0, rice: 0, weakN: 0, weak: 0, hotN: 0, hot: 0, both: 0, late: 0, alwaysN: 0, always: 0, rice3: 0, alf3: 0, afterAlf: 0, dbl: 0, far: 0 };
  for (let i = 0; i < n; i++) {
    const c = d.cls[i], a = A[i];
    if (attrs.always[i]) { f.alwaysN++; f.always += a; }
    if (all.every(x => x[i] === 0)) f.rice3 += a;
    if (all.every(x => x[i] === 1)) f.alf3 += a;
    if (d.dbl[i]) f.dbl += a;
    if (c === 3) continue;
    f.crop += a;
    if (d.weak[0][i]) { f.weakN++; f.weak += a; }
    if (d.hot[0][i]) { f.hotN++; f.hot += a; }
    if (d.weak[0][i] && d.hot[0][i]) f.both++;
    if (c === 0) { f.rice += a; if (d.late[i]) f.late += a; if ((attrs.canal[i] ?? 0) > FAR) f.far += a; if (prev?.cls[i] === 1) f.afterAlf += a; }
  }
  return f;
}

export function spotNotes(s: Spot): string[] {
  const n: string[] = [t('nAll', s.all3)];
  if (s.marked) n.push(t('nMarked'));
  if (s.riceHa >= 5) n.push(t('nRice'));
  if (s.fieldHa < 5) n.push(t('nNone'));
  if (s.river < 1000) n.push(t('nRiver'));
  return n;
}

export function Report({ year, setYear, showSpot }: { year: Year; setYear: (y: Year) => void; showSpot: (i: number | null) => void }) {
  const w = district.water[year], f = useMemo(() => facts(year), [year]), hot = district.hot, [all, setAll] = useState(false);
  const cover = 100 * w.delivered / w.need[1], max = Math.max(w.intake, w.need[2]) * 1.02, W = (v: number) => `${100 * v / max}%`;
  const estTotal = w.area.reduce((a, b) => a + b, 0), used = w.used.reduce((a, b) => a + b, 0);
  const mi = (m: number) => { const j = w.months.indexOf(m), v = w.mDelivered[j]; return v == null ? null : { need: w.mNeed[j], got: v, pct: 100 * v / w.mNeed[j] }; };
  const jul = mi(7), aug = mi(8), mMax = Math.max(...w.mNeed, ...w.mDelivered.map(v => v ?? 0));
  const p = (v: number) => num(v), pc = (a: number, b: number) => num(100 * a / b, 1);

  const risks: { k: number; l: Level; x: string }[] = [
    { k: 1, l: level(100 - cover, 25, 10), x: t('k1x', p(cover), p(100 * w.delivered / w.need[0])) },
    ...(aug ? [{ k: 2, l: level(100 - aug.pct, 50, 20), x: t('k2x', p(aug.got), p(aug.need)) }] : []),
    { k: 3, l: level(w.rate, 20, 10), x: t('k3x', p(w.loss), num(w.rate, 1)) },
    { k: 4, l: level(100 * w.needCrop[0] / w.need[1], 50, 30), x: t('k4x', p(100 * w.needCrop[0] / w.need[1]), p(100 * w.area[0] / estTotal)) },
    { k: 5, l: level(100 * f.weak / f.crop, 8, 4), x: t('k5x', p(f.weakN), pc(f.weak, f.crop)) },
    { k: 6, l: level(100 * f.hot / f.crop, 8, 4), x: t('k6x', p(f.hotN), pc(f.hot, f.crop)) },
    { k: 7, l: level(100 * f.late / f.rice, 10, 5), x: t('k7x', pc(f.late, f.rice)) },
    { k: 8, l: level(100 * f.always / f.crop, 5, 1), x: t('k8x', p(f.alwaysN), p(f.always)) },
  ];
  const order = { high: 0, medium: 1, low: 2 };
  risks.sort((a, b) => order[a.l] - order[b.l]);
  const save = (attrs.need['Rice'] - attrs.need['Alfalfa']) / 1000;             // million m³ per 1,000 ha
  const recs: { k: number; who: Key; x: string }[] = [
    { k: 1, who: 'forWater', x: t('c1x') },
    ...(jul && aug ? [{ k: 2, who: 'forWater' as Key, x: t('c2x', year, p(jul.pct), p(aug.pct)) }] : []),
    { k: 3, who: 'forDept', x: t('c3x', p(f.far), p(save)) },
    { k: 4, who: 'forFarm', x: t('c4x', p(f.both), year) },
    { k: 5, who: 'forDept', x: t('c5x', p(f.alwaysN)) },
    { k: 6, who: 'forFarm', x: t('c6x', p(f.late), year) },
    { k: 7, who: 'forFarm', x: t('c7x', p(f.alf3)) },
    { k: 8, who: 'forWater', x: t('c8x') },
  ];
  const harvest = Object.entries(district.harvest[year]), bad = ([a, y, tn]: [number, number, number | null]) => tn != null && Math.abs(tn / a / y - 1) > 0.08;
  const sites = all ? hot.sites : hot.sites.slice(0, 10), c0 = hot.curve[0], c1 = hot.curve[hot.curve.length - 1];

  return <div className="report"><div className="page">
    <div className="rephead">
      <div className="tabs noprint" role="group" aria-label={t('year')}>{attrs.years.map(y => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}</div>
      <button className="main noprint" onClick={() => window.print()}>{t('print')}</button>
    </div>
    <h1>{t('repHead', year, p(w.delivered), p(cover))}</h1>
    <p className="quiet">{t('repSub', year)}</p>

    <section><h2>{t('rWater')}</h2>
      <div className="flow">
        <div><span>{t('bIntake')}</span><i><u style={{ width: W(w.delivered), background: '#1f78b4' }} /><u className="lossbar" style={{ width: W(w.loss) }} /></i><b>{p(w.intake)}</b></div>
        <div className="sub"><span>{t('bLoss')}</span><i><u style={{ width: W(w.delivered) }} /><u className="lossbar" style={{ width: W(w.loss) }} /></i><b>{p(w.loss)}</b></div>
        <div><span>{t('bDeliv')}</span><i><u style={{ width: W(w.delivered), background: '#1f78b4' }} /></i><b>{p(w.delivered)}</b></div>
        <div><span>{t('bNeed')}<small>{t('range', p(w.need[0]), p(w.need[2]))}</small></span><i>{w.needCrop.map((v, j) => <u key={j} style={{ width: W(v), background: CROP_COLOR[j] }} />)}<em style={{ left: W(w.need[0]), width: W(w.need[2] - w.need[0]) }} /></i><b>{p(w.need[1])}</b></div>
        <div><span>{t('bUsed')}</span><i>{w.used.map((v, j) => <u key={j} style={{ width: W(v), background: CROP_COLOR[j] }} />)}</i><b>{p(used)}</b></div>
        <p className="key">{attrs.classes.slice(0, 3).map((c, j) => <span key={c}><span className="chip" style={{ background: CROP_COLOR[j] }} />{crop(c)}</span>)}<span className="unit">{t('mm3')}</span></p>
      </div>
      <div className="two">
        <div><h3>{t('byCrop')}</h3><table><tbody>{w.needCrop.map((v, j) => <tr key={j}><td><span className="chip" style={{ background: CROP_COLOR[j] }} />{crop(attrs.classes[j])}</td><td>{p(v)} {t('mm3')}</td><td>{p(100 * v / w.need[1])}%</td></tr>)}</tbody></table></div>
        <div><h3>{t('byMonth')}</h3>
          <div className="months">{w.months.map((m, j) => <div key={m}><span className="cols"><i style={{ height: `${100 * w.mNeed[j] / mMax}%` }}><b>{p(w.mNeed[j])}</b></i>{w.mDelivered[j] != null && <i className="got" style={{ height: `${100 * w.mDelivered[j]! / mMax}%` }}><b>{p(w.mDelivered[j]!)}</b></i>}</span>{month(m)}</div>)}</div>
          <p className="key"><span><span className="chip" style={{ background: '#c9a86a' }} />{t('need')}</span>{jul ? <span><span className="chip" style={{ background: '#1f78b4' }} />{t('deliv')}</span> : <span>{t('noMonth')}</span>}</p></div>
      </div>
      <p className="hint">{t('waterNote', num(w.rate, 1))}</p>
    </section>

    <section><h2>{t('rAct')}</h2>
      <div className="two">
        <div><h3>{t('aArea')}</h3><table><thead><tr><th>{t('crop')}</th><th>{t('est')}</th><th>{t('off')}</th></tr></thead><tbody>{w.area.map((v, j) => <tr key={j}><td><span className="chip" style={{ background: CROP_COLOR[j] }} />{crop(attrs.classes[j])}</td><td>{p(v)}</td><td>{p(w.official[j])}</td></tr>)}</tbody></table>
          <h3>{t('facts')}</h3><table><tbody>
            <tr><td>{t('fRice3')}</td><td>{p(f.rice3)} {t('ha')}</td></tr><tr><td>{t('fAlf3')}</td><td>{p(f.alf3)} {t('ha')}</td></tr>
            {attrs.y[year - 1] && <tr><td>{t('fPrev', year)}</td><td>{p(f.afterAlf)} {t('ha')}</td></tr>}
            <tr><td>{t('fDbl', year)}</td><td>{p(f.dbl)} {t('ha')}</td></tr><tr><td>{t('fFar')}</td><td>{p(f.far)} {t('ha')}</td></tr></tbody></table><p className="hint">{t('fMap')}</p></div>
        <div><h3>{t('aHarv')}</h3><table><thead><tr><th>{t('crop')}</th><th>{t('area')}</th><th>{t('yld')}</th><th>{t('tonnes')}</th></tr></thead><tbody>{harvest.map(([c, h]) => <tr key={c}><td>{crop(c)}</td><td>{p(h[0])}</td><td>{num(h[1], 1)}{bad(h) ? ' *' : ''}</td><td>{h[2] == null ? '' : p(h[2])}</td></tr>)}</tbody></table>
          {harvest.some(([, h]) => bad(h)) && <p className="hint">{t('mismatch')}</p>}</div>
      </div>
    </section>

    <section><h2>{t('rRisk')}</h2>
      <ul className="risks">{risks.map(r => <li key={r.k} className={r.l}><b>{t(r.l)}</b><div><strong>{t(`k${r.k}` as Key)}</strong><span>{r.x}</span></div></li>)}</ul>
      <p className="hint">{t('riskNote')}</p>
    </section>

    <section><h2>{t('rRec')}</h2><p className="quiet">{t('recSub', year)}</p>
      <ol className="recs">{recs.map(r => <li key={r.k}><strong>{t(`c${r.k}` as Key)}</strong><em>{t(r.who)}</em><p>{r.x}</p></li>)}</ol>
    </section>

    <section id="hot"><h2>{t('rHot')}</h2>
      <p>{t('hotIntro', hot.total, hot.sites.length, num(c0[2], 0), num(c1[2], 0))}</p>
      <p className="callout">{t('hotWarn')}</p>
      <p className="noprint"><button className="main" onClick={() => showSpot(null)}>{t('hotOn')}</button></p>
      <div className="scroll"><table className="spots"><thead><tr><th>№</th><th>{t('place')}</th><th>{t('len')}</th><th>{t('wet')}</th><th>{t('farm')}</th><th>{t('notes')}</th></tr></thead>
        <tbody>{sites.map((s, i) => <tr key={i}><td><b className="pin">{i + 1}</b></td><td><button className="link" onClick={() => showSpot(i)}>{t('show')}</button></td><td>{num(s.km, 1)}</td><td>{p(s.wet)} {t('ha')}<small>{s.share}%</small></td><td>{p(s.fieldHa)} {t('ha')}</td><td>{spotNotes(s).map(n => <span key={n}>{n}</span>)}</td></tr>)}</tbody></table></div>
      <p className="noprint"><button className="link" onClick={() => setAll(!all)}>{all ? t('showLess') : t('showAll', hot.sites.length)}</button></p>
    </section>
  </div></div>;
}

export function SpotCard({ i, close }: { i: number; close: () => void }) {
  const s = district.hot.sites[i];
  return <article>
    <header className="fieldhead"><button className="back" onClick={close}>← {t('toReport')}</button><h1>{t('spot', i + 1)}</h1><p>{t('rHot')}</p></header>
    <section><dl>
      <div><dt>{t('wet')}</dt><dd>{num(s.wet)} {t('ha')} ({s.share}%)</dd></div>
      <div><dt>{t('len')}</dt><dd>{num(s.km, 1)}</dd></div>
      <div><dt>{t('farm')}</dt><dd>{num(s.fieldHa)} {t('ha')}</dd></div>
      </dl>
      <ul className="plain">{spotNotes(s).map(n => <li key={n}>{n}</li>)}</ul>
</section>
    <section><h2>{t('toCheckThere')}</h2><ul className="plain"><li>{t('sp1')}</li><li>{t('sp2')}</li><li>{t('sp3')}</li><li>{t('sp4')}</li></ul><p className="callout">{t('hotWarn')}</p></section>
  </article>;
}
