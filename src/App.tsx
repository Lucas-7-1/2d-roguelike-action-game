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
  const showHud = state === 'playing' || state === 'paused';

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#041016]">
      <div ref={wrapRef} className="relative h-full w-full max-w-[1400px]">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

        {/* HUD */}
        {showHud && (
          <div className="pointer-events-none absolute inset-0 p-2 sm:p-4 safe-pt safe-pb safe-pl safe-pr">
            <div className="flex items-start justify-between gap-2">
              <div className="hud-panel w-44 p-3 sm:w-56 sm:p-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="hud-label">生命</p>
                    <p className="font-display mt-1 text-xl font-black tabular-nums text-[#dff7ef]">{hud.hp}<span className="text-xs font-semibold text-[#86a6a8]"> / {hud.maxHp}</span></p>
                  </div>
                  <span className="font-display text-xs font-bold tracking-[0.12em] text-[#c6a968]">¢ {hud.gold}</span>
                </div>
                <div className="meter-track mt-2 h-2">
                  <div className={`h-full transition-[width] duration-150 ${hpPct > .35 ? 'bg-[#5cf0c2]' : 'bg-[#ff6b65]'}`} style={{ width: `${hpPct * 100}%` }} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between"><span className="hud-label">冲刺</span><span className="font-display text-[10px] text-[#86a6a8]">{Math.round(hud.dashReady * 100)}%</span></div>
                    <div className="meter-track mt-1 h-1"><div className="h-full bg-[#9df7dc]" style={{ width: `${hud.dashReady * 100}%` }} /></div>
                  </div>
                  <div>
                    <div className="flex justify-between"><span className="hud-label">核心技</span><span className="font-display text-[10px] text-[#86a6a8]">{Math.round(hud.overdrive * 100)}%</span></div>
                    <div className="meter-track mt-1 h-1"><div className={`h-full ${hud.overReady ? 'anim-glow bg-[#dff7ef]' : 'bg-[#2bb1a3]'}`} style={{ width: `${hud.overdrive * 100}%` }} /></div>
                  </div>
                </div>
                {(hud.relics.length > 0 || hud.enchantIcons.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-1 border-t border-[#86a6a8]/15 pt-2">
                    {hud.relics.map((rid) => {
                      const rel = RELIC_MAP[rid];
                      return rel ? <span key={rid} className="grid h-6 w-6 place-items-center border border-[#86a6a8]/20 bg-[#dff7ef]/5 text-xs" title={rel.name}>{rel.icon}</span> : null;
                    })}
                    {hud.enchantIcons.map((icon, i) => <span key={i} className="grid h-6 w-6 place-items-center border border-[#2bb1a3]/25 bg-[#2bb1a3]/8 text-xs">{icon}</span>)}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="pointer-events-auto flex gap-px">
                  <button onClick={() => setSettingsOpen(v => !v)} className={`hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef] ${settingsOpen ? 'border-[#5cf0c2]/60 text-[#5cf0c2]' : ''}`} aria-label="设置"><GearIcon /></button>
                  <button onClick={() => { sfx.unlock(); const m = !muted; setMuted(m); sfx.setMuted(m); }} className="hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef]" aria-label="声音"><SoundIcon muted={muted} /></button>
                  <button onClick={() => gameRef.current?.togglePause()} className="hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef]" aria-label="暂停">{state === 'paused' ? '▶' : 'Ⅱ'}</button>
                </div>
                <div className="hud-panel flex items-end gap-3 px-3 py-2 text-right">
                  <div><p className="hud-label">波次</p><p className="font-display text-2xl font-black tabular-nums text-[#dff7ef]">{String(hud.wave).padStart(2, '0')}<span className="text-xs text-[#607e80]"> / {hud.wave <= 15 ? '15' : '∞'}</span></p></div>
                  <div className="pb-0.5 text-left"><p className="font-display text-[10px] font-bold tracking-[.12em] text-[#a9c3c1]">敌人 {hud.enemiesLeft}</p><p className="font-display text-[10px] tracking-[.12em] text-[#607e80]">{formatTime(hud.time)}</p></div>
                </div>
                <div className="hud-panel hidden max-w-56 px-3 py-2 text-right sm:block">
                  <div className="flex items-center justify-end gap-2">
                    <span className="font-display text-[10px] font-bold tracking-[.12em]" style={{ color: hud.coreColor }}>{hud.coreName} · T{hud.coreTier}</span>
                    <span className="font-display border px-1 py-0.5 text-[8px] font-bold tracking-wider" style={{ borderColor: hud.synergyColor + '66', color: hud.synergyColor }}>{hud.synergyLabel}</span>
                  </div>
                  <p className="mt-1 text-[10px] text-[#607e80]">{hud.weaponName} · 共鸣 {hud.resonance}</p>
                </div>
                {hud.curse && <div className="border border-[#ff6b65]/40 bg-[#ff6b65]/10 px-2 py-1 font-display text-[10px] font-bold tracking-wider text-[#ff9c91]">诅咒 · {hud.curse}</div>}
                {hud.enrageTier > 0 && state === 'playing' && <div className="border border-[#ff6b65]/50 bg-[#ff6b65]/15 px-2 py-1 font-display text-[10px] font-bold tracking-wider text-[#ff9c91]">狂暴 {hud.enrageTier} · 清场</div>}
              </div>
            </div>

            {/* Settings drawer */}
            {settingsOpen && (
              <div className="hud-panel pointer-events-auto absolute right-2 top-14 w-64 p-3 sm:right-4 sm:top-16">
                <div className="font-display mb-2 text-xs font-bold tracking-[0.2em] text-[#dff7ef] uppercase">显示与反馈</div>
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between border border-[#86a6a8]/12 bg-white/[.025] px-3 py-2 text-sm">
                    <span className="text-[#a9c3c1]">屏幕震动</span>
                    <input type="checkbox" checked={shakeOn} onChange={e=>setShakeOn(e.target.checked)} className="accent-[#5cf0c2]" />
                  </label>
                  <label className="flex items-center justify-between border border-[#86a6a8]/12 bg-white/[.025] px-3 py-2 text-sm">
                    <span className="text-[#a9c3c1]">触觉反馈</span>
                    <input type="checkbox" checked={hapticsOn} onChange={e=>setHapticsOn(e.target.checked)} className="accent-[#5cf0c2]" />
                  </label>
                  <label className="flex items-center justify-between border border-[#86a6a8]/12 bg-white/[.025] px-3 py-2 text-sm">
                    <span className="text-[#a9c3c1]">减少动效</span>
                    <input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)} className="accent-[#5cf0c2]" />
                  </label>
                  <div className="text-[11px] leading-relaxed text-[#607e80]">降低粒子与震动。设置会自动保存。</div>
                </div>
              </div>
            )}

            {hud.combo > 1 && (
              <div key={hud.combo} className="anim-pop pointer-events-none absolute top-24 left-1/2 w-32 -translate-x-1/2 text-center sm:top-20">
                <div
                  className="font-display text-3xl font-black text-[#d9c47f]"
                  style={{ transform: `scale(${1 + Math.min(hud.combo, 20) * 0.02})` }}
                >
                  ×{hud.combo}
                </div>
                <div className="mx-auto mt-1 h-px w-24 overflow-hidden bg-black/50">
                  <div
                    className="h-full bg-[#c6a968]"
                    style={{ width: `${Math.max(0, (hud.comboTimer / 3.2) * 100)}%` }}
                  />
                </div>
                <div className="font-display mt-1 text-[9px] tracking-[0.28em] text-[#8c805e] uppercase">Combo</div>
              </div>
            )}

            {hud.parryChain > 0 && (
              <div
                key={'parry' + hud.parryChain}
                className="anim-pop pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[7.5rem] text-center"
              >
                <div className="font-display text-2xl font-black tracking-widest text-[#9df7dc] sm:text-3xl">
                  闪避 ×{hud.parryChain}
                </div>
                <div className="font-display text-[10px] tracking-[0.3em] text-[#607e80] uppercase">
                  Parry Chain
                </div>
              </div>
            )}

            {/* top boss health bar */}
            {hud.bossHp > 0 && (
              <div className="pointer-events-none absolute left-1/2 top-4 w-full max-w-[320px] -translate-x-1/2 px-4 sm:max-w-md">
                <div className="hud-panel border-[#ff6b65]/40 p-2 text-center">
                  <div className="font-display flex items-center justify-between text-xs font-black tracking-widest text-[#ff8a7e] uppercase">
                    <span>高危信号</span>
                    <span className="tabular-nums">{hud.bossHp} / {hud.bossMaxHp}</span>
                  </div>
                  <div className="relative mt-1 h-2 overflow-hidden border border-white/5 bg-black/55">
                    <div
                      className="h-full bg-[#ff6b65] transition-[width] duration-75"
                      style={{ width: `${(hud.bossHp / hud.bossMaxHp) * 100}%` }}
                    />
                  </div>
                  <div className="font-display mt-0.5 text-[10px] tracking-widest text-[#86a6a8] uppercase">{hud.bossName}</div>
                </div>
              </div>
            )}

            {state === 'playing' && (
              <div className={`pointer-events-none absolute left-1/2 top-36 w-44 -translate-x-1/2 text-center sm:w-56 ${hud.bossHp > 0 ? 'sm:top-24' : 'sm:top-3'}`}>
                <div className="font-display text-[11px] font-bold tracking-[0.24em] text-[#dff7ef] uppercase sm:text-xs">
                  {hud.waveMode}
                </div>
                <div className={`mt-1 text-[10px] tracking-wider ${hud.objectiveFailed ? 'text-[#ff6b65]' : 'text-[#86a6a8]'}`}>
                  挑战 · {hud.objective}
                </div>
                <div className="mx-auto mt-1 h-1 w-32 overflow-hidden bg-black/55">
                  <div
                    className={`h-full transition-[width] ${hud.objectiveFailed ? 'bg-[#ff6b65]' : 'bg-[#5cf0c2]'}`}
                    style={{ width: `${hud.objectiveProgress * 100}%` }}
                  />
                </div>
                {hud.synergies.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                    {hud.synergies.slice(0, 3).map((s) => (
                      <span key={s} className="border border-[#c6a968]/30 bg-[#c6a968]/8 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#d9c47f]">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {state === 'playing' && hud.wave === 1 && hud.time < 4.5 && (
              <div className="anim-tutorial hud-panel pointer-events-none absolute bottom-32 left-1/2 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 border-[#5cf0c2]/25 px-3 py-2 text-center sm:bottom-28 sm:w-auto sm:max-w-none sm:whitespace-nowrap sm:px-4">
                <div className="font-display text-xs font-bold tracking-widest text-[#dff7ef]">
                  移动即自动攻击 · 空格冲刺 · Q 核心技{hud.weaponKind === 'melee' ? ' · J 主动挥砍' : ''}
                </div>
                <div className="mt-0.5 text-[10px] tracking-widest text-[#607e80]">贴近危险时冲刺，可触发完美闪避</div>
              </div>
            )}

            {state === 'playing' && hud.contextualHint && !(hud.wave === 1 && hud.time < 4.5) && (
              <div className="anim-pop hud-panel pointer-events-none absolute bottom-24 left-1/2 max-w-[88vw] -translate-x-1/2 border-[#c6a968]/35 px-4 py-2 text-center sm:bottom-8">
                <div className="font-display text-xs font-black tracking-wider text-[#d9c47f]">
                  {hud.contextualHint}
                </div>
              </div>
            )}

            {cheat && (
              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-16 sm:translate-y-0 sm:bottom-3 sm:top-auto">
                <div className="font-display border border-[#c6a968]/45 bg-[#c6a968]/10 px-3 py-1 text-[10px] font-bold tracking-[0.22em] text-[#d9c47f] uppercase">
                  开发模式 · 不计榜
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
                  className={`pointer-events-auto absolute h-20 w-20 rounded-full border font-display text-sm font-bold tracking-widest uppercase backdrop-blur-sm transition active:scale-90 sm:h-24 sm:w-24 ${
                    hud.dashReady >= 1
                      ? 'border-[#9df7dc]/70 bg-[#5cf0c2]/16 text-[#dff7ef] shadow-[0_12px_32px_rgba(0,0,0,.34)]'
                      : 'border-[#86a6a8]/15 bg-[#041016]/45 text-[#607e80]'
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
                  className={`pointer-events-auto absolute h-14 w-14 rounded-full border font-display text-xs font-bold tracking-widest uppercase backdrop-blur-sm transition active:scale-90 sm:h-16 sm:w-16 ${
                    hud.overReady
                      ? 'anim-glow border-[#dff7ef]/80 bg-[#5cf0c2]/22 text-white'
                      : 'border-[#86a6a8]/15 bg-[#041016]/45 text-[#607e80]'
                  }`}
                >
                  核心技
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
                    className="pointer-events-auto absolute h-14 w-14 rounded-full border border-[#5cf0c2]/65 bg-[#5cf0c2]/15 font-display text-xs font-bold tracking-widest text-[#dff7ef] uppercase backdrop-blur-sm transition active:scale-90 sm:h-16 sm:w-16"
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
