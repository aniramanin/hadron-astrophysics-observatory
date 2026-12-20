import { eqToHor, getLSTHours, toJulianDate } from './coordinates.ts';
import { computeSolarSystemObjects } from './ephemeris.ts';
import { CelestialObject } from './types.ts';

export interface DayLunarInfo {
  date: Date;
  day: number;
  illuminationPct: number;
  ageDays: number;
  majorPhase?: 'new' | 'first_quarter' | 'full' | 'last_quarter';
}

export interface AstronomicalEvent {
  id: string;
  date: Date;
  title: string;
  category: 'lunar' | 'meteor' | 'season' | 'planet';
  description: string;
  raHours?: number;
  decDeg?: number;
}

const SYNODIC_MONTH = 29.53058867;
const REF_NEW_MOON_JD = 2451550.2597;

export function getLunarAgeAndIllumination(date: Date): {
  ageDays: number;
  illuminationPct: number;
  phaseFrac: number;
} {
  const jd = toJulianDate(date);
  const cycles = (jd - REF_NEW_MOON_JD) / SYNODIC_MONTH;
  const phaseFrac = cycles - Math.floor(cycles);
  const ageDays = phaseFrac * SYNODIC_MONTH;
  const illuminationPct = Math.round(((1 - Math.cos(phaseFrac * Math.PI * 2)) / 2) * 100);
  return { ageDays, illuminationPct, phaseFrac };
}

export function getMonthCalendarData(year: number, monthIndex0: number): DayLunarInfo[] {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const result: DayLunarInfo[] = [];

  const dayData: Array<{ date: Date; day: number; phaseFrac: number; ageDays: number; illuminationPct: number }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIndex0, d, 12, 0, 0);
    const info = getLunarAgeAndIllumination(dt);
    dayData.push({ date: dt, day: d, ...info });
  }

  const prevInfo = getLunarAgeAndIllumination(new Date(year, monthIndex0, 0, 12, 0, 0));

  for (let i = 0; i < dayData.length; i++) {
    const curr = dayData[i];
    const prevFrac = i === 0 ? prevInfo.phaseFrac : dayData[i - 1].phaseFrac;
    const currFrac = curr.phaseFrac;

    let majorPhase: DayLunarInfo['majorPhase'];
    if (prevFrac > 0.85 && currFrac < 0.15) {
      majorPhase = 'new';
    } else if (prevFrac < 0.25 && currFrac >= 0.25) {
      majorPhase = 'first_quarter';
    } else if (prevFrac < 0.5 && currFrac >= 0.5) {
      majorPhase = 'full';
    } else if (prevFrac < 0.75 && currFrac >= 0.75) {
      majorPhase = 'last_quarter';
    }

    result.push({
      date: curr.date,
      day: curr.day,
      illuminationPct: curr.illuminationPct,
      ageDays: curr.ageDays,
      majorPhase,
    });
  }

  return result;
}

interface AnnualEventTemplate {
  month0: number;
  day: number;
  title: string;
  category: 'meteor' | 'season';
  description: string;
  raHours?: number;
  decDeg?: number;
}

const ANNUAL_EVENTS: AnnualEventTemplate[] = [
  {
    month0: 0,
    day: 3,
    title: 'Pico das Quadrantídeas (ZHR ~120/h)',
    category: 'meteor',
    description: 'Chuva intensa de meteoros com radiante em Boötes; melhor observação na madrugada.',
    raHours: 15.33,
    decDeg: 49.0,
  },
  {
    month0: 2,
    day: 20,
    title: 'Equinócio de Outono (Hemisfério Sul)',
    category: 'season',
    description: 'Dia e noite com igual duração; Sol cruza o equador celeste em direção ao norte.',
    raHours: 0.0,
    decDeg: 0.0,
  },
  {
    month0: 3,
    day: 22,
    title: 'Pico das Líridas (ZHR ~18/h)',
    category: 'meteor',
    description: 'Meteoros rápidos e brilhantes originados pelo cometa C/1861 G1 Thatcher, próximo a Vega.',
    raHours: 18.07,
    decDeg: 34.0,
  },
  {
    month0: 4,
    day: 6,
    title: 'Pico das Eta Aquáridas (ZHR ~50/h)',
    category: 'meteor',
    description: 'Detritos do cometa Halley favorecidos no hemisfério sul antes do amanhecer.',
    raHours: 22.53,
    decDeg: -1.0,
  },
  {
    month0: 5,
    day: 21,
    title: 'Solstício de Inverno (Hemisfério Sul)',
    category: 'season',
    description: 'Noite mais longa do ano no hemisfério sul; excelente janela para observação de céu profundo.',
    raHours: 6.0,
    decDeg: 23.44,
  },
  {
    month0: 6,
    day: 30,
    title: 'Delta Aquáridas do Sul (ZHR ~25/h)',
    category: 'meteor',
    description: 'Chuva de meteoros sustentada, ideal para observação no céu austral entre meia-noite e o alvorecer.',
    raHours: 22.67,
    decDeg: -16.0,
  },
  {
    month0: 7,
    day: 12,
    title: 'Pico das Perseidas (ZHR ~100/h)',
    category: 'meteor',
    description: 'Famosa chuva de meteoros associada ao cometa 109P/Swift-Tuttle com bólidos frequentes.',
    raHours: 3.2,
    decDeg: 58.0,
  },
  {
    month0: 8,
    day: 22,
    title: 'Equinócio de Primavera (Hemisfério Sul)',
    category: 'season',
    description: 'Sol cruza o equador celeste rumo ao sul; transição estacional das constelações.',
    raHours: 12.0,
    decDeg: 0.0,
  },
  {
    month0: 9,
    day: 21,
    title: 'Pico das Oriônidas (ZHR ~20/h)',
    category: 'meteor',
    description: 'Segunda chuva anual do cometa Halley, radiante próximo a Betelgeuse em Órion.',
    raHours: 6.33,
    decDeg: 16.0,
  },
  {
    month0: 10,
    day: 17,
    title: 'Pico das Leônidas (ZHR ~15/h)',
    category: 'meteor',
    description: 'Meteoros extremamente velozes (71 km/s) associados ao cometa 55P/Tempel-Tuttle.',
    raHours: 10.13,
    decDeg: 22.0,
  },
  {
    month0: 11,
    day: 14,
    title: 'Pico das Gemínidas (ZHR ~120/h)',
    category: 'meteor',
    description: 'Uma das chuvas mais prolíficas do ano, originada pelo asteroide 3200 Phaethon próximo a Castor.',
    raHours: 7.47,
    decDeg: 33.0,
  },
  {
    month0: 11,
    day: 21,
    title: 'Solstício de Verão (Hemisfério Sul)',
    category: 'season',
    description: 'Máxima declinação austral do Sol (-23,44°); início do verão no hemisfério sul.',
    raHours: 18.0,
    decDeg: -23.44,
  },
  {
    month0: 11,
    day: 22,
    title: 'Pico das Úrsidas (ZHR ~10/h)',
    category: 'meteor',
    description: 'Chuva de meteoros boreal associada ao cometa 8P/Tuttle próximo à Ursa Menor.',
    raHours: 14.47,
    decDeg: 76.0,
  },
];

export function getMonthAstronomicalEvents(
  year: number,
  monthIndex0: number,
  latDeg: number,
  lonDeg: number
): AstronomicalEvent[] {
  const events: AstronomicalEvent[] = [];
  const days = getMonthCalendarData(year, monthIndex0);

  for (const d of days) {
    if (d.majorPhase) {
      const labels: Record<NonNullable<DayLunarInfo['majorPhase']>, string> = {
        new: 'Lua Nova (Céu Ideal p/ Céu Profundo)',
        first_quarter: 'Lua Quarto Crescente',
        full: 'Lua Cheia (100% Iluminada)',
        last_quarter: 'Lua Quarto Minguante',
      };
      const descs: Record<NonNullable<DayLunarInfo['majorPhase']>, string> = {
        new: 'Sem interferência lunar: janela ótima para observar galáxias e nebulosas tênues.',
        first_quarter: 'Terminador ao meio do disco lunar destaca crateras e montanhas no início da noite.',
        full: 'Iluminação máxima da superfície lunar; ideal para grandes mares e raios de Tycho.',
        last_quarter: 'Visível da madrugada até a manhã, com alto contraste de relevo nas crateras.',
      };
      const moonObj = computeSolarSystemObjects(d.date).find((o) => o.id === 'moon');
      events.push({
        id: `lunar_${year}_${monthIndex0}_${d.day}`,
        date: d.date,
        title: labels[d.majorPhase],
        category: 'lunar',
        description: descs[d.majorPhase],
        raHours: moonObj?.raHours,
        decDeg: moonObj?.decDeg,
      });
    }
  }

  for (const tpl of ANNUAL_EVENTS) {
    if (tpl.month0 === monthIndex0) {
      events.push({
        id: `annual_${year}_${tpl.month0}_${tpl.day}`,
        date: new Date(year, tpl.month0, tpl.day, 22, 0, 0),
        title: tpl.title,
        category: tpl.category,
        description: tpl.description,
        raHours: tpl.raHours,
        decDeg: tpl.decDeg,
      });
    }
  }

  const sampleNight = new Date(year, monthIndex0, 15, 21, 0, 0);
  const lst21 = getLSTHours(sampleNight, lonDeg);
  const planets: CelestialObject[] = computeSolarSystemObjects(sampleNight).filter(
    (o) => o.category === 'planet'
  );
  const visiblePlanets = planets.filter(
    (p) => eqToHor(p.raHours, p.decDeg, latDeg, lst21).altDeg > 10
  );

  if (visiblePlanets.length > 0) {
    events.push({
      id: `planets_${year}_${monthIndex0}`,
      date: sampleNight,
      title: `Planetas às 21h: ${visiblePlanets.map((p) => p.name).join(', ')}`,
      category: 'planet',
      description: `Na metade do mês às 21h00 (hora local), estes planetas estarão acima de 10° de altitude no seu horizonte.`,
      raHours: visiblePlanets[0].raHours,
      decDeg: visiblePlanets[0].decDeg,
    });
  }

  return events.sort((a, b) => a.date.getTime() - b.date.getTime());
}
