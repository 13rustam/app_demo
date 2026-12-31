// Reads the data files written by data_script/make_demo_data.py. All of them hold invented example data.
import type { FeatureCollection } from 'geojson';
import { date } from './i18n';

export type Year = 2023 | 2024 | 2025;
export type Metric = 'ndvi' | 'ndre' | 'ndwi' | 'vv' | 'lst';
type N = number | null;

export interface YearData {
  cls: number[]; prob: number[]; pct: N[]; yld: N[]; ndvi: N[]; etc: number[]; low: number[]; mid: number[]; high: number[];
  wapor: N[]; flood: N[]; weak: [number[], number[]]; hot: [number[], number[]]; late: number[]; dbl: number[]; last: string;
  peer: Record<Metric, N[][]>;
}
export interface Attrs {
  years: Year[]; classes: string[]; bins: number[]; season: [number, number]; riceYield: Record<string, number>;
  id: string[]; area: number[]; lon: number[]; lat: number[]; canal: N[]; hand: N[]; elev: N[]; always: number[];
  need: Record<string, number>; y: Record<string, YearData>;
}
interface Series { lims: Record<Metric, [number, number]>; data: Record<Metric, string> }

const store = (window as unknown as { APP_DATA?: Record<string, unknown> }).APP_DATA ?? {};
export const attrs = store.attrs as Attrs;
export const fields = store.fields as FeatureCollection;
export const layers = store.layers as Record<'canals' | 'river' | 'district', FeatureCollection> & { view: number[]; weather: [number, number]; example: number };
export interface Water {
  intake: number; loss: number; rate: number; delivered: number; need: [number, number, number]; used: number[]; needCrop: number[];
  area: number[]; official: number[]; months: number[]; mNeed: number[]; mDelivered: N[];
}
export interface Spot {
  lat: number; lon: number; km: number; land: number; wet: number; share: number; all3: number; fields: number; fieldHa: number; riceHa: number;
  marked: number; river: number; lines: [number, number][][];
}
export const district = store.district as {
  water: Record<string, Water>; harvest: Record<string, Record<string, [number, number, number | null]>>;
  hot: { total: number; sites: Spot[]; curve: [number, number, number][] };
};
/** Borders of the districts around: [code, English, Russian, Kazakh, longitude, latitude] */
export const borders = store.borders as { lines: FeatureCollection; labels: [string, string, string, string, number, number][] } | undefined;
export const hasData = !!(attrs && fields && layers && district);

export const CROP_COLOR = ['#1f78b4', '#5aa02c', '#eba527', '#b9ac98'];
export const WARN = {
  weak: { color: '#c2321f' }, hot: { color: '#e8842a' }, late: { color: '#7a4fa3' }, always: { color: '#5b3a29' },
} as const;
export type WarnKey = keyof typeof WARN;
export const WARN_KEYS = Object.keys(WARN) as WarnKey[];

export function hasWarn(i: number, year: Year, w: WarnKey): boolean {
  const d = attrs.y[year];
  return w === 'weak' ? d.weak[0][i] > 0 : w === 'hot' ? d.hot[0][i] > 0 : w === 'late' ? !!d.late[i] : !!attrs.always[i];
}

const raw: Record<string, Record<string, Uint8Array>> = {};
const waiting: Record<string, Promise<void>> = {};
/** Loads the 10-day time series of one year the first time it is needed. */
export function loadSeries(year: Year): Promise<void> {
  return (waiting[year] ??= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `data/series_${year}.js`;
    s.onload = () => {
      const d = (store[`s${year}`] as Series).data;
      raw[year] = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Uint8Array.from(atob(v), c => c.charCodeAt(0))]));
      ok();
    };
    s.onerror = () => { delete waiting[year]; fail(new Error('missing file')); };
    document.head.append(s);
  }));
}
export function series(i: number, year: Year, m: Metric): N[] {
  const n = attrs.bins.length, [lo, hi] = (store[`s${year}`] as Series).lims[m], a = raw[year][m];
  return attrs.bins.map((_, j) => { const v = a[i * n + j]; return v ? lo + ((v - 1) / 254) * (hi - lo) : null; });
}

export const dayName = (doy: number, year: number) => date(new Date(Date.UTC(year, 0, Math.max(1, doy))));
/** A 10-day step k covers days of the year 10k to 10k+9. */
export const stepRange = (a: number, b: number, year: number) => `${dayName(a * 10, year)} – ${dayName(b * 10 + 9, year)}`;

// ---- what the user records, kept in this browser ------------------------------------------------
export interface Note { crop?: string; yield?: string; note?: string; salinity?: Salinity }
export type Salinity = '' | 'low' | 'medium' | 'high';
export const CROPS = ['Rice', 'Alfalfa', 'Grain maize', 'Winter wheat', 'Spring wheat', 'Safflower', 'Sunflower', 'Millet', 'Melons', 'Vegetables', 'Potatoes', 'Fallow', 'Other'];
export const cropClass = (c: string) => c === 'Rice' ? 0 : c === 'Alfalfa' ? 1 : c === 'Fallow' ? 3 : 2;
const KEY = 'field-demo-notes-v1';
export type Notes = Record<string, Note>;              // key: "<field id>|<year>"
export function readNotes(): Notes { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } }
export function saveNotes(n: Notes): boolean { try { localStorage.setItem(KEY, JSON.stringify(n)); return true; } catch { return false; } }
export function notesCsv(n: Notes): string {
  const q = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`;
  const rows = Object.entries(n).map(([k, v]) => {
    const [id, y] = k.split('|'), i = attrs.id.indexOf(id);
    const c = attrs.y[y] ? attrs.classes[attrs.y[y].cls[i]] : '';
    // the id column starts with "ID_" so that Excel does not turn ...26e8 into a number
    return ['ID_' + id.padStart(20, '0'), y, String(attrs.area[i]), c, v.crop ?? '', v.yield ?? '', v.salinity ?? '', v.note ?? ''].map(q).join(',');
  });
  return '\ufeff' + ['Field_ID,Year,Area_HA,Class_map,Crop_checked,Yield_t_ha,Salinity,Note', ...rows].join('\r\n');
}
