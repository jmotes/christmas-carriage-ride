# Main Street at Dusk

A 3D horse-and-carriage ride through a snowy 1890s town on Christmas Eve: past the lit shop windows and the carolers, by the old church, over the covered bridge and through the woods to the cabin. Built with three.js.

**Play it:** https://claude.ai/artifact/STDfJft4NooTGWpnFjgdXS

Take the guided tour, which follows the road to the cabin, or go your own way and steer the carriage wherever it fits. You can switch at any time.

| Key   | Action          |
| ----- | --------------- |
| W / S | Giddy up / whoa |
| A / D | Steer           |
| Space | Bells           |
| C     | Change view     |
| G     | Tour / own way  |
| Drag  | Look around     |

## Run it locally

You need Node 22 (`.nvmrc` has the version).

```bash
npm install
npm run dev
```

Then open the address it prints. The page reloads when you save a file.

## Build and publish

```bash
npm run build
```

This writes the optimized page to `dist/`. It is plain static files with relative paths, so any static host can serve it from any folder. `npm run preview` shows the built version locally.

Pushing to this repo does not update the link above.

## What's where

| Path                                         | What it holds                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `index.html`                                 | Start screen, controls and credits                                              |
| `src/main.js`                                | Loads everything and starts the ride                                            |
| `src/ride/`                                  | Driving, cameras, tracks in the snow, controls and the frame loop               |
| `src/town/`                                  | Main Street: the ground, shops, lamps and the square                            |
| `src/country/`                               | Church, covered bridge, woods and cabin                                         |
| `src/actors/`                                | Horse, carriage and people, and how the horse's legs move                       |
| `src/audio/`                                 | Carols, bells and hoofbeats                                                     |
| `src/scene/`                                 | Sky, moon, baked light, reflections and the final image finish                  |
| `src/materials/`                             | Surfaces: snow, brick, wood and lit windows                                     |
| `src/geometry/`, `src/effects/`, `src/core/` | Shape builders, snowfall and smoke, and shared helpers                          |
| `public/assets/`                             | Models, textures, sounds and the baked light, copied into the build as they are |
| `tools/`                                     | Development pages, listed below                                                 |
| `licenses/`                                  | License notices that must travel with the assets                                |

`npm run lint` checks the code and `npm run format` formats it. Add `?lite` to the address to see the lighter version that phones get.

## Development pages

Run `npm run dev`, then open these under the address it prints. They save straight into `public/assets/`.

| Page                 | What it does                                                                       |
| -------------------- | ---------------------------------------------------------------------------------- |
| `/tools/light.html`  | Saves the scene for the light bake, see below                                      |
| `/tools/gait.html`   | Shows one stride of the horse from the side and measures foot slip. Saves nothing. |
| `/tools/assets.html` | Rebuilds the people, props, textures and sounds from the original downloads        |

The original downloads go in `assets-raw/`, which is not committed because of its size. [ASSETS.md](ASSETS.md) lists every file and where to get it. You only need them to rebuild the assets, not to run or change the ride.

## Blender

Three parts of the ride are prepared in [Blender](https://www.blender.org) (5.3 or later, with `blender` on your path). Playing or changing the ride does not need it, because the results are committed.

- **Light:** after moving buildings, lamps or trees, open `/tools/light.html`, save the scene, and run `npm run bake`. It takes about three minutes on an Apple graphics chip. For a quick, grainy preview run `npm run bake -- -- 64`.
- **Horse:** `npm run horse` turns the original sculpture into the horse in the ride: fewer triangles, detail baked into textures, and a skeleton. The gait in `src/actors/` moves that skeleton.
- **Clothes:** `npm run clothes` cuts coats, gowns and capes to fit each person, drapes them with a cloth simulation, and saves them to be worn on the same skeleton. Everyone together takes about 20 minutes; name people to redo only those, as in `npm run clothes -- -- Male_Adult_05`. The `WARDROBE` list in `tools/clothes/drape.py` says who wears what.

## Credits

[ASSETS.md](ASSETS.md) lists the sources and licenses of the models, textures and recordings. The horse is based on "Realistic Heavy Draft Horse - Feathered Legs" by Pigcraft (CC BY 4.0). The people are from Microsoft Rocketbox (MIT). One hoof recording is by YleArkisto (CC BY 4.0). Keep the Credits dialog in the page if you share a copy.
