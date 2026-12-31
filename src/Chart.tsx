import { useEffect, useRef, useState } from 'react';
import { attrs, stepRange, type Year } from './data';
import { month, num, t } from './i18n';

interface Props { mine: (number | null)[]; peer: (number | null)[]; year: Year; color: string; peerName: string; digits: number; unit: string; shade?: [number, number]; extra?: { v: (number | null)[]; name: string }; mineName?: string; aria?: string }

export function Chart({ mine, peer, year, color, peerName, digits, unit, shade, extra, mineName, aria }: Props) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(340), [hover, setHover] = useState<number | null>(null);
  useEffect(() => { const ro = new ResizeObserver(es => setW(Math.max(240, es[0].contentRect.width))); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const h = 176, L = 36, R = 8, T = 10, B = 24, bins = attrs.bins, n = bins.length;
  const vals = [...mine, ...peer, ...(extra?.v ?? [])].filter((v): v is number => v != null);
  if (!vals.length) return <p ref={box as never} className="quiet">{t('noImg', year)}</p>;
  const range = Math.max(...vals) - Math.min(...vals) || 1, raw = range / 3, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * p).find(s => s >= raw)!;
  const lo = Math.floor(Math.min(...vals) / step) * step, hi = Math.ceil(Math.max(...vals) / step) * step;
  const X = (j: number) => L + (j / (n - 1)) * (w - L - R), Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  const path = (a: (number | null)[]) => a.map((v, j) => v == null ? '' : `${a.slice(0, j).some(q => q != null) ? 'L' : 'M'}${X(j).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const ticks: number[] = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
  const move = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / (w - L - R)) * (n - 1))))); };
  const show = (v: number | null) => v == null ? t('noClear') : num(v, digits) + unit;
  return <div ref={box} className="chart">
    <svg width={w} height={h} role="img" aria-label={aria ?? t('curve', year)} onPointerMove={move} onPointerLeave={() => setHover(null)}>
      {shade && <rect className="shade" x={X(shade[0] - bins[0]) - 4} width={Math.max(8, X(shade[1] - bins[0]) - X(shade[0] - bins[0]) + 8)} y={T} height={h - T - B} />}
      {ticks.map(v => <g key={v}><line className="grid" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{num(v, step < 0.1 ? 2 : step < 1 ? 1 : 0)}</text></g>)}
      {[91, 121, 152, 182, 213, 244, 274].map((d, j) => <text key={d} x={X((d + 15) / 10 - bins[0] - .5)} y={h - 6} textAnchor="middle">{month(j + 4)}</text>)}
      <path d={path(peer)} className="peer" />
      {extra && <path d={path(extra.v)} className="extra" />}
      <path d={path(mine)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      {hover != null && <><line className="cursor" x1={X(hover)} x2={X(hover)} y1={T} y2={h - B} />{mine[hover] != null && <circle cx={X(hover)} cy={Y(mine[hover]!)} r="4" fill={color} />}</>}
    </svg>
    <p className="chartkey">{hover == null
      ? <><i style={{ background: color }} />{mineName ?? t('thisField')} {peer.length > 0 && <span><i className="dash" />{mineName ? peerName : t('typical', peerName)}</span>} {extra && <span><i className="dot" />{extra.name}</span>}</>
      : <><b>{stepRange(bins[hover], bins[hover], year)}</b> {mineName ? <>{mineName}: {show(mine[hover])}{peer.length > 0 && <>, {peerName}: {show(peer[hover])}</>}</> : t('hover', show(mine[hover]), show(peer[hover]))}{extra && <>, {extra.name}: {show(extra.v[hover])}</>}</>}</p>
  </div>;
}
