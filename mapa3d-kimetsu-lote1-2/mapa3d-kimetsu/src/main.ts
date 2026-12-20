import './style.css';
import { loadManifest, loadMap, type ManifestEntry, type MapModel } from './map-core/loader';
import { MapScene, type TokenView } from './scene/mapScene';
import { Panel, type PanelState } from './ui/panel';
import { LocalStore, parseSnapshot, type Snapshot, type TokenState } from './entities/store';
import { adjustCurrent, resolveVitals, setMax, type Stat, type VitalsBag } from './entities/vitals';
import { blockedCells, canOccupy } from './map-core/movement';
import { MapValidationError, type EntitySpec } from './map-core/schema';

const store = new LocalStore();
const select = document.getElementById('map-select') as HTMLSelectElement;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
const errorBox = document.getElementById('error') as HTMLElement;
const hudEl = document.getElementById('hud') as HTMLElement;

let scene: MapScene | null = null;
let panel: Panel | null = null;
let map: MapModel | null = null;
let entries: ManifestEntry[] = [];
let doorOpen: Record<string, boolean> = {};
let tokens: EntitySpec[] = [];
let savedVitals: Record<string, VitalsBag> = {};
let tokenState: TokenState = { overrides: {}, created: [] };
let notes = '';
let selectedId: string | null = null;
let masterMode = false;
let snapshot: Snapshot | null = store.loadSnapshot();
let status = '';

const TOKEN_COLOR: Record<string, string> = { player: '#d9a441', npc: '#8fb8a0', monster: '#8b1e24' };

function showError(err: unknown): void {
  errorBox.hidden = false;
  if (err instanceof MapValidationError) {
    errorBox.innerHTML = `<strong>Mapa inválido</strong><ul>${err.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  } else {
    errorBox.textContent = err instanceof Error ? err.message : String(err);
  }
}

function clearError(): void { errorBox.hidden = true; errorBox.textContent = ''; }

/** Embutidos no mapa + overrides locais + tokens criados localmente. */
function mergeTokens(): EntitySpec[] {
  if (!map) return [];
  const all = [...map.entities, ...tokenState.created];
  const seen = new Set<string>();
  return all.filter((e) => !seen.has(e.id) && seen.add(e.id)).map((e) => {
    const o = tokenState.overrides[e.id];
    return o ? { ...e, ...o } : e;
  });
}

function vitalsOf(e: EntitySpec) {
  return resolveVitals({
    saved: savedVitals[e.id],
    embedded: { hp: e.hp, breath: e.breath },
    snapshot: snapshot?.characters[e.linkId ?? e.id],
  });
}

function occupiedIndices(exceptId: string | null): Set<number> {
  const set = new Set<number>();
  if (!map) return set;
  for (const t of tokens) if (t.id !== exceptId) set.add(t.y * map.cols + t.x);
  return set;
}

function render(): void {
  if (!map || !scene || !panel) return;
  const views: TokenView[] = tokens
    .filter((t) => masterMode || !t.hidden)
    .map((t) => ({
      id: t.id, name: t.name, x: t.x, y: t.y, size: t.size ?? 1,
      hidden: t.hidden === true, selected: t.id === selectedId,
      color: TOKEN_COLOR[t.kind ?? 'npc'] ?? TOKEN_COLOR.npc,
    }));
  scene.setTokens(views);
  for (const s of map.structures) scene.setDoorOpen(s.id, doorOpen[s.id] ?? s.door.open);

  const sel = selectedId ? tokens.find((t) => t.id === selectedId) : undefined;
  const state: PanelState = {
    mapName: map.name,
    tokens: tokens.map((t) => ({
      id: t.id, name: t.name, kind: t.kind ?? 'npc', hidden: t.hidden === true,
      linked: Boolean(t.linkId) || Boolean(snapshot?.characters[t.id]),
    })),
    selected: sel ? {
      id: sel.id, name: sel.name, x: sel.x, y: sel.y, size: sel.size ?? 1, kind: sel.kind ?? 'npc',
      hidden: sel.hidden === true, vitals: vitalsOf(sel),
    } : null,
    doors: map.structures.map((s) => ({ id: s.id, name: s.name, open: doorOpen[s.id] ?? s.door.open })),
    masterMode,
    notes,
    snapshot: snapshot ? { source: snapshot.source, importedAt: snapshot.importedAt, count: Object.keys(snapshot.characters).length } : null,
    status,
  };
  panel.render(state);
}

async function open(entry: ManifestEntry): Promise<void> {
  clearError();
  try {
    const loaded = await loadMap(entry);
    map = loaded;
    doorOpen = Object.fromEntries(loaded.structures.map((s) => [s.id, s.door.open]));
    savedVitals = store.loadSavedVitals(loaded.id);
    tokenState = store.loadTokenState(loaded.id);
    notes = store.loadNotes(loaded.id);
    selectedId = null;
    status = '';
    tokens = mergeTokens();
    scene ??= new MapScene(canvas, {
      onDoorClick: toggleDoor,
      onGroundClick: moveSelected,
      onTokenClick: (id) => selectToken(id),
    });
    scene.setMap(loaded, doorOpen);
    render();
  } catch (err) {
    showError(err);
  }
}

function selectToken(id: string): void { selectedId = id; status = ''; render(); }

function toggleDoor(id: string): void {
  if (!map) return;
  doorOpen[id] = !(doorOpen[id] ?? map.structures.find((s) => s.id === id)?.door.open ?? false);
  status = '';
  render();
}

function moveSelected(cell: { x: number; y: number }): void {
  if (!map) return;
  if (!selectedId) { status = 'Selecione um token antes de mover.'; render(); return; }
  const blocked = blockedCells(map, doorOpen);
  const result = canOccupy(map, cell, blocked, occupiedIndices(selectedId));
  if (!result.ok) { status = `Movimento bloqueado: ${result.reason}.`; render(); return; }
  const id = selectedId;
  tokenState.overrides[id] = { ...tokenState.overrides[id], x: cell.x, y: cell.y };
  store.saveTokenState(map.id, tokenState);
  tokens = mergeTokens();
  status = `Movido para x ${cell.x}, y ${cell.y}.`;
  render();
}

function adjustVital(stat: Stat, delta: number): void {
  const sel = selectedId ? tokens.find((t) => t.id === selectedId) : undefined;
  if (!map || !sel) return;
  const current = vitalsOf(sel)[stat].value;
  store.saveVital(map.id, sel.id, stat, adjustCurrent(current, delta));
  savedVitals = store.loadSavedVitals(map.id);
  status = '';
  render();
}

function setVitalMax(stat: Stat, max: number): void {
  const sel = selectedId ? tokens.find((t) => t.id === selectedId) : undefined;
  if (!map || !sel || !Number.isFinite(max)) return;
  store.saveVital(map.id, sel.id, stat, setMax(vitalsOf(sel)[stat].value, max));
  savedVitals = store.loadSavedVitals(map.id);
  render();
}

function addToken(name: string, kind: string): void {
  if (!map) return;
  const id = `token-${Date.now().toString(36)}`;
  const sel = selectedId ? tokens.find((t) => t.id === selectedId) : undefined;
  const x = sel?.x ?? Math.floor(map.cols / 2);
  const y = sel?.y ?? Math.floor(map.rows / 2);
  tokenState.created.push({ id, name, kind: kind as EntitySpec['kind'], x, y, size: 1 });
  store.saveTokenState(map.id, tokenState);
  selectedId = id;
  tokens = mergeTokens();
  status = `Token "${name}" criado.`;
  render();
}

function toggleHidden(id: string): void {
  if (!map) return;
  const current = tokens.find((t) => t.id === id);
  tokenState.overrides[id] = { ...tokenState.overrides[id], hidden: !(current?.hidden === true) };
  store.saveTokenState(map.id, tokenState);
  tokens = mergeTokens();
  render();
}

function importSnapshot(text: string, fileName: string): void {
  try {
    snapshot = parseSnapshot(JSON.parse(text), fileName);
    store.saveSnapshot(snapshot);
    status = `Ficha importada: ${Object.keys(snapshot.characters).length} personagens (somente leitura).`;
  } catch (err) {
    status = err instanceof Error ? err.message : 'Não foi possível ler o arquivo de ficha.';
  }
  render();
}

function clearSnapshot(): void {
  store.clearSnapshot();
  snapshot = null;
  status = 'Ficha importada removida.';
  render();
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

async function boot(): Promise<void> {
  panel = new Panel(hudEl, {
    onSelect: selectToken,
    onVital: adjustVital,
    onVitalMax: setVitalMax,
    onToggleHidden: toggleHidden,
    onDoor: toggleDoor,
    onMaster: (on) => { masterMode = on; render(); },
    onNotes: (text) => { notes = text; if (map) store.saveNotes(map.id, text); },
    onAddToken: addToken,
    onImportSnapshot: importSnapshot,
    onClearSnapshot: clearSnapshot,
  });
  try {
    entries = await loadManifest();
    select.innerHTML = entries.map((e) => `<option value="${e.id}">${esc(e.title)}</option>`).join('');
    select.addEventListener('change', () => {
      const entry = entries.find((e) => e.id === select.value);
      if (entry) void open(entry);
    });
    if (entries[0]) await open(entries[0]);
  } catch (err) {
    showError(err);
  }
}

window.addEventListener('beforeunload', () => scene?.dispose());
void boot();
