// Sowing options for the next season. Every point given or taken is listed as a reason.
// The points are a first expert-style guess, NOT fitted to data. Change them here.
import { attrs, type Salinity } from './data';
import { t, type Key } from './i18n';

export interface Option { crop: string; score: number; need: number; plus: string[]; minus: string[] }

const SALT: Record<string, Record<'medium' | 'high', [number, Key]>> = {
  'Rice': { medium: [0, 'sWash'], high: [-10, 'sRice'] },
  'Alfalfa': { medium: [-5, 'sSome'], high: [-20, 'sStand'] },
  'Grain maize': { medium: [-15, 'sSens'], high: [-35, 'sToo'] },
  'Winter wheat': { medium: [5, 'sTol'], high: [0, 'sBest'] },
  'Safflower': { medium: [5, 'sTol'], high: [0, 'sBest'] },
  'Melons': { medium: [-10, 'sSens'], high: [-30, 'sToo'] },
};

/** hist: crop class of the last three seasons, oldest first (0 rice, 1 alfalfa, 2 other, 3 fallow) */
export function sowingOptions(i: number, hist: number[], salinity: Salinity): Option[] {
  const last = hist[2], canal = attrs.canal[i], hand = attrs.hand[i];
  const run = (c: number) => { let n = 0; for (let j = 2; j >= 0 && hist[j] === c; j--) n++; return n; };
  const maxNeed = Math.max(...Object.values(attrs.need));
  return Object.entries(attrs.need).map(([crop, need]) => {
    const o: Option = { crop, need, score: 50, plus: [], minus: [] };
    const add = (p: number, why: string) => { o.score += p; if (p < 0) o.minus.push(why); else o.plus.push(why); };
    const save = Math.round(15 - 35 * (need / maxNeed));                       // less water, more points
    add(save, save < 0 ? t('aMore') : t('aLess', Math.round(100 - 100 * need / maxNeed)));

    if (crop === 'Rice') {
      if (run(0) >= 2) add(-20, t('aRun', run(0)));
      else if (last === 0) add(-5, t('aLast'));
      if (last === 1) add(run(1) >= 3 ? 20 : 12, t('aAfterA'));
      if (canal != null && canal > 800) add(-15, t('aFar', canal));
      if (hand != null && hand < 0.3) add(5, t('aLow'));
    } else if (crop === 'Alfalfa') {
      if (last === 1 && run(1) < 3) add(18, t('aEst'));
      if (run(1) >= 3) add(-10, t('aOld'));
      if (last === 0) add(12, t('aRest'));
    } else {
      if (last === 0) add(8, t('aBreak'));
      if (last === 1) add(8, t('aNit'));
      if (hand != null && hand < 0.3) add(crop === 'Melons' ? -10 : -5, t('aWet'));
      if (canal != null && canal > 800 && need < 8000) add(5, t('aFit'));
    }
    if (salinity === 'medium' || salinity === 'high') { const [p, why] = SALT[crop][salinity]; add(p, t(why)); }
    return o;
  }).sort((a, b) => b.score - a.score);
}
