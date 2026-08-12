import { useEffect, useRef, useState } from 'react';
import { Game, type GameState, type Hud, type GameOverResult, type ShopOffer } from './game/engine';
import type { Upgrade } from './game/upgrades';
import { RELIC_MAP, type Relic } from './game/relics';
import { loadScores, saveScore, formatTime, type ScoreEntry } from './game/storage';
import { StartScreen, UpgradeScreen, PauseScreen, GameOverScreen, CoreSelectScreen, WeaponSelectScreen, RelicSelectScreen, EnchantSelectScreen, VictoryScreen } from './components/Screens';
import { sfx } from './game/sfx';

const EMPTY_HUD: Hud = {
  hp: 100,
  maxHp: 100,
  score: 0,
  wave: 0,
  combo: 0,
  comboTimer: 0,
  dashReady: 1,
  enemiesLeft: 0,
  time: 0,
  level: 1,
  overdrive: 0,
  overReady: false,
  cheat: false,
  waveMode: '常规入侵',
  objective: '',
  objectiveProgress: 0,
  objectiveFailed: false,
  rerolls: 2,
  gold: 0,
  rerollCost: 25,
  synergies: [],
  parryChain: 0,
  coreId: 'bulletstorm',
  coreName: '',
  coreIcon: '',
  coreColor: '#7ef9e0',
  coreTier: 1,
  resonance: 0,
  curse: '',
  weaponId: 'plasma_blade',
  weaponName: '',
  weaponIcon: '',
  weaponColor: '#34d399',
  weaponKind: 'melee',
  relics: [],
  bossHp: 0,
  bossMaxHp: 0,
  bossName: '',
  paths: [],
  enchantIcons: [],
  enchantLevels: {},
  enrageTier: 0,
  waveAge: 0,
  synergyLevel: 'neutral',
  synergyLabel: '中立',
  synergyColor: '#94a3b8',
  contextualHint: '',
};

const SoundIcon = ({ muted }: { muted: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none" />
    {muted ? (
      <>
        <line x1="15" y1="9" x2="21" y2="15" />
        <line x1="21" y1="9" x2="15" y2="15" />
      </>
    ) : (
      <>
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      </>
    )}
  </svg>
);

const GearIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4a1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);

  const [state, setState] = useState<GameState>('menu');
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [upgrades, setUpgrades] = useState<Upgrade[]>([]);
  const [shop, setShop] = useState<ShopOffer[]>([]);
  const [relicOffers, setRelicOffers] = useState<Relic[]>([]);
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [result, setResult] = useState<GameOverResult | null>(null);
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [highlight, setHighlight] = useState<number | undefined>(undefined);
  const [isRecord, setIsRecord] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);
  const [cheat, setCheat] = useState(false);
  const [pendingCore, setPendingCore] = useState('bulletstorm');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shakeOn, setShakeOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    setScores(loadScores());
    setIsTouch(
      typeof window !== 'undefined' &&
        ('ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches),
    );
    try {
      const s = localStorage.getItem('neon-settings');
      if (s) {
        const p = JSON.parse(s);
        setShakeOn(p.shake ?? true);
        setHapticsOn(p.haptics ?? true);
        setReduceMotion(p.reduceMotion ?? false);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem('neon-settings', JSON.stringify({ shake: shakeOn, haptics: hapticsOn, reduceMotion })); } catch {}
    gameRef.current?.setShake(shakeOn);
    gameRef.current?.setHaptics(hapticsOn);
    gameRef.current?.setReduceMotion(reduceMotion);
  }, [shakeOn, hapticsOn, reduceMotion]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const game = new Game(canvas, {
      onState: (s) => setState(s),
      onUpgrades: (u, shopOffers) => {
        setUpgrades(u);
        if (u.length) setShop(shopOffers);
        else setShop([...shopOffers]);
        setLevels({ ...game.getLevels() });
      },
      onRelicOffers: () => {
        setRelicOffers(game.getRelicOffers());
      },
      onGameOver: (r) => {
        setResult(r);
        if (r.cheated) {
          setScores(loadScores());
          setHighlight(undefined);
          setIsRecord(false);
          return;
        }
        const entry: ScoreEntry = { score: r.score, wave: r.wave, time: r.time, date: Date.now() };
        const list = saveScore(entry);
        setScores(list);
        setHighlight(entry.date);
        setIsRecord(list[0]?.date === entry.date);
      },
    });
    gameRef.current = game;
    game.setShake(shakeOn);
    game.setHaptics(hapticsOn);
    game.setReduceMotion(reduceMotion);

    const ro = new ResizeObserver(() => game.resize());
    if (wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', game.resize);

    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    const hudTimer = window.setInterval(() => setHud({ ...game.hud }), 70);
    const onBlur = () => {
      if (game.state === 'playing') game.togglePause();
    };
    window.addEventListener('blur', onBlur);
    const onVis = () => {
      if (document.hidden) onBlur();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(hudTimer);
      window.removeEventListener('resize', game.resize);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      ro.disconnect();
      game.destroy();
    };
  }, []);

  const toggleCheat = () => {
    const g = gameRef.current;
    if (!g) return;
    const next = !g.cheat;
    g.setCheat(next);
    setCheat(next);
    sfx.unlock();
    sfx.upgrade();
  };

  // global hotkeys for menus + Konami code
  useEffect(() => {
    const seq = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
    let idx = 0;
    const onKey = (e: KeyboardEvent) => {
      const g = gameRef.current;
      if (!g) return;
      const k = e.key.toLowerCase();
      if (k === 'enter' && g.state === 'menu') start();
      if (k === 'enter' && (g.state === 'dying' || g.state === 'gameover')) quickRestart();
      if (g.state === 'upgrade' && ['1', '2', '3'].includes(k)) {
        const n = Number(k) - 1;
        if (upgrades[n]) g.applyUpgrade(upgrades[n].id);
      }
      if (g.state === 'upgrade' && k === 'r') g.rerollUpgrades();
      if (k === 'q' || k === 'e') g.triggerOverdrive();
      // Konami code toggles cheat mode
      if (k === seq[idx]) {
        idx++;
        if (idx === seq.length) {
          idx = 0;
          toggleCheat();
        }
      } else {
        idx = k === seq[0] ? 1 : 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upgrades]);

  // Opening the core picker is the new "start" — pick your ult, then fight.
  const start = () => {
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    gameRef.current?.openCoreSelect();
  };

  const beginRun = (coreId: string) => {
    setPendingCore(coreId);
    gameRef.current?.openWeaponSelect();
  };

  const selectWeapon = (weaponId: string) => {
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    gameRef.current?.startRun(pendingCore, weaponId);
  };

  // Enter on death/gameover restarts instantly with the same core.
  const quickRestart = () => {
    const g = gameRef.current;
    if (!g) return;
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    g.startRun(g.hud.coreId);
  };

  const hpPct = Math.max(0, Math.min(1, hud.hp / hud.maxHp));
  const showHud = state === 'playing' || state === 'paused' || state === 'upgrade';
  const best = scores[0]?.score ?? 0;
  const beatingBest = !cheat && best > 0 && hud.score > best;

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#05050f]">
      <div ref={wrapRef} className="relative h-full w-full max-w-[1400px]">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

        {/* scanline overlay */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.07]">
          <div className="anim-scan h-1/3 w-full bg-gradient-to-b from-transparent via-cyan-200 to-transparent" />
        </div>

        {/* HUD */}
        {showHud && (
          <div className="pointer-events-none absolute inset-0 p-2 sm:p-4 safe-pt safe-pb safe-pl safe-pr">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="flex flex-col gap-2">
                <div className="rounded-xl border border-cyan-300/20 bg-[#0b0b1e]/75 px-3 py-2 backdrop-blur-sm">
                  <div className="flex items-baseline gap-2">
                    <div className="font-display text-[10px] tracking-[0.3em] text-cyan-300/70 uppercase">Score</div>
                    {beatingBest && (
                      <div className="font-display anim-glow text-[10px] font-bold tracking-[0.2em] text-amber-300 uppercase">
                        新纪录!
                      </div>
                    )}
                  </div>
                  <div className="font-display text-2xl sm:text-3xl leading-none font-black tabular-nums text-white drop-shadow-[0_0_16px_rgba(126,249,224,0.5)]">
                    {hud.score.toLocaleString()}
                  </div>
                  <div className="font-display mt-0.5 text-[10px] tracking-widest text-slate-500 tabular-nums uppercase">
                    {cheat ? '开发者模式 · 不计榜' : `最佳 ${Math.max(best, hud.score).toLocaleString()}`}
                  </div>
                  <div className="font-display mt-1 inline-flex rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-xs font-black tracking-widest text-amber-300">
                    金币 {hud.gold}
                  </div>
                </div>
                <div className="w-36 sm:w-52">
                  <div className="relative h-2.5 overflow-hidden rounded-full border border-white/15 bg-black/50">
                    <div
                      className={`h-full rounded-full transition-[width] duration-150 ${
                        hpPct > 0.35
                          ? 'bg-gradient-to-r from-emerald-300 to-cyan-300'
                          : 'bg-gradient-to-r from-rose-500 to-rose-300'
                      }`}
                      style={{ width: `${hpPct * 100}%` }}
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 1px), rgba(5,5,15,0.9) calc(10% - 1px), rgba(5,5,15,0.9) 10%)',
                      }}
                    />
                  </div>
                  <div className="font-display mt-0.5 flex justify-between text-[11px] tabular-nums text-slate-400">
                    <span>
                      HP {hud.hp}/{hud.maxHp}
                    </span>
                    <span className={hud.dashReady >= 1 ? 'text-cyan-300' : hud.dashReady > 0.98 ? 'text-emerald-300' : 'text-slate-500'}>
                      DASH {hud.dashReady >= 1 ? 'READY' : hud.dashReady > 0.98 ? '+1' : `${Math.round(hud.dashReady * 100)}%`}
                    </span>
                  </div>
                  {/* overdrive meter */}
                  <div className="mt-1.5">
                    <div className="relative h-2 overflow-hidden rounded-full border border-cyan-300/25 bg-black/50">
                      <div
                        className={`h-full rounded-full transition-[width] duration-150 ${
                          hud.overReady
                            ? 'bg-gradient-to-r from-cyan-200 via-emerald-200 to-cyan-300 anim-glow'
                            : 'bg-gradient-to-r from-fuchsia-500 to-cyan-400'
                        }`}
                        style={{ width: `${hud.overdrive * 100}%` }}
                      />
                    </div>
                    <div className="font-display mt-0.5 text-[10px] tracking-[0.2em] uppercase">
                      {hud.overReady ? (
                        <span className="text-cyan-300 anim-glow">ULT 超载就绪 · 按 Q</span>
                      ) : (
                        <span className="text-slate-500">超载充能 {Math.round(hud.overdrive * 100)}%</span>
                      )}
                    </div>
                  </div>
                  {/* relics inventory grid */}
                  {hud.relics.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 max-w-[210px]">
                      {hud.relics.map((rid) => {
                        const rel = RELIC_MAP[rid];
                        if (!rel) return null;
                        return (
                          <div key={rid} className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 shadow-md" title={rel.name}>
                            <span className="text-sm" style={{ textShadow: `0 0 10px ${rel.color}` }}>{rel.icon}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {/* enchant icons */}
                  {hud.enchantIcons.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[210px]">
                      {hud.enchantIcons.map((icon, i) => (
                        <div key={i} className="flex h-7 w-7 items-center justify-center rounded-lg border border-fuchsia-300/25 bg-fuchsia-400/10 shadow-md">
                          <span className="text-sm">{icon}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="pointer-events-auto flex gap-1.5 sm:gap-2">
                  <button
                    onClick={() => setSettingsOpen(v=>!v)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 backdrop-blur-sm transition active:scale-95 ${settingsOpen ? 'border-cyan-300 bg-cyan-400/20 text-cyan-100' : 'border-cyan-300/30 bg-[#0b0b1e]/80 text-cyan-200 hover:bg-cyan-400/10'}`}
                    aria-label="settings"
                  >
                    <GearIcon />
                  </button>
                  <button
                    onClick={() => {
                      sfx.unlock();
                      const m = !muted;
                      setMuted(m);
                      sfx.setMuted(m);
                    }}
                    className="cursor-pointer rounded-lg border border-cyan-300/30 bg-[#0b0b1e]/80 px-2.5 py-2 text-cyan-200 backdrop-blur-sm transition hover:bg-cyan-400/10 active:scale-95"
                    aria-label="toggle sound"
                  >
                    <SoundIcon muted={muted} />
                  </button>
                  <button
                    onClick={() => gameRef.current?.togglePause()}
                    className="font-display cursor-pointer rounded-lg border border-cyan-300/30 bg-[#0b0b1e]/80 px-3 py-2 text-sm text-cyan-200 backdrop-blur-sm transition hover:bg-cyan-400/10 active:scale-95"
                    aria-label="pause"
                  >
                    {state === 'paused' ? '▶' : '❚❚'}
                  </button>
                </div>
                <div className="rounded-xl border border-fuchsia-300/20 bg-[#0b0b1e]/70 px-3 py-1.5 text-right backdrop-blur-sm">
                  <div className="font-display text-[10px] tracking-[0.3em] text-fuchsia-300/70 uppercase">Wave</div>
                  <div className="font-display text-2xl leading-none font-black tabular-nums text-fuchsia-200">
                    {hud.wave}
                  </div>
                  <div className="font-display text-[9px] tracking-widest text-slate-500">
                    {hud.wave <= 15 ? '目标 15 波' : '无尽模式'}
                  </div>
                </div>
                <div className="font-display rounded-lg bg-black/40 px-2 py-1 text-[11px] tabular-nums text-slate-300">
                  敌人 {hud.enemiesLeft} · {formatTime(hud.time)} · 强化 {hud.level - 1}
                </div>
                {/* core + resonance */}
                <div
                  className="flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1 backdrop-blur-sm"
                  style={{ borderColor: hud.coreColor + '55', background: hud.coreColor + '14' }}
                >
                  <span className="text-sm leading-none" style={{ color: hud.coreColor }}>{hud.coreIcon}</span>
                  <span className="font-display text-[10px] font-bold tracking-wider" style={{ color: hud.coreColor }}>
                    {hud.coreName} T{hud.coreTier}
                  </span>
                  <span className="font-display text-[10px] tabular-nums text-slate-400">共鸣 {hud.resonance}</span>
                  <span
                    className="font-display rounded px-1 py-0.5 text-[9px] font-black tracking-wider"
                    style={{ color: '#0a0a1f', background: hud.synergyColor }}
                    title="核心与武器的协同度"
                  >
                    {hud.synergyLabel}
                  </span>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-black/40">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        background: hud.coreColor,
                        boxShadow: `0 0 7px ${hud.coreColor}`,
                        width: `${hud.coreTier >= 3 ? 100 : hud.coreTier === 2 ? ((hud.resonance - 3) / 4) * 100 : (hud.resonance / 3) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                {hud.paths.length > 0 && (
                  <div className="flex max-w-56 flex-wrap justify-end gap-1">
                    {hud.paths.map((p) => (
                      <span key={p} className="font-display rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold tracking-wider text-slate-300">{p}</span>
                    ))}
                  </div>
                )}
                {hud.curse && (
                  <div className="font-display anim-glow rounded-lg border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-rose-300">
                    诅咒 · {hud.curse}
                  </div>
                )}
                {hud.enrageTier > 0 && state === 'playing' && (
                  <div className="font-display anim-glow rounded-lg border border-orange-400/50 bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-orange-300">
                    狂暴 Lv{hud.enrageTier} · 尽快清场!
                  </div>
                )}
              </div>
            </div>

            {/* Settings drawer */}
            {settingsOpen && (
              <div className="pointer-events-auto absolute right-2 top-14 sm:right-4 sm:top-16 w-64 rounded-xl border border-cyan-300/20 bg-[#0b0b1e]/95 p-3 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
                <div className="font-display mb-2 text-xs font-bold tracking-[0.2em] text-cyan-200 uppercase">设置 · Settings</div>
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
                    <span className="text-slate-300">屏幕震动</span>
                    <input type="checkbox" checked={shakeOn} onChange={e=>setShakeOn(e.target.checked)} className="accent-cyan-400" />
                  </label>
                  <label className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
                    <span className="text-slate-300">触觉反馈</span>
                    <input type="checkbox" checked={hapticsOn} onChange={e=>setHapticsOn(e.target.checked)} className="accent-cyan-400" />
                  </label>
                  <label className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
                    <span className="text-slate-300">减少动效</span>
                    <input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)} className="accent-cyan-400" />
                  </label>
                  <div className="text-[11px] leading-relaxed text-slate-500">降低粒子与震动，适合低端设备或敏感人群。设置自动保存。</div>
                </div>
              </div>
            )}

            {hud.combo > 1 && (
              <div key={hud.combo} className="anim-pop pointer-events-none absolute top-[7.5rem] left-1/2 w-40 -translate-x-1/2 text-center sm:top-24">
                <div
                  className="font-display text-4xl font-black text-amber-300 drop-shadow-[0_0_18px_rgba(252,211,77,0.8)]"
                  style={{ transform: `scale(${1 + Math.min(hud.combo, 20) * 0.02})` }}
                >
                  ×{hud.combo}
                </div>
                <div className="mx-auto mt-1 h-1 w-28 overflow-hidden rounded-full bg-black/50">
                  <div
                    className="h-full rounded-full bg-amber-300"
                    style={{ width: `${Math.max(0, (hud.comboTimer / 3.2) * 100)}%` }}
                  />
                </div>
                <div className="font-display text-[10px] tracking-[0.35em] text-amber-200/70 uppercase">Combo</div>
              </div>
            )}

            {hud.parryChain > 0 && (
              <div
                key={'parry' + hud.parryChain}
                className="anim-pop pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[7.5rem] text-center"
              >
                <div className="font-display text-2xl font-black tracking-widest text-violet-300 drop-shadow-[0_0_18px_rgba(167,139,250,0.9)] sm:text-3xl">
                  闪避 ×{hud.parryChain}
                </div>
                <div className="font-display text-[10px] tracking-[0.3em] text-violet-200/70 uppercase">
                  Parry Chain
                </div>
              </div>
            )}

            {/* top boss health bar */}
            {hud.bossHp > 0 && (
              <div className="pointer-events-none absolute left-1/2 top-4 w-full max-w-[320px] -translate-x-1/2 px-4 sm:max-w-md">
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-2 text-center backdrop-blur-sm shadow-[0_0_24px_rgba(239,68,68,0.25)]">
                  <div className="font-display flex items-center justify-between text-xs font-black tracking-widest text-rose-400 uppercase">
                    <span className="anim-glow">⚠️ BOSS DETECTED</span>
                    <span className="tabular-nums">{hud.bossHp} / {hud.bossMaxHp}</span>
                  </div>
                  <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-black/55 border border-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-600 via-pink-500 to-rose-400 transition-[width] duration-75"
                      style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }}
                    />
                  </div>
                  <div className="font-display mt-0.5 text-[10px] tracking-widest text-slate-400 uppercase">{hud.bossName}</div>
                </div>
              </div>
            )}

            {state === 'playing' && (
              <div className={`pointer-events-none absolute left-1/2 w-44 -translate-x-1/2 text-center sm:w-56 ${hud.bossHp > 0 ? 'top-[5.5rem] sm:top-24' : 'top-[4.2rem] sm:top-3'}`}>
                <div className="font-display text-[11px] sm:text-xs font-bold tracking-[0.24em] text-fuchsia-200 uppercase drop-shadow-[0_0_10px_rgba(232,121,249,0.55)]">
                  {hud.waveMode}
                </div>
                <div className={`mt-1 text-[10px] tracking-wider ${hud.objectiveFailed ? 'text-rose-400' : 'text-slate-300'}`}>
                  挑战 · {hud.objective}
                </div>
                <div className="mx-auto mt-1 h-1 w-32 overflow-hidden rounded-full bg-black/55">
                  <div
                    className={`h-full rounded-full transition-[width] ${hud.objectiveFailed ? 'bg-rose-500' : 'bg-gradient-to-r from-fuchsia-400 to-cyan-300'}`}
                    style={{ width: `${hud.objectiveProgress * 100}%` }}
                  />
                </div>
                {hud.synergies.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                    {hud.synergies.slice(0, 3).map((s) => (
                      <span key={s} className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold tracking-wider text-amber-200">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {state === 'playing' && hud.wave === 1 && hud.time < 4.5 && (
              <div className="anim-tutorial pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-cyan-300/25 bg-[#09091b]/85 px-4 py-2 text-center backdrop-blur-sm">
                <div className="font-display text-xs font-bold tracking-widest text-cyan-100">
                  移动即自动开火 · 空格冲刺 · Q 超载 · J 主动挥砍
                </div>
                <div className="mt-0.5 text-[10px] tracking-widest text-cyan-200/60">完美时机冲刺可触发时隙反射</div>
              </div>
            )}

            {state === 'playing' && hud.contextualHint && !(hud.wave === 1 && hud.time < 4.5) && (
              <div className="anim-pop pointer-events-none absolute bottom-24 left-1/2 max-w-[88vw] -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#110e06]/88 px-4 py-2 text-center backdrop-blur-sm sm:bottom-8">
                <div className="font-display text-xs font-black tracking-wider text-amber-200">
                  {hud.contextualHint}
                </div>
              </div>
            )}

            {cheat && (
              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-16 sm:translate-y-0 sm:bottom-3 sm:top-auto">
                <div className="font-display anim-glow rounded-full border border-amber-300/60 bg-amber-400/15 px-3 py-1 text-[11px] font-bold tracking-[0.25em] text-amber-300 uppercase">
                  ★ 开发者模式 CHEAT ★
                </div>
              </div>
            )}

            {isTouch && state === 'playing' && (
              <>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    sfx.unlock();
                    gameRef.current?.triggerDash();
                  }}
                  style={{
                    right: 'calc(1rem + env(safe-area-inset-right, 0px))',
                    bottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))'
                  }}
                  className={`pointer-events-auto absolute h-20 w-20 sm:h-24 sm:w-24 rounded-full border-2 font-display text-sm font-bold tracking-widest uppercase transition active:scale-90 ${
                    hud.dashReady >= 1
                      ? 'border-cyan-300/70 bg-cyan-400/20 text-cyan-100 shadow-[0_0_30px_-6px_rgba(126,249,224,0.9)]'
                      : 'border-white/15 bg-white/5 text-slate-500'
                  }`}
                >
                  冲刺
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    sfx.unlock();
                    gameRef.current?.triggerOverdrive();
                  }}
                  style={{
                    right: 'calc(7rem + env(safe-area-inset-right, 0px))',
                    bottom: 'calc(3.5rem + env(safe-area-inset-bottom, 0px))'
                  }}
                  className={`pointer-events-auto absolute h-14 w-14 sm:h-16 sm:w-16 rounded-full border-2 font-display text-xs font-bold tracking-widest uppercase transition active:scale-90 ${
                    hud.overReady
                      ? 'border-emerald-200/80 bg-emerald-300/25 text-white shadow-[0_0_30px_-4px_rgba(126,249,224,1)] anim-glow'
                      : 'border-white/15 bg-white/5 text-slate-600'
                  }`}
                >
                  超载
                </button>
                {hud.weaponKind === 'melee' && (
                  <button
                    onPointerDown={(e) => {
                      e.preventDefault();
                      sfx.unlock();
                      gameRef.current?.triggerAttack();
                    }}
                    style={{
                      right: 'calc(1.5rem + env(safe-area-inset-right, 0px))',
                      bottom: 'calc(8.5rem + env(safe-area-inset-bottom, 0px))'
                    }}
                    className="pointer-events-auto absolute h-14 w-14 sm:h-16 sm:w-16 rounded-full border-2 border-emerald-300/70 bg-emerald-400/20 font-display text-xs font-bold tracking-widest text-emerald-100 uppercase shadow-[0_0_24px_-6px_rgba(52,211,153,0.9)] transition active:scale-90"
                  >
                    挥砍
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* screens */}
        {state === 'menu' && (
          <div className="absolute inset-0">
            <StartScreen scores={scores} onStart={start} cheat={cheat} onToggleCheat={toggleCheat} />
          </div>
        )}
        {state === 'coreselect' && (
          <div className="absolute inset-0">
            <CoreSelectScreen onPick={beginRun} onBack={() => gameRef.current?.quitToMenu()} />
          </div>
        )}
        {state === 'weaponselect' && (
          <div className="absolute inset-0">
            <WeaponSelectScreen coreId={pendingCore} onPick={selectWeapon} onBack={() => gameRef.current?.openCoreSelect()} />
          </div>
        )}
        {state === 'relicselect' && (
          <div className="absolute inset-0">
            <RelicSelectScreen offers={relicOffers} onPick={(id) => gameRef.current?.applyRelic(id)} />
          </div>
        )}
        {state === 'enchantselect' && (
          <div className="absolute inset-0">
            <EnchantSelectScreen
              weaponKind={hud.weaponKind}
              levels={hud.enchantLevels}
              wave={hud.wave}
              onPick={(id) => gameRef.current?.applyEnchant(id)}
            />
          </div>
        )}
        {state === 'victory' && (
          <div className="absolute inset-0">
            <VictoryScreen
              score={hud.score}
              time={hud.time}
              onEndless={() => gameRef.current?.continueEndless()}
              onFinish={() => gameRef.current?.finishRunVictorious()}
            />
          </div>
        )}
        {state === 'upgrade' && (
          <div className="absolute inset-0">
            <UpgradeScreen
              upgrades={upgrades}
              wave={hud.wave}
              levels={levels}
              rerolls={hud.rerolls}
              gold={hud.gold}
              rerollCost={hud.rerollCost}
              shop={shop}
              coreId={hud.coreId}
              onReroll={() => gameRef.current?.rerollUpgrades()}
              onBuyShop={(id) => gameRef.current?.buyShop(id)}
              onPick={(id) => gameRef.current?.applyUpgrade(id)}
            />
          </div>
        )}
        {state === 'dying' && (
          <button
            onClick={start}
            className="absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center bg-[#12000a]/25 text-center backdrop-blur-[1px]"
            aria-label="立即重新开始"
            onPointerDown={(e) => { e.preventDefault(); quickRestart(); }}
          >
            <div className="font-display anim-shake text-3xl font-black tracking-[0.28em] text-rose-300 drop-shadow-[0_0_24px_rgba(255,46,99,0.9)] sm:text-5xl">
              信号断开
            </div>
            <div className="font-display mt-3 rounded-full border border-white/15 bg-black/35 px-4 py-2 text-xs font-bold tracking-[0.22em] text-white/80">
              点击或按 ENTER 立即重开
            </div>
          </button>
        )}
        {state === 'paused' && (
          <div className="absolute inset-0">
            <PauseScreen
              onResume={() => gameRef.current?.resume()}
              onRestart={start}
              onQuit={() => gameRef.current?.quitToMenu()}
            />
          </div>
        )}
        {state === 'gameover' && result && (
          <div className="absolute inset-0">
            <GameOverScreen
              result={result}
              scores={scores}
              isRecord={isRecord}
              highlight={highlight}
              onRestart={quickRestart}
              onQuit={() => gameRef.current?.quitToMenu()}
            />
          </div>
        )}
      </div>
    </div>
  );
}
