# Nailong

<p align="center">
  <a href="https://shiroe28.github.io/Nailong/">
    <img src="docs/promo.webp" width="720" alt="Nailong sails in, waves hi, drinks his milk, dances and hugs a heart">
  </a>
</p>

<p align="center">
  <a href="https://shiroe28.github.io/Nailong/">
    <img src="docs/play-button.png" width="420" alt="Play with Nailong">
  </a>
</p>

<p align="center"><sub>15-second promo made with Remotion · <a href="docs/nailong-promo.mp4">full-quality MP4</a></sub></p>

A single-screen React (Vite) toy. Nailong, the round yellow baby dino, bobs in a little wooden
boat on a moonlit sea. He sits in the boat, leans toward your cursor, goes shy if you hover on him, giggles when
you click, drinks his milk, and breaks into his famous wiggle dance with a spin and an
**"I'm Nailong!!"** finale. The scene is a moonlit night by default, with a sunny day mode.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (relative paths, works on any GitHub Pages sub-path)
```

## What you can do

| Action | Result |
| --- | --- |
| Move the cursor | The boat sails after it, rocking into the turn with a foam wake. He leans toward the cursor |
| Hover on him ~1 s | He goes shy: his cheeks flush pink and he tips away (so shy…) |
| Click him / `L` | Giggle (hehe~), with little hops. Clicking again keeps him giggling |
| Click his belly / fast swipe / `D` / `G` / ♫ button | **The dance**: a hop, music notes rise, the wiggle, a card-flip spin, then the **I'm Nailong!!** finale with focus lines, screen shake and a burst of hearts |
| Click the milk bottle / `F` | The bottle floats up to his mouth and tips like a baby bottle. The milk drains as he gulps (a squish and pink cheeks on each one), then the empty bottle pops into milk drops and hearts (yummy~). It comes back after 7 s |
| Click the sea | Splash ring and droplets |
| Click the sky | Sparkles, plus a shooting star at night |
| `T` / ☀☾ | Smooth night ↔ day transition |
| `M` / 🔈 | Generated WebAudio: waves, bubbly giggles, a music-box melody for the dance, squeaky-toy boops, a ta-da chime, gulps. On by default; it starts with your first click or key press (browsers block sound before that) |
| Leave it alone 40 s | He starts dancing by himself |

The **DINO card** shows his face close-up. Every reaction adds ♥ cuteness points with a
rolling counter, saved in `localStorage` (↺ resets it, after asking). A small **How to play** card in the
bottom-right corner lists the keys (click its title to fold it away). On touch screens it lists what
to tap instead, and on phones it starts folded under the buttons.

![Nailong sitting in his boat on a moonlit sea](docs/hero.webp)

| Drinking his milk | Giggling |
| --- | --- |
| ![Nailong drinking from the milk bottle](docs/drink.webp) | ![Nailong giggling with closed happy eyes](docs/giggle.webp) |
| **The dance** | **Day mode** |
| ![Nailong dancing with music notes](docs/dance.webp) | ![Nailong in his boat on a sunny day](docs/day.webp) |

## How he's drawn

He is one picture: `public/nailong.webp` (813×1180), Nailong sitting with his legs out and his
hands on his belly, so he sits in the boat with his toes peeking over the rail. It was generated
at high resolution with a transparent background by Codex (`gpt-6.3-astra`, image generation),
using three frames of the real character as references. The card uses `public/nailong-face.webp`,
a close-up cropped from the same picture. There are no sprite sheets.

Two more expressions were generated the same way and aligned to the same frame:
`nailong-happy.webp` (closed happy eyes and an open smile, used for giggles, shy, blinks and the
finale) and `nailong-drink.webp` (holding the bottle and drinking). The engine cross-fades
between the three in 0.12 s, so expressions change without any jump.

Every reaction is motion, computed each frame by `src/scene/nailong.js` as a small pose
(lean, shift, hop, squash/stretch, horizontal flip, grow, blush). The engine draws the picture
once with that transform:

* **One resample**: the picture goes straight from its own pixels to the screen with
  high-quality smoothing, so it stays as sharp as the source allows.
* **Blush**: soft pink radial gradients painted over his cheeks (the expression pictures
  have their own).
* **Spin**: the horizontal scale runs through `cos`, so he flips like a card and shows his
  mirrored side halfway through.
* **Night**: a dimmed copy of the picture is made once at load and faded in with the theme.
  Nothing is filtered per frame.

The picture is drawn at about half its own size, so it stays crisp even on high-DPI screens. To
swap in another picture, replace `public/nailong.webp` and update `PIC` and `CHEEKS` at the top of
`src/scene/engine.js` (scale, head centre and cheek positions, in the picture's pixels).

Nailong and these images belong to their creators; this is a non-commercial fan toy. Earlier
versions with a procedural Blender model and multi-frame sprite atlases are in the git history.

`prefers-reduced-motion` freezes the ambient motion (bobbing, drifting, twinkling, particles,
shake, focus lines). Reactions still play when you trigger them.

## The promo video

`video/` is a separate [Remotion](https://www.remotion.dev) project that renders the 15-second
promo at the top of this page: he sails in, waves hi, drinks his milk, does the wiggle dance and
the **I'm Nailong!!** finale, then hugs a heart next to the link. It uses the same pictures as the
site plus two extra poses (waving, hugging a heart) generated by Codex (`gpt-6.3-astra`) and
aligned to the same frame, so every pose change is a short cross-fade.

```bash
cd video
npm install
npm run dev                                        # Remotion Studio, scrub and tweak the scenes
npx remotion render NailongPromo out/nailong-promo.mp4
```

The scenes live in `video/src/scenes.tsx` (sail in, hello, milk, dance, come play) and are laid
out on one timeline in `video/src/NailongPromo.tsx`. The **Play with Nailong** button above is
the `PlayButton` still (`npx remotion still PlayButton ../docs/play-button.png`).
