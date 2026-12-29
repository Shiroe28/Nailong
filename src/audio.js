/* Tiny WebAudio synth - every sound is generated, nothing to download. On by default; it starts with the first click or key press. */
export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let ambient = null;
  let on = false;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    // The waves would go on in a tab nobody looks at.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend();
      else if (on) ctx.resume();
    });
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  const now = () => ctx.currentTime;

  function noise() {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    return s;
  }

  function envelope(param, t, attack, peak, decay) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function tone(type, f0, f1, t, dur, vol) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    envelope(g.gain, t, 0.01, vol, dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  function hiss(t, dur, type, freq, q, vol, freqEnd) {
    const s = noise();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    envelope(g.gain, t, Math.min(0.02, dur / 4), vol, dur);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  function startAmbient() {
    const s = noise();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    const g = ctx.createGain();
    g.gain.value = 0.045;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const depth = ctx.createGain();
    depth.gain.value = 0.035;
    lfo.connect(depth).connect(g.gain);
    s.connect(lp).connect(g).connect(master);
    s.start();
    lfo.start();
    ambient = { s, lfo };
  }

  const sounds = {
    giggle() {
      const t = now();
      [750, 940, 830, 1080].forEach((f, i) => {
        tone('sine', f, f * 1.7, t + i * 0.1, 0.14, 0.16);
        tone('triangle', f * 1.4, f, t + i * 0.1 + 0.045, 0.09, 0.05);
      });
    },
    shy() {
      const t = now();
      tone('sine', 660, 990, t, 0.25, 0.08);
      tone('sine', 990, 1320, t + 0.12, 0.25, 0.05);
    },
    music() {
      const t = now();
      // C major pentatonic, with a short glassy overtone on each strike.
      [523, 659, 784, 880, 784, 659, 587, 659, 784, 1047].forEach((f, i) => {
        const at = t + i * 0.175;
        tone('sine', f, f, at, 0.48, 0.17);
        tone('sine', f * 3, f * 3, at, 0.15, 0.035);
      });
    },
    wiggle() {
      tone('triangle', 540, 1350, now(), 0.16, 0.13);
      tone('sine', 950, 490, now() + 0.09, 0.16, 0.14);
    },
    spin() {
      tone('sine', 460, 1620, now(), 0.24, 0.18);
      tone('triangle', 1200, 620, now() + 0.13, 0.2, 0.1);
    },
    tada() {
      const t = now();
      tone('sine', 125, 45, t, 0.38, 0.35);
      [523, 659, 784, 1047].forEach((f, i) => {
        tone('triangle', f, f, t + i * 0.055, 0.8, 0.13);
      });
    },
    milk() {
      const t = now();
      for (const at of [t, t + 0.24]) {
        tone('sine', 210, 570, at, 0.14, 0.28);
        tone('sine', 430, 130, at + 0.065, 0.22, 0.22);
        hiss(at, 0.13, 'lowpass', 750, 2, 0.12);
      }
    },
    gulp() {
      const t = now();
      tone('sine', 230, 520, t, 0.12, 0.22);
      tone('sine', 400, 140, t + 0.06, 0.18, 0.18);
      hiss(t, 0.1, 'lowpass', 700, 2, 0.08);
    },
    splash() {
      hiss(now(), 0.35, 'bandpass', 1400, 0.8, 0.3, 500);
    },
    star() {
      const t = now();
      tone('sine', 1760, 1760, t, 0.3, 0.05);
      tone('sine', 2637, 2637, t + 0.06, 0.35, 0.04);
    },
  };

  return {
    get enabled() { return on; },
    setEnabled(v) {
      on = v;
      if (v) {
        init();
        ctx.resume();
        master.gain.value = 0.55;
        if (!ambient) startAmbient();
      } else if (ambient) {
        master.gain.value = 0;
        ambient.s.stop();
        ambient.lfo.stop();
        ambient = null;
      }
    },
    play(name) {
      if (!on || !ctx || !sounds[name]) return;
      sounds[name]();
    },
  };
}
