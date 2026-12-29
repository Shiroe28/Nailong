import { useCallback, useEffect, useRef, useState } from 'react';
import { createEngine } from './scene/engine';
import { createAudio } from './audio';
import Poster from './components/Poster';

const START_STATS = { points: 30_000_000, giggle: 0, dance: 0, milk: 0 };

const POPS = {
  giggle: ['hehe~', 'tee-hee!'],
  shy: ['so shy…', '>///<'],
  music: ['♪♫'],
  wiggle: ['wiggle wiggle~'],
  spin: ['spin!'],
  tada: ["I'm Nailong!!"],
  milk: ['milk!!', 'yummy~'],
  splash: ['splish!'],
};

const REWARD = {
  giggle: () => (1 + Math.floor(Math.random() * 40)) * 100_000,
  shy: () => 1_000_000,
  milk: () => 12_000_000,
  tada: () => 150_000_000,
};

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

/** Saved numbers, with the starting value for each one that is missing or broken. */
function readStats() {
  const saved = read('nailong-stats', null);
  return Object.fromEntries(
    Object.entries(START_STATS).map(([key, start]) => [key, Number.isFinite(saved?.[key]) ? saved[key] : start]),
  );
}
const readTheme = () => (read('nailong-theme', 'night') === 'day' ? 'day' : 'night');

export default function App() {
  const stageRef = useRef(null);
  const skyRef = useRef(null);
  const seaRef = useRef(null);
  const engineRef = useRef(null);
  const audioRef = useRef(null);
  if (!audioRef.current) audioRef.current = createAudio();

  const [theme, setTheme] = useState(readTheme);
  const [sound, setSound] = useState(() => read('nailong-sound', true));
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [portrait, setPortrait] = useState(null);
  const [stats, setStats] = useState(readStats);
  const [bump, setBump] = useState(null);
  const [pops, setPops] = useState([]);
  // Small screens have little room, so there it starts folded.
  const [guideOpen] = useState(() => !window.matchMedia('(max-width: 640px), (max-height: 550px)').matches);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#2f7fd6' : '#070b24');
    write('nailong-theme', theme);
    engineRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => { write('nailong-stats', stats); }, [stats]);
  useEffect(() => { write('nailong-sound', sound); }, [sound]);

  // Browsers only allow audio after a click or key press, so sound that is on starts with the
  // first one. Capture phase, so it's running before that same click makes him giggle.
  const soundRef = useRef(sound);
  soundRef.current = sound;
  useEffect(() => {
    const unlock = e => {
      if (e.type === 'keydown' && e.key.toLowerCase() === 'm') return; // M toggles it itself
      if (soundRef.current && !audioRef.current.enabled) audioRef.current.setEnabled(true);
      off();
    };
    const off = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return off;
  }, []);

  const addPop = useCallback((type, at) => {
    const def = POPS[type];
    if (!def || !at) return;
    const id = Math.random().toString(36).slice(2);
    const text = def[(Math.random() * def.length) | 0];
    const rot = type === 'tada' ? -6 : (Math.random() * 24 - 12);
    setPops(p => [...p.slice(-10), { id, text, kind: type, x: at.x, y: at.y, rot }]);
    window.setTimeout(() => setPops(p => p.filter(q => q.id !== id)), type === 'tada' ? 1700 : 1400);
  }, []);

  const reward = useCallback((type) => {
    const amount = REWARD[type]?.();
    if (!amount) return;
    setStats(c => ({
      ...c,
      points: c.points + amount,
      giggle: c.giggle + (type === 'giggle' ? 1 : 0),
      dance: c.dance + (type === 'tada' ? 1 : 0),
      milk: c.milk + (type === 'milk' ? 1 : 0),
    }));
    setBump({ amount, id: Date.now() });
  }, []);

  // the scene
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const engine = createEngine({
      sky: skyRef.current,
      sea: seaRef.current,
      root: stageRef.current,
      reduced,
      theme: readTheme(),
      onEvent(type, at) {
        if (type === 'ready') {
          setReady(true);
          setPortrait(engine.portrait());
          return;
        }
        if (type === 'failed') {
          setFailed(true);
          return;
        }
        audioRef.current.play(type);
        addPop(type, at);
        reward(type);
        if (type === 'tada' && !reduced) {
          const el = stageRef.current?.querySelector('.world');
          if (el) {
            el.classList.remove('is-shaking');
            void el.offsetWidth;          // restart the animation
            el.classList.add('is-shaking');
          }
        }
      },
    });
    engineRef.current = engine;
    return () => engine.destroy();
  }, [addPop, reward]);

  // keyboard
  useEffect(() => {
    const onKey = e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const eng = engineRef.current;
      if (k === 'l') eng?.giggle();
      else if (k === 'd' || k === 'g') eng?.dance();
      else if (k === 'f') eng?.feed();
      else if (k === 't') setTheme(t => (t === 'day' ? 'night' : 'day'));
      else if (k === 'm') toggleSound();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function toggleSound() {
    audioRef.current.setEnabled(!sound);
    setSound(!sound);
  }

  const night = theme !== 'day';

  return (
    <main ref={stageRef} className={'stage' + (ready ? ' is-ready' : '')}>
      <div className="world" onAnimationEnd={e => e.currentTarget.classList.remove('is-shaking')}>
        <canvas ref={skyRef} className="layer" aria-hidden="true" />
        <div className="wordmark" aria-hidden="true">
          <span className="wordmark__text" data-text="NAILONG">NAILONG</span>
        </div>
        <canvas
          ref={seaRef}
          className="layer layer--sea"
          role="img"
          aria-label="Nailong in a little boat. Tap him to giggle (L), linger to make him shy, tap his belly or swipe across him to dance (D or G), and tap the bottle for milk (F)."
        />
      </div>

      <div className="ui">
        <header className="brand">
          <h1 className="brand__title">
            Nailong
          </h1>
        </header>

        <div className="controls">
          <button
            type="button"
            className="chip-btn"
            onClick={() => setTheme(t => (t === 'day' ? 'night' : 'day'))}
            aria-label={night ? 'Switch to a sunny day (T)' : 'Switch to a moonlit night (T)'}
            title={night ? 'Daytime (T)' : 'Night-time (T)'}
          >
            {night ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            type="button"
            className={'chip-btn' + (sound ? ' is-on' : '')}
            onClick={toggleSound}
            aria-pressed={sound}
            aria-label={sound ? 'Mute sound (M)' : 'Turn sound on (M)'}
            title={sound ? 'Sound on (M)' : 'Sound off (M)'}
          >
            {sound ? <SoundIcon /> : <MuteIcon />}
          </button>
          <button
            type="button"
            className="chip-btn chip-btn--dance"
            onClick={() => engineRef.current?.dance()}
            aria-label="Make Nailong dance (D or G)"
            title="Wiggle dance (D or G)"
            disabled={!ready}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <path d="M8 5l13-3v14a4 3 0 1 1-2-2.6V7L10 9v10a4 3 0 1 1-2-2.6Z" />
            </svg>
          </button>
        </div>

        <Poster
          stats={stats}
          bump={bump}
          portrait={portrait}
          onReset={() => {
            if (window.confirm('Reset your cuteness points and stats? This cannot be undone.')) setStats(START_STATS);
          }}
        />

        <p className="vertical" aria-hidden="true">I&rsquo;m Nailong</p>

        <details className="guide" open={guideOpen}>
          <summary>How to play</summary>
          <ul className="guide__touch">
            <li><span>Tap Nailong</span><b>Giggle</b></li>
            <li><span>Tap his belly</span><b>Dance</b></li>
            <li><span>Tap the bottle</span><b>Milk</b></li>
            <li className="guide__tip">Touch the sea to sail the boat there.</li>
          </ul>
          <ul className="guide__keys">
            <li><span>Click Nailong</span><kbd>L</kbd></li>
            <li><span>Dance</span><kbd>D</kbd></li>
            <li><span>Milk bottle</span><kbd>F</kbd></li>
            <li><span>Day / night</span><kbd>T</kbd></li>
            <li><span>Sound on / off</span><kbd>M</kbd></li>
            <li className="guide__tip">Hover on him to make him shy. Move the cursor to sail the boat.</li>
          </ul>
        </details>

        {failed && (
          <div className="failed" role="alert">
            <p>Nailong could not get to his boat. Check your connection and try again.</p>
            <button type="button" onClick={() => window.location.reload()}>Try again</button>
          </div>
        )}

        <div className="pops" aria-live="polite">
          {pops.map(p => (
            <span
              key={p.id}
              className={'pop pop--' + p.kind}
              style={{ left: p.x, top: p.y, '--rot': p.rot + 'deg' }}
            >
              {p.text}
            </span>
          ))}
        </div>

      </div>
    </main>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </svg>
  );
}
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}
function SoundIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}
function MuteIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  );
}
