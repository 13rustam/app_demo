// District borders and names of Kyzylorda region, for both maps
import maplibregl from 'maplibre-gl';
import { borders } from './data';
import { getLang } from './i18n';

/** Border lines of all districts; put under the fields. */
export function addBorders(m: maplibregl.Map, before?: string) {
  if (!borders || m.getSource('borders')) return;
  m.addSource('borders', { type: 'geojson', data: borders.lines, attribution: 'Borders: UNHCR 2023' });
  m.addLayer({ id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': '#6b6255', 'line-width': 1.4, 'line-dasharray': [4, 3] } }, before);
}
/** Names of the districts, without the one that the map is about. Returns a function that takes them away. */
export function addNames(m: maplibregl.Map, skip: string): () => void {
  const k = getLang() === 'en' ? 1 : getLang() === 'ru' ? 2 : 3;
  const all = (borders?.labels ?? []).filter(l => l[0] !== skip).map(l => {
    const e = document.createElement('span'); e.className = 'dname'; e.textContent = l[k] as string;
    return new maplibregl.Marker({ element: e }).setLngLat([l[4], l[5]]).addTo(m);
  });
  return () => all.forEach(x => x.remove());
}
