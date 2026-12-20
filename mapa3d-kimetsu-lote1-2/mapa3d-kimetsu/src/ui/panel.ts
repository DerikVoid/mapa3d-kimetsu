import type { Stat, Vital, VitalSource } from '../entities/vitals';
import { SOURCE_LABEL } from '../entities/vitals';

export interface PanelToken {
  id: string;
  name: string;
  kind: string;
  hidden: boolean;
  linked: boolean;
}

export interface PanelState {
  mapName: string;
  tokens: PanelToken[];
  selected: null | {
    id: string;
    name: string;
    x: number;
    y: number;
    size: number;
    kind: string;
    hidden: boolean;
    vitals: Record<Stat, { value: Vital; source: VitalSource }>;
  };
  doors: Array<{ id: string; name: string; open: boolean }>;
  masterMode: boolean;
  notes: string;
  snapshot: { source: string; importedAt: string; count: number } | null;
  status: string;
}

export interface PanelEvents {
  onSelect(id: string): void;
  onVital(stat: Stat, delta: number): void;
  onVitalMax(stat: Stat, max: number): void;
  onToggleHidden(id: string): void;
  onDoor(id: string): void;
  onMaster(on: boolean): void;
  onNotes(text: string): void;
  onAddToken(name: string, kind: string): void;
  onImportSnapshot(text: string, fileName: string): void;
  onClearSnapshot(): void;
}

const STAT_LABEL: Record<Stat, string> = { hp: 'Vida', breath: 'Fôlego' };

/** Painel lateral. Usa delegação de eventos: um listener por tipo, sem rebind a cada render. */
export class Panel {
  constructor(private readonly el: HTMLElement, private readonly events: PanelEvents) {
    el.addEventListener('click', (e) => this.onClick(e));
    el.addEventListener('change', (e) => this.onChange(e));
    el.addEventListener('input', (e) => this.onInput(e));
  }

  render(s: PanelState): void {
    this.el.innerHTML = `
      <section class="block">
        <h2>${esc(s.mapName)}</h2>
        <div class="row">
          <label class="check"><input type="checkbox" data-action="master" ${s.masterMode ? 'checked' : ''}> Visão do mestre</label>
        </div>
      </section>

      <section class="block">
        <h3>Tokens</h3>
        <ul class="tokens">
          ${s.tokens.map((t) => `
            <li class="${s.selected?.id === t.id ? 'on' : ''} ${t.hidden ? 'dim' : ''}">
              <button type="button" data-action="select" data-id="${esc(t.id)}">${esc(t.name)}</button>
              <small>${esc(t.kind)}${t.linked ? ' · ficha' : ''}${t.hidden ? ' · oculto' : ''}</small>
              ${s.masterMode ? `<button type="button" class="mini" data-action="hidden" data-id="${esc(t.id)}">${t.hidden ? 'mostrar' : 'ocultar'}</button>` : ''}
            </li>`).join('') || '<li class="hint">Nenhum token neste mapa.</li>'}
        </ul>
        <div class="row add">
          <input type="text" data-field="new-name" maxlength="24" placeholder="Nome do token">
          <select data-field="new-kind">
            <option value="player">jogador</option><option value="npc">NPC</option><option value="monster">monstro</option>
          </select>
          <button type="button" data-action="add">+ Token</button>
        </div>
      </section>

      ${s.selected ? this.selectedHtml(s.selected) : '<section class="block"><p class="hint">Selecione um token para ver vida e fôlego.</p></section>'}

      <section class="block">
        <h3>Portas</h3>
        <ul class="doors">
          ${s.doors.map((d) => `<li><button type="button" data-action="door" data-id="${esc(d.id)}">${esc(d.name)}: ${d.open ? 'aberta' : 'fechada'}</button></li>`).join('') || '<li class="hint">Sem construções.</li>'}
        </ul>
      </section>

      <section class="block">
        <h3>Ficha (somente leitura)</h3>
        ${s.snapshot
          ? `<p class="hint">${esc(s.snapshot.source)} · ${s.snapshot.count} personagens · importada em ${esc(s.snapshot.importedAt.slice(0, 16).replace('T', ' '))}</p>
             <button type="button" class="mini" data-action="clear-snapshot">Remover ficha importada</button>`
          : `<p class="hint">Importe um snapshot exportado da ficha. O mapa nunca altera a ficha.</p>`}
        <input type="file" accept="application/json,.json" data-action="snapshot" class="file">
      </section>

      <section class="block">
        <h3>Notas</h3>
        <textarea data-action="notes" rows="3" maxlength="2000" placeholder="Anotações locais deste mapa">${esc(s.notes)}</textarea>
      </section>

      ${s.status ? `<p class="status">${esc(s.status)}</p>` : ''}
      <p class="hint">Clique num token para selecionar, depois clique no chão para mover. Clique numa porta para abrir ou fechar.</p>
    `;
  }

  private selectedHtml(sel: NonNullable<PanelState['selected']>): string {
    const stat = (k: Stat) => {
      const { value, source } = sel.vitals[k];
      return `
        <div class="stat">
          <label>${STAT_LABEL[k]}</label>
          <button type="button" data-action="vital" data-stat="${k}" data-delta="-1" aria-label="Diminuir ${STAT_LABEL[k]}">−</button>
          <span>${value.current} / <input type="number" min="1" max="999" value="${value.max}" data-action="max" data-stat="${k}" aria-label="Máximo de ${STAT_LABEL[k]}"></span>
          <button type="button" data-action="vital" data-stat="${k}" data-delta="1" aria-label="Aumentar ${STAT_LABEL[k]}">+</button>
          <small class="src ${source}">${SOURCE_LABEL[source]}</small>
        </div>`;
    };
    return `
      <section class="block">
        <h3>${esc(sel.name)} <small>${esc(sel.kind)} · ${sel.size}×${sel.size} · x ${sel.x}, y ${sel.y}</small></h3>
        ${stat('hp')}
        ${stat('breath')}
      </section>`;
  }

  private onClick(e: Event): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn || btn.tagName === 'INPUT' || btn.tagName === 'TEXTAREA' || btn.tagName === 'SELECT') return;
    const action = btn.dataset.action;
    const id = btn.dataset.id ?? '';
    switch (action) {
      case 'select': this.events.onSelect(id); break;
      case 'hidden': this.events.onToggleHidden(id); break;
      case 'door': this.events.onDoor(id); break;
      case 'vital': this.events.onVital(btn.dataset.stat as Stat, Number(btn.dataset.delta)); break;
      case 'clear-snapshot': this.events.onClearSnapshot(); break;
      case 'add': {
        const name = (this.el.querySelector<HTMLInputElement>('[data-field="new-name"]')?.value ?? '').trim();
        const kind = this.el.querySelector<HTMLSelectElement>('[data-field="new-kind"]')?.value ?? 'npc';
        if (name) this.events.onAddToken(name, kind);
        break;
      }
    }
  }

  private onChange(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.dataset.action === 'master') this.events.onMaster(t.checked);
    if (t.dataset.action === 'max') this.events.onVitalMax(t.dataset.stat as Stat, Number(t.value));
    if (t.dataset.action === 'snapshot' && t.files?.[0]) {
      const file = t.files[0];
      const reader = new FileReader();
      reader.onload = () => this.events.onImportSnapshot(String(reader.result ?? ''), file.name);
      reader.readAsText(file);
      t.value = '';
    }
  }

  private onInput(e: Event): void {
    const t = e.target as HTMLTextAreaElement;
    if (t.dataset.action === 'notes') this.events.onNotes(t.value);
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
