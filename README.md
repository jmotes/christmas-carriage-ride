# Main Street at Dusk

A 3D horse-and-carriage ride through a snowy 1890s town on Christmas Eve: past the lit shop windows and the carolers, by the old church, over the covered bridge and through the woods to the cabin. Built with three.js.

**Play it:** https://claude.ai/artifact/STDfJft4NooTGWpnFjgdXS

## Run it locally

There is nothing to install or build. You need Python 3 and an internet connection, because three.js loads from a CDN.

```bash
python3 tools/serve.py
```

Then open http://localhost:8123/site/

| Key | Action |
|---|---|
| W / S | Giddy up / whoa |
| A / D | Steer |
| Space | Bells |
| C | Change view |
| Drag | Look around |

## What's where

| Path | What it holds |
|---|---|
| `site/` | Everything the page needs |
| `site/index.html` | Start screen, controls and credits |
| `site/ride.js` | Driving, camera and the main loop |
| `site/street.js` | The town |
| `site/country.js` | Bridge, woods and cabin |
| `site/actors.js` | Horse, carriage and people |
| `site/gait.js` | How the horse's legs move at each speed |
| `site/audio.js` | Carols, bells and hoofbeats |
| `site/scene.js` | Sky, moon, baked light and final image finish |
| `site/kit.js` | Shared materials and shape builders |
| `site/dev.html` | Development page that bakes the lighting into `light.json` |
| `tools/` | Local server and the scripts that prepare the assets |
| `licenses/` | License notices that must travel with the assets |
| `v1-original/` | The first version |

## Publishing

`site/` is plain static files with relative paths, so any static host can serve it. Leave out `dev.html`, which is only for development. Pushing to this repo does not update the link above.

## Rebuilding the assets

The scripts in `tools/` read the original downloads from `assets-raw/`, which is not committed because of its size. To rebuild, download the files listed in [ASSETS.md](ASSETS.md) into that folder first. You don't need them to run or edit the ride.

## Credits

[ASSETS.md](ASSETS.md) lists the sources and licenses of the models, textures and recordings. The horse and people are from Microsoft Rocketbox (MIT). One hoof recording is by YleArkisto (CC BY 4.0). Keep the Credits dialog in the page if you share a copy.
