// Vida (hp) e fôlego (breath) de tokens: cadeia de fallback por estatística.
// Ordem: salvo localmente > embutido no mapa > ficha importada (somente leitura) > padrão neutro.
// Nenhuma fórmula de regra de RPG aqui: só valores atuais, máximos e clamp.

export type Stat = 'hp' | 'breath';
export type VitalSource = 'saved' | 'embedded' | 'snapshot' | 'neutral';

export interface Vital {
  current: number;
  max: number;
}

export interface VitalsBag {
  hp?: Vital;
  breath?: Vital;
}

export interface VitalsSources {
  saved?: VitalsBag;
  embedded?: VitalsBag;
  snapshot?: VitalsBag;
}

export interface ResolvedStat {
  value: Vital;
  source: VitalSource;
}

/** Padrão neutro: usado só quando nenhuma fonte tem o valor. Configure aqui. */
export const NEUTRAL_DEFAULTS: Record<Stat, Vital> = {
  hp: { current: 10, max: 10 },
  breath: { current: 5, max: 5 },
};

export const SOURCE_LABEL: Record<VitalSource, string> = {
  saved: 'salvo localmente',
  embedded: 'do mapa',
  snapshot: 'ficha importada (somente leitura)',
  neutral: 'padrão neutro',
};

export function isVital(v: unknown): v is Vital {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Vital;
  return typeof o.current === 'number' && Number.isFinite(o.current) &&
         typeof o.max === 'number' && Number.isFinite(o.max);
}

export function clampVital(v: Vital): Vital {
  const max = Math.min(Math.max(Math.round(v.max), 1), 999);
  const current = Math.min(Math.max(Math.round(v.current), 0), max);
  return { current, max };
}

export function resolveStat(stat: Stat, sources: VitalsSources): ResolvedStat {
  const order: Array<[VitalSource, VitalsBag | undefined]> = [
    ['saved', sources.saved],
    ['embedded', sources.embedded],
    ['snapshot', sources.snapshot],
  ];
  for (const [source, bag] of order) {
    const candidate = bag?.[stat];
    if (isVital(candidate)) return { value: clampVital(candidate), source };
  }
  return { value: clampVital(NEUTRAL_DEFAULTS[stat]), source: 'neutral' };
}

export function resolveVitals(sources: VitalsSources): Record<Stat, ResolvedStat> {
  return { hp: resolveStat('hp', sources), breath: resolveStat('breath', sources) };
}

export function adjustCurrent(v: Vital, delta: number): Vital {
  return clampVital({ current: v.current + delta, max: v.max });
}

export function setMax(v: Vital, max: number): Vital {
  return clampVital({ current: v.current, max });
}
