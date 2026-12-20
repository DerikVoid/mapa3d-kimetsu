// Paleta e luz noturna inspiradas em Demon Slayer (era Taisho): azul-noite, névoa, dourado e vermelho.
export interface Atmosphere {
  background: string;
  fogColor: string;
  fogDensity: number;
  ambient: string;
  ambientIntensity: number;
  moonColor: string;
  moonIntensity: number;
  lanternColor: string;
  lanternIntensity: number;
  palette: Record<string, string>;
  treeSpecies: Record<string, { canopy: string[]; trunk: string }>;
}

export const TAISHO_NIGHT: Atmosphere = {
  background: '#07090f',
  fogColor: '#151b28',
  fogDensity: 0.007,
  ambient: '#2a3146',
  ambientIntensity: 0.9,
  moonColor: '#b8c8ff',
  moonIntensity: 1.8,
  lanternColor: '#d9a441',
  lanternIntensity: 2.2,
  palette: {
    madeira: '#5a4330',
    terra: '#4a3d33',
    mato: '#2f4a2c',
    parede: '#3a3238',
    pedra: '#6b6661',
    wall: '#402f31',
    floor: '#9b7953',
    roof: '#4d343e',
    accent: '#8b1e24',
    door: '#c9b58a',
    token: '#d9a441',
  },
  // Espécies: canopy com variações (verde, outono, sakura), inspirado na legibilidade da cena Nexus.
  treeSpecies: {
    cherry: { canopy: ['#e9a0bd', '#d98aa9', '#f2b8cc'], trunk: '#4a3426' },
    fantasy: { canopy: ['#3f8a3a', '#4f9d46', '#c9642c', '#d77a3a', '#a8402e'], trunk: '#4a3426' },
    cedar: { canopy: ['#2c4a33', '#34553b'], trunk: '#3b2b20' },
    maple: { canopy: ['#c2572a', '#d9803a', '#9c3b25'], trunk: '#4a3426' },
  },
};

export function treeStyle(atmo: Atmosphere, species: string): { canopy: string[]; trunk: string } {
  return atmo.treeSpecies[species] ?? { canopy: ['#3f7a3a'], trunk: '#4a3426' };
}
