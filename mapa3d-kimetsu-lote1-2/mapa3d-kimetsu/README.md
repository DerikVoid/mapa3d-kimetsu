# Mapa 3D · Kimetsu (projeto Vite separado)

Mapas 3D no clima Taisho/Demon Slayer. Projeto independente do site de ficha: não importa código legado e não altera os JSONs originais (cópias em `public/maps/`).

## Comandos

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 63 testes: dados dos 12 mapas, vitais, persistência, movimento, plano de construções
npm run build    # tsc + vite build -> dist/ (Netlify)
npm run preview
```

Netlify: `netlify.toml` define build, `dist` e fallback SPA.

## Estrutura

```
public/maps/                     12 JSONs formatVersion 3 (cópias) + manifest.json
src/map-core/schema.ts           contrato e validador (trees, fog, portas com hinge/height, entities)
src/map-core/loader.ts           carrega e normaliza para MapModel
src/map-core/movement.ts         bloqueios (terreno, perímetro com porta, árvores, tokens) e canOccupy
src/entities/vitals.ts           cadeia de vida/fôlego: salvo > embutido > ficha importada > padrão neutro
src/entities/store.ts            localStorage por mapa; parser do snapshot de ficha (somente leitura)
src/scene/structurePlan.ts       plano puro das construções: vão real, verga, batentes, folha articulada, telhado
src/scene/structures.ts          Three.js das construções (folha gira na dobradiça)
src/scene/trees.ts               árvores por espécie com InstancedMesh e variação estável por id
src/scene/textures.ts            texturas procedurais (reboco, madeira, shoji, pedra)
src/scene/mapScene.ts            cena: terreno, árvores, construções, névoa do mapa, tokens, cliques
src/ui/panel.ts                  painel: tokens, vida/fôlego, portas, ficha, notas, visão do mestre
src/main.ts                      controlador: estado, movimento validado, persistência
```

## Regras de dados

- `trees.x`/`trees.z` são coordenadas de célula (fracionárias), multiplicadas por `cell` na cena.
- `structures.x/y/width/depth` e `door.at/width` são em células. `door.at` é o deslocamento a partir do início da parede.
- `fog` vazio usa o padrão Taisho; `fog.enabled: false` desliga a névoa do mapa.
- `entities` (opcional) lista tokens embutidos com `hp`/`breath` opcionais.

## Vida e fôlego (sem valor fixo)

Ordem por estatística: salvo localmente > embutido no mapa > ficha importada (somente leitura) > padrão neutro (`NEUTRAL_DEFAULTS` em `vitals.ts`). A interface mostra de onde veio cada valor. Ao editar, o valor passa a ser salvo localmente e a ficha não é tocada.

## Snapshot de ficha

Contrato provisório: `{ "format": "nexus-ficha-snapshot", "version": 1, "characters": { "<id>": { "hp": {current,max}, "breath": {current,max}, "name"? } } }`. Ajustar ao formato real de exportação da ficha na próxima etapa.

## Escopo

Sem fórmulas de RPG, rolagens, iniciativa ou combate. O movimento valida apenas a célula de destino, sem pathfinding.

## Limites conhecidos

- Tokens maiores que 1×1 ocupam só a célula âncora na validação.
- `rotation` de árvores é lido como radianos; `density` escala a copa.
- Texturas são procedurais; não há normal maps nem cel-shading ainda.
- Interações de clique atravessam paredes (o chão atrás de uma parede pode ser escolhido).
