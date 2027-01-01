# Campus production

Paths here start in `schools/denison/`. For another school, use these files as examples of the design decisions and replace the campus-specific inputs.

## Establish the scene

Use a shared local origin and metres for building footprints, terrain, paths, camera targets and collision geometry. East, north and elevation become Three.js `(east, elevation, -north)`. Check orientation and scale against several separated landmarks. Reserve additional points to check residual errors. Document the origin, projections, dates, and any inferred placement. Check entrances and stairs at eye level as well as from the air.

Start with terrain, an identifiable building, its approach, and a searchable destination. Verify that the visible landing and walkable surface coincide before extending the route. Use a coarse base model to establish the whole campus, then load nearby detail on demand. Keep the walking surface available even when visual detail unloads.

## Locate a change

| Task | Start here | Check |
| --- | --- | --- |
| Building dimensions or facade | `blender/INDEX.md`, linked file under `blender/libraries/` | Reopen `Campus.blend` and check all affected instances. Preserve collection names. Duplicate and relink for a single instance. |
| Terrain, walls or entrances | `map/site.json`, `map/grounds.py`, `map/entrances.csv`, `map/entrances.py`, `map/pack.py` | Distinguish the Blender source from corrections applied during web export. Check slopes, seams, stairs and doorway clearance from both directions. |
| Rendering and streaming | `map/world.js`, `map/finishes.js`, `map/public/map.json` | Check low and high quality, detail transitions and failed tile loads. Preserve the material codes carried by vertex alpha. |
| Search and walking | `map/places.js`, `map/app.js`, `map/footpaths.js` | Match aliases to stable place IDs. Walk from the search result to the intended entrance. Probe wall stops and sloped paths. |
| Cart tour | `map/cart-route.js`, `map/cart-motion.js`, `map/cart.js` | Check wheel contact, clearance, camera views, pause and resume throughout the journey. The web route is independent of the Blender camera walk. |
| Landmark and preview | `landmark/scene.js`, `landmark/main.js`, `landmark/preview.js` | Test the full page, the directory miniature and repeated open and close cycles. |

For a directory miniature export `miniature(canvas)` from `landmark/preview.js`. It can return a promise. Return controls with `light(index)`, `reset()` and `dispose()`. On disposal stop the animation loop, detach listeners and release owned WebGL resources, including when the canvas closes during loading. Keep preview loading on demand and leave the still poster usable if rendering fails.

## Select the build

- **Runtime-only edits** — Use `bun run dev` here for the map or `bun run dev:landmark` for the chapel. These commands differ from the root directory server. No Blender export is needed.
- **Model changes** — Use Blender 5.3 on PATH or set `BLENDER`. Install Python dependencies with `python -m pip install -r requirements.txt`. Run `python map/extract.py` for the campus and `python landmark/export.py` for the standalone chapel when affected. A shared chapel edit can require both. To inspect candidate outputs before replacing supplied files, give each exporter a separate fresh directory with `--output`.
- **Reproducibility** — `python verify_exports.py` rebuilds both viewers' model outputs in temporary directories and compares bytes with the committed exports. Review any intentional source differences against `blender/manifest.json` before changing that baseline.
- **Offline delivery** — Run `bun run build` here and keep `dist/Denison-Campus.html` and `dist/Swasey-Chapel.html` together. The integrated website uses a separate streaming stage. Check `asset-list.json` and `stage.py` when asset names change.

Run `bun run test` here for model, walking and cart checks. Return to the checkout root for the integrated build in [the skill](../SKILL.md).
