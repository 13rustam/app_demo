import { useEffect, useRef } from 'react';
import maplibregl, { type ExpressionSpecification as Ex, type GeoJSONSource } from 'maplibre-gl';
import { addBorders, addNames } from './Borders';
import { getLang, t } from './i18n';
import { attrs, CROP_COLOR, district, fields, hasWarn, layers, WARN, WARN_KEYS, type Year } from './data';

export type Layer = 'crop' | 'growth' | 'water' | 'warn';
export const BOUNDS: [[number, number], [number, number]] = [[layers.view[0], layers.view[1]], [layers.view[2], layers.view[3]]];
export const GROWTH = { stops: [20, 40, 60, 80], colors: ['#a6611a', '#dfc27d', '#d9e3b0', '#80b96a', '#1f7a3c'] };
export const WATER = { stops: [1, 5000, 7000, 9000, 20000, 30000], colors: ['#d8d2c6', '#d6e8f5', '#a9cfe8', '#6fb0d8', '#3b8ac0', '#1b609b', '#0b3a6b'] };

// one small set of properties per field and year, so switching the map is instant
for (const f of fields?.features ?? []) {
  const i = f.id as number, p: Record<string, number> = {};
  for (const y of attrs.years) {
    const d = attrs.y[y];
    p['c' + y] = d.cls[i]; p['g' + y] = d.pct[i] ?? -1; p['w' + y] = d.mid[i] * 10;
    p['a' + y] = WARN_KEYS.findIndex(k => hasWarn(i, y, k));
    WARN_KEYS.forEach((k, n) => { p[`a${n}_${y}`] = hasWarn(i, y, k) ? 1 : 0; });
  }
  f.properties = p;
}
const steps = (key: string, s: { stops: number[]; colors: string[] }): Ex => ['step', ['get', key], s.colors[0], ...s.stops.flatMap((v, j) => [v, s.colors[j + 1]])] as unknown as Ex;
function fill(layer: Layer, y: Year): Ex {
  if (layer === 'crop') return ['match', ['get', 'c' + y], 0, CROP_COLOR[0], 1, CROP_COLOR[1], 2, CROP_COLOR[2], CROP_COLOR[3]];
  if (layer === 'growth') return ['case', ['<', ['get', 'g' + y], 0], '#d8d2c6', steps('g' + y, GROWTH)];
  if (layer === 'water') return steps('w' + y, WATER);
  return ['match', ['get', 'a' + y], 0, WARN.weak.color, 1, WARN.hot.color, 2, WARN.late.color, 3, WARN.always.color, '#d8d2c6'];
}

interface Props { year: Year; layer: Layer; only: number | null; sat: boolean; sel: number | null; pick: (i: number | null) => void; fly: number; leaks: boolean; spot: number | null; pickSpot: (i: number) => void; on: boolean }

export function MapView({ year, layer, only, sat, sel, pick, fly, leaks, spot, pickSpot, on }: Props) {
  const el = useRef<HTMLDivElement>(null), map = useRef<maplibregl.Map | null>(null), ready = useRef(false), now = useRef<() => void>(() => { });
  const pickRef = useRef(pick); pickRef.current = pick;
  const spotRef = useRef(pickSpot); spotRef.current = pickSpot;
  const pins = useRef<maplibregl.Marker[]>([]);

  now.current = () => {
    const m = map.current; if (!m || !ready.current) return;
    const on: Ex | null = only == null ? null : layer === 'warn' ? ['==', ['get', `a${only}_${year}`], 1] : ['==', ['get', 'c' + year], only];
    const o = sat ? 0.62 : 0.92;
    m.setLayoutProperty('sat', 'visibility', sat ? 'visible' : 'none');
    const colour = layer === 'warn' && only != null ? WARN[WARN_KEYS[only]].color : fill(layer, year);
    m.setPaintProperty('fields', 'fill-color', colour);
    m.setPaintProperty('fields', 'fill-opacity', on ? ['case', on, o, 0.08] : layer === 'warn' ? ['case', ['<', ['get', 'a' + year], 0], sat ? 0.15 : 0.7, 0.92] : o);
    for (const l of ['leak-casing', 'leak']) m.setLayoutProperty(l, 'visibility', leaks ? 'visible' : 'none');
    pins.current.forEach((p, i) => { const e = p.getElement(); e.hidden = !leaks; e.classList.toggle('on', i === spot); });
    m.setFilter('sel', ['==', ['id'], sel ?? -1]); m.setFilter('sel-casing', ['==', ['id'], sel ?? -1]);
  };

  useEffect(() => {
    const m = map.current = new maplibregl.Map({
      container: el.current!, bounds: BOUNDS, fitBoundsOptions: { padding: { top: 64, bottom: 24, left: 24, right: 24 } }, maxZoom: 17, minZoom: 7,
      attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false,
      style: {
        version: 8, sources: {
          sat: { type: 'raster', tileSize: 256, maxzoom: 14, tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'], attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless 2020 by EOX</a> (modified Copernicus Sentinel data 2020), <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>' },
          fields: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, tolerance: 0.2 },
          canals: { type: 'geojson', data: layers.canals }, river: { type: 'geojson', data: layers.river }, district: { type: 'geojson', data: layers.district },
          leak: { type: 'geojson', data: { type: 'FeatureCollection', features: district.hot.sites.map(s => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: s.lines } })) } },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#f1ede4' } },
          { id: 'district', type: 'fill', source: 'district', paint: { 'fill-color': '#faf8f3' } },
          { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } },
          { id: 'river', type: 'fill', source: 'river', paint: { 'fill-color': '#9cc7dd' } },
          { id: 'district-line', type: 'line', source: 'district', paint: { 'line-color': '#8b8273', 'line-width': 1.2, 'line-dasharray': [4, 3] } },
          { id: 'fields', type: 'fill', source: 'fields', paint: { 'fill-opacity': 0.92 } },
          { id: 'edges', type: 'line', source: 'fields', minzoom: 12, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.3, 16, 1.4] } },
          { id: 'canals', type: 'line', source: 'canals', paint: { 'line-color': '#2b8ca8', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 15, 2.5] } },
          { id: 'leak-casing', type: 'line', source: 'leak', layout: { visibility: 'none', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } },
          { id: 'leak', type: 'line', source: 'leak', layout: { visibility: 'none', 'line-cap': 'round' }, paint: { 'line-color': '#d4145a', 'line-width': 5 } },
          { id: 'sel-casing', type: 'line', source: 'fields', filter: ['==', ['id'], -1], paint: { 'line-color': '#fff', 'line-width': 6 } },
          { id: 'sel', type: 'line', source: 'fields', filter: ['==', ['id'], -1], paint: { 'line-color': '#111', 'line-width': 3 } },
        ],
      },
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.ScaleControl(), 'bottom-right');
    pins.current = district.hot.sites.map((s, i) => {
      const e = document.createElement('button'); e.className = 'mappin'; e.textContent = String(i + 1); e.hidden = true;
      e.addEventListener('click', ev => { ev.stopPropagation(); spotRef.current(i); });
      return new maplibregl.Marker({ element: e }).setLngLat([s.lon, s.lat]).addTo(m);
    });
    m.on('style.load', () => addBorders(m, 'district-line'));
    m.on('load', () => { (m.getSource('fields') as GeoJSONSource).setData(fields); ready.current = true; now.current(); });
    m.on('click', e => {
      const f = m.queryRenderedFeatures(e.point, { layers: ['fields'] })[0]; pickRef.current(f ? (f.id as number) : null); });
    m.on('mousemove', 'fields', () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'fields', () => { m.getCanvas().style.cursor = ''; });
    return () => { m.remove(); map.current = null; ready.current = false; };
  }, []);
  const lang = getLang();
  useEffect(() => map.current ? addNames(map.current, 'KAZ013009') : undefined, [lang]);
  useEffect(() => now.current(), [year, layer, only, sat, sel, leaks, spot]);
  useEffect(() => { if (on) map.current?.resize(); }, [on]);
  useEffect(() => {
    const m = map.current; if (!fly || !m) return;
    m.resize();
    const duration = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1200;
    if (spot != null) {
      const b = new maplibregl.LngLatBounds(); district.hot.sites[spot].lines.flat().forEach(p => b.extend(p));
      m.fitBounds(b, { padding: 140, maxZoom: 14, duration });
    } else if (sel != null) m.flyTo({ center: [attrs.lon[sel], attrs.lat[sel]], zoom: 14.5, duration });
    else m.fitBounds(BOUNDS, { padding: { top: 64, bottom: 24, left: 24, right: 24 }, duration });
  }, [fly]);
  return <div ref={el} className="map" aria-label={t('mapLabel')} />;
}
