import { describe, it, expect } from 'vitest';
import { resolveVitals, resolveStat, adjustCurrent, setMax, NEUTRAL_DEFAULTS } from '../src/entities/vitals';

describe('cadeia de vida/fôlego (sem 10/10 fixo)', () => {
  it('salvo localmente vence embutido e ficha', () => {
    const r = resolveStat('hp', {
      saved: { hp: { current: 3, max: 9 } },
      embedded: { hp: { current: 7, max: 8 } },
      snapshot: { hp: { current: 5, max: 5 } },
    });
    expect(r).toEqual({ value: { current: 3, max: 9 }, source: 'saved' });
  });

  it('embutido vence ficha importada', () => {
    const r = resolveStat('breath', { embedded: { breath: { current: 2, max: 4 } }, snapshot: { breath: { current: 5, max: 5 } } });
    expect(r.source).toBe('embedded');
  });

  it('ficha importada é usada quando não há salvo nem embutido', () => {
    expect(resolveStat('hp', { snapshot: { hp: { current: 12, max: 15 } } }).source).toBe('snapshot');
  });

  it('sem fonte alguma: padrão neutro, marcado como neutro', () => {
    const r = resolveStat('hp', {});
    expect(r.source).toBe('neutral');
    expect(r.value).toEqual(NEUTRAL_DEFAULTS.hp);
  });

  it('fallback é por estatística: hp salvo, fôlego vindo da ficha', () => {
    const r = resolveVitals({ saved: { hp: { current: 1, max: 2 } }, snapshot: { breath: { current: 4, max: 6 } } });
    expect(r.hp.source).toBe('saved');
    expect(r.breath.source).toBe('snapshot');
  });

  it('clamp: atual nunca passa do máximo nem fica negativo', () => {
    expect(resolveStat('hp', { saved: { hp: { current: 50, max: 10 } } }).value).toEqual({ current: 10, max: 10 });
    expect(resolveStat('hp', { saved: { hp: { current: -4, max: 10 } } }).value.current).toBe(0);
  });

  it('adjustCurrent respeita 0..max e setMax recorta o atual', () => {
    expect(adjustCurrent({ current: 9, max: 10 }, 5).current).toBe(10);
    expect(adjustCurrent({ current: 1, max: 10 }, -5).current).toBe(0);
    expect(setMax({ current: 8, max: 10 }, 4)).toEqual({ current: 4, max: 4 });
  });
});
