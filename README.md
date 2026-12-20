# 奶龙 · Nailong

A single-screen React (Vite) toy. Nailong, the round yellow baby dino, bobs in a little wooden
boat on a moonlit sea. He watches your cursor, goes shy if you hover on him, giggles when you
click, drinks his milk, and breaks into his famous wiggle dance with a full spin and a
**我是奶龙!!** finale. The scene is a moonlit night by default, with a sunny day mode.

![Nailong at night](docs/night.webp)

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (relative paths, works on any GitHub Pages sub-path)
```

## What you can do

| Action | Result |
| --- | --- |
| Move the cursor | The boat sails after it, rocking into the turn with a foam wake. His head and body turn through 4 rendered steps each way to look at the cursor |
| Hover on him ~1 s | He goes shy: cheeks flush pink, eyes squeeze shut, hands fidget at his belly (害羞…) |
| Click him / `L` | Giggle (嘿嘿~). Clicking again during a giggle keeps him giggling |
| Click his belly / fast swipe / `D` / `G` / ♫ button | **The dance**: arms out, music notes rise, the wiggle (扭扭~), a full 360° spin (转圈圈!), then the arms-up finale **我是奶龙!!** with focus lines, screen shake and a burst of hearts |
| Click the milk bottle / `F` | He drinks it (奶!! 好喝~), with milk droplets. The bottle comes back after 7 s |
| Click the sea | Splash ring and droplets |
| Click the sky | Sparkles, plus a shooting star at night |
| `T` / ☀☾ | Smooth night ↔ day transition |
| `M` / 🔈 | Generated WebAudio: waves, bubbly giggles, a music-box melody for the dance, squeaky-toy boops, a ta-da chime, gulps. Off by default |
| Leave it alone 40 s | He starts dancing by himself |

The **cuteness card** (最可爱 / CUTEST) shows a portrait taken from the live sprite. Every
reaction adds ♥ cuteness points with a rolling counter, saved in `localStorage` (↺ resets it).

| Dance | Daytime |
| --- | --- |
| ![The dance](docs/dance.webp) | ![Daytime](docs/day.webp) |

## How he's made: a procedural Blender character

There is no hand-drawn art and no `.blend` file. `tools/nailong/render_nailong.py` builds him
from code in Blender and renders every sprite frame:

* **Body**: one metaball (bean-shaped head, cheek jowls, pear body, capsule arms), so all the
  parts melt into each other like a soft vinyl toy. The skin uses subsurface scattering plus a
  little sheen.
* **Face**: features are placed by ray-casting onto the evaluated metaball surface in the rest
  pose, then parented to a head pivot so they ride along when he turns. The eyes are glossy
  spheres with the iris and pupil painted in the shader, plus catch-lights. Hemisphere eyelids
  rotate down to blink, and curve "lash lines" give the closed and happy ^^ eyes. There are four
  mouths: smile, pout, open, and big grin with a tongue.
* **Belly and blush**: masks in the skin shader, measured in the space of small empties, so
  they stay glued to the body in any pose. The blush is a single value per frame.
* **Rig**: a whole-body pivot (turn, sway, squash, bounce, spin), a head pivot (turn, tilt, nod),
  and per-arm raise/forward angles. Each frame is just a dict of those values.
* **Camera**: orthographic and aligned with the site's 1280×720 "plate" (plate x = 640 + X·100,
  plate y = 720 − Z·100), so every render drops straight into the boat. Lighting: warm key,
  cool fill, a strong rim from behind, and warm bounce from below. At night the engine dims
  and desaturates him slightly to sit in the moonlight.

| Frames | Use |
| --- | --- |
| `f00` | front |
| `r1`–`r4`, `l1`–`l4` | head and body turning toward screen-right / screen-left |
| `b1` `b2` | blink (half, closed) |
| `s1`–`s3` | shy |
| `g00`–`g11` | giggle (`g04`–`g11` loop) |
| `d00`–`d27` | dance: arms out → wiggle → 360° spin → wiggle (dance sheet, loaded lazily) |
| `t00` | 我是奶龙!! finale |
| `n00`–`n05` | grin, settling back to idle |

The sequences and the dance's sound and effect cues (`music`, `wiggle`, `spin`) live in
`public/frames/nailong.json`. The controller (`src/scene/nailong.js`) reads them from there,
so no frame ids are hard-coded.

### Re-rendering

```bash
# Blender 5.x on PATH (Cycles; uses an OptiX/CUDA GPU if there is one). ~30 s/frame on a GTX 1650 Ti
npm run render                     # -> _render/<id>.png + frames.json (61 frames)
npm run frames                     # needs Python + Pillow -> public/frames/nailong-*.webp + nailong.json

# quick look while tweaking: EEVEE, low-res, a few frames
blender -b --factory-startup -P tools/nailong/render_nailong.py -- \
  --out _preview --scale 0.5 --engine eevee --samples 16 --only f00,g06,d10,t00
```

`pack_frames.py` crops off everything below the boat's gunwale, trims each frame, and shelf-packs
them into a base sheet and a dance sheet, at full and half resolution (the half sheets are used on
small or low-DPR screens).

`prefers-reduced-motion` freezes the ambient motion (bobbing, drifting, twinkling, particles,
shake, focus lines). Reactions still play when you trigger them.
