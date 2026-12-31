// 16-day forecast from Open-Meteo (free for non-commercial use, CC BY 4.0)
import { isoDate, t } from './i18n';
export interface Day { date: string; tmax: number; tmin: number; rain: number; gust: number; et0: number; rh: number }
export interface Alert { title: string; text: string }

export async function forecast(lat: number, lon: number): Promise<Day[]> {
  const la = lat.toFixed(1), lo = lon.toFixed(1), key = `wx|${la}|${lo}`;       // forecast grid is ~10 km anyway
  try { const c = JSON.parse(localStorage.getItem(key) ?? 'null'); if (c && Date.now() - c.t < 3 * 36e5) return c.d; } catch { /* no cache */ }
  const vars = 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,et0_fao_evapotranspiration,relative_humidity_2m_max';
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&daily=${vars}&timezone=Asia%2FAlmaty&forecast_days=16&wind_speed_unit=ms`);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(/limit/i.test(j.reason ?? '') ? 'wxLimit' : 'wxErr');
  const q = j.daily, d: Day[] = q.time.map((date: string, i: number) => ({
    date, tmax: q.temperature_2m_max[i], tmin: q.temperature_2m_min[i], rain: q.precipitation_sum[i],
    gust: q.wind_gusts_10m_max[i], et0: q.et0_fao_evapotranspiration[i], rh: q.relative_humidity_2m_max[i],
  })).filter((x: Day) => x.tmax != null && x.tmin != null);
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch { /* storage full or off */ }
  return d;
}

const list = (d: Day[]) => d.slice(0, 4).map(x => isoDate(x.date)).join(', ') + (d.length > 4 ? t('more', d.length - 4) : '');

/** Only the first 7 days are used: later days are too uncertain for a warning. */
export function alerts(days: Day[], rice: boolean): Alert[] {
  const w = days.slice(0, 7), out: Alert[] = [];
  const md = (d: Day) => +d.date.slice(5, 7) * 100 + +d.date.slice(8, 10);
  const frost = w.filter(d => md(d) >= 401 && md(d) <= 1031 && d.tmin <= 0);
  if (frost.length) out.push({ title: t('frost'), text: t('frostX', list(frost)) });
  const cold = w.filter(d => rice && md(d) >= 501 && md(d) <= 610 && d.tmin < 10);
  if (cold.length) out.push({ title: t('cold'), text: t('coldX', list(cold)) });
  const heat = w.filter(d => d.tmax >= 40);
  if (heat.length) out.push({ title: t('heat'), text: t('heatX', list(heat)) });
  const wind = w.filter(d => d.gust >= 15);
  if (wind.length) out.push({ title: t('wind'), text: t('windX', list(wind)) });
  const blast = w.filter(d => rice && md(d) >= 615 && md(d) <= 831 && d.tmax >= 25 && d.tmax <= 28 && d.tmin >= 17 && d.tmin <= 23 && d.rh > 90);
  if (blast.length) out.push({ title: t('blast'), text: t('blastX', list(blast)) });
  return out;
}
