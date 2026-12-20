/*
  Nailong pose controller.

  There is a single picture of him, so every reaction is motion, not frames: this module
  turns the current mode and time into a pose (lean, squash, hop, flip, blush) and the
  engine draws the picture with it. Cheap per frame, and the picture is only resampled once.

  pose: { lean (rad, + = toward screen-right), shift (plate px), lift (plate px, up),
          sx, sy (scale; sx < 0 draws him mirrored), grow, blush (0..1),
          pic: which picture to show: 'base' | 'happy' (eyes ^^) | 'drink' (bottle in hand) }
*/

const TAU = Math.PI * 2;
const ease = t => t * t * (3 - 2 * t);
const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);

// the dance, in seconds: hop in, wiggle, card-flip spin, wiggle, ta-da, settle
const D = { hop: 0.3, wiggle: 2.2, spin: 2.9, wiggle2: 3.3, tada: 3.75, end: 4.4 };
const CUES = [[0, 'music'], [0.45, 'wiggle'], [D.wiggle, 'spin'], [D.wiggle2, 'tada']];

export function createNailong(emit) {
  const st = {
    mode: 'idle',           // idle | shy | giggle | dance | drink
    t: 0,                   // time in the current mode
    time: 0,
    giggleLeft: 0,
    cue: 0,
    blush: 0,               // eased toward the mode's target
    gulpAt: -9,
    blinkAt: 3,
  };
  const pose = { lean: 0, shift: 0, lift: 0, sx: 1, sy: 1, grow: 1, blush: 0, pic: 'base' };

  function enter(mode) {
    st.mode = mode;
    st.t = 0;
    st.cue = 0;
  }

  const api = {
    get mode() { return st.mode; },
    pose,

    giggle() {
      if (st.mode === 'dance' || st.mode === 'drink') return false;
      if (st.mode === 'giggle') {
        st.giggleLeft = Math.min(st.giggleLeft + 0.9, 2.7);   // clicking again keeps him going
        return true;
      }
      enter('giggle');
      st.giggleLeft = 0.9;
      return true;
    },

    dance() {
      if (st.mode === 'dance' || st.mode === 'drink') return false;
      enter('dance');
      return true;
    },

    /** the bottle is at his mouth: he holds still, sips, and goes pink */
    drink(on) {
      if (on) enter('drink');
      else if (st.mode === 'drink') enter('idle');
    },
    /** one swallow: a little squish */
    gulp() { st.gulpAt = st.time; },

    /** hovering on him long enough: he goes shy */
    shy(on) {
      if (on && st.mode === 'idle') {
        enter('shy');
        emit('shy');
      } else if (!on && st.mode === 'shy') {
        enter('idle');
      }
    },

    /** u: -1 (cursor far left) .. 1 (far right), already smoothed by the engine */
    update(dt, u) {
      st.time += dt;
      st.t += dt;
      const t = st.t;
      let lean = u * 0.09, shift = u * 18, lift = 0, sx = 1, sy = 1, grow = 1, blush = 0, pic = 'base';
      // a happy squint every few seconds while idle (his only way to blink)
      if (st.mode === 'idle' && st.time >= st.blinkAt) {
        if (st.time >= st.blinkAt + 0.32) st.blinkAt = st.time + 4 + Math.random() * 4;
        else pic = 'happy';
      }
      // breathing, always underneath
      const br = Math.sin(st.time * 1.7) * 0.012;
      sx -= br; sy += br;

      if (st.mode === 'drink') {
        const g = Math.exp(-(st.time - st.gulpAt) * 7);
        lean = 0.03; shift = 0;
        lift = 6 + 10 * g;
        sx += 0.035 * g; sy -= 0.05 * g;
        blush = 0.7;
        pic = 'drink';
      } else if (st.mode === 'shy') {
        lean = -0.07 + Math.sin(t * 2.2) * 0.02;
        shift = -10;
        blush = 1;
        pic = 'happy';
      } else if (st.mode === 'giggle') {
        const up = Math.abs(Math.sin(t * Math.PI * 4.4));
        lift = 24 * up;
        sx += 0.05 - 0.09 * up; sy -= 0.05 - 0.09 * up;
        lean += Math.sin(t * Math.PI * 2.2) * 0.05;
        blush = 0.35;
        pic = 'happy';
        if (t >= st.giggleLeft) enter('idle');
      } else if (st.mode === 'dance') {
        while (st.cue < CUES.length && t >= CUES[st.cue][0]) emit(CUES[st.cue++][1]);
        lean = shift = 0;
        if (t < D.hop) {
          lift = 30 * Math.sin((t / D.hop) * Math.PI);
        } else if (t < D.wiggle) {
          const k = (t - D.hop) * TAU * 1.05;
          lean = Math.sin(k) * 0.16;
          shift = Math.sin(k) * 26;
          lift = 14 * Math.abs(Math.sin(k * 2));
          blush = 0.25;
        } else if (t < D.spin) {
          const k = (t - D.wiggle) / (D.spin - D.wiggle);
          sx = Math.cos(k * TAU);
          if (Math.abs(sx) < 0.06) sx = 0.06 * Math.sign(sx || 1);
          lift = 34 * Math.sin(k * Math.PI);
        } else if (t < D.wiggle2) {
          const k = (t - D.spin) * TAU * 1.25;
          lean = Math.sin(k) * 0.1;
          shift = Math.sin(k) * 16;
          blush = 0.4;
        } else if (t < D.tada) {
          const k = ease(clamp01((t - D.wiggle2) / 0.15));
          grow = 1 + 0.08 * k;
          lift = 26 * k;
          sx = 1 - 0.03 * k; sy = 1 + 0.05 * k;
          blush = 0.8;
          pic = 'happy';
        } else if (t < D.end) {
          const k = ease((t - D.tada) / (D.end - D.tada));
          grow = 1.08 - 0.08 * k;
          lift = 26 * (1 - k);
          blush = 0.8 * (1 - k);
        } else {
          enter('idle');
        }
      }

      // ease toward the target pose so mode changes never snap
      const a = 1 - Math.exp(-dt * (st.mode === 'dance' ? 30 : 14));
      pose.lean += (lean - pose.lean) * a;
      pose.shift += (shift - pose.shift) * a;
      pose.lift += (lift - pose.lift) * a;
      pose.sx = st.mode === 'dance' && t >= D.wiggle && t < D.spin ? sx : pose.sx + (sx - pose.sx) * a;
      pose.sy += (sy - pose.sy) * a;
      pose.grow += (grow - pose.grow) * a;
      pose.blush += (blush - pose.blush) * (1 - Math.exp(-dt * 5));
      pose.pic = pic;
    },
  };
  return api;
}
