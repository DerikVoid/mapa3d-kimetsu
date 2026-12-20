import { describe, it, expect } from 'vitest';
import { LocalStore, parseSnapshot, type KeyValueStore } from '../src/entities/store';

function memory(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('LocalStore (somente localStorage do mapa)', () => {
  it('salva vida por mapa e entidade sem tocar em outras chaves', () => {
    const s = new LocalStore(memory());
    s.saveVital('mapa-a', 'npc1', 'hp', { current: 4, max: 9 });
    s.saveVital('mapa-b', 'npc1', 'hp', { current: 1, max: 2 });
    expect(s.loadSavedVitals('mapa-a').npc1.hp).toEqual({ current: 4, max: 9 });
    expect(s.loadSavedVitals('mapa-b').npc1.hp).toEqual({ current: 1, max: 2 });
  });

  it('tolera JSON corrompido no armazenamento', () => {
    const kv = memory();
    kv.setItem('mapa3d-kimetsu:vitals:x', '{not json');
    expect(new LocalStore(kv).loadSavedVitals('x')).toEqual({});
  });

  it('notas são cortadas em 2000 caracteres', () => {
    const s = new LocalStore(memory());
    s.saveNotes('m', 'a'.repeat(2500));
    expect(s.loadNotes('m').length).toBe(2000);
  });
});

describe('parseSnapshot (contrato de ficha somente leitura)', () => {
  const good = { format: 'nexus-ficha-snapshot', version: 1, characters: { c1: { name: 'A', hp: { current: 3, max: 5 } } } };

  it('aceita snapshot válido', () => {
    const snap = parseSnapshot(good, 'ficha.json');
    expect(snap.characters.c1.hp).toEqual({ current: 3, max: 5 });
    expect(snap.source).toBe('ficha.json');
  });

  it('rejeita formato errado com mensagem clara', () => {
    expect(() => parseSnapshot({ ...good, format: 'outro' })).toThrow(/format/);
  });

  it('rejeita vida mal formada', () => {
    expect(() => parseSnapshot({ ...good, characters: { c1: { hp: { current: 'x' } } } })).toThrow(/hp/);
  });
});
