import { memo, useEffect, useRef, useState } from 'react';
import { Game, type GameState, type Hud, type GameOverResult, type ShopOffer } from './game/engine';
import type { Upgrade } from './game/upgrades';
import { RELIC_MAP, type Relic } from './game/relics';
import { loadScores, saveScore, formatTime, loadMeta, type ScoreEntry, type MetaData } from './game/storage';
import { StartScreen, UpgradeScreen, TalentScreen, PauseScreen, GameOverScreen, CharacterSelectScreen, WeaponSelectScreen, RelicSelectScreen, EnchantSelectScreen, VictoryScreen } from './components/Screens';
import { CHARACTER_MAP } from './game/characters';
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
  waveEnemyTotal: 0,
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
  characterId: 'blade',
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
  talentPoints: 0,
};

// 界面主色跟随当前武器：hex 供 --neon-active，rgb 三元组供 rgb(... / alpha) 组合辉光
const WEAPON_HEX: Record<string, string> = {
  melee: '#34d399',
  shotgun: '#fb923c',
  rifle: '#38bdf8',
  laser: '#a78bfa',
};
const WEAPON_RGB: Record<string, string> = {
  melee: '52 211 153',
  shotgun: '251 146 60',
  rifle: '56 189 248',
  laser: '167 139 250',
};
// 开局前的状态：此时 hud.weaponKind 还是 EMPTY_HUD 的默认值，不能拿来染色
const PRE_RUN_STATES = ['menu', 'characterselect', 'coreselect', 'weaponselect'];

// 画质档位：引擎侧 setQuality/getQuality 契约（任务 #24）
type QualityLevel = 'auto' | 'high' | 'low';
const QUALITY_OPTIONS: { id: QualityLevel; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'high', label: '高' },
  { id: 'low', label: '低' },
];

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

// 遗物/附魔图标行：hud.relics/enchantIcons 仅在变化时换引用，memo 后每 70ms 的 HUD 刷新不再重渲染此块
const HudTrinkets = memo(function HudTrinkets({ relics, enchantIcons }: { relics: string[]; enchantIcons: string[] }) {
  if (relics.length === 0 && enchantIcons.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1 border-t border-[#86a6a8]/15 pt-2">
      {/* 两个列表同属一个父节点，key 必须各自带命名空间前缀，避免撞进同一 key 空间 */}
      {relics.map((rid, i) => {
        const rel = RELIC_MAP[rid];
        return rel ? <span key={`relic:${rid}-${i}`} className="grid h-6 w-6 place-items-center border border-[#86a6a8]/20 bg-[#dff7ef]/5 text-xs" title={rel.name}>{rel.icon}</span> : null;
      })}
      {enchantIcons.map((icon, i) => <span key={`ench:${icon}-${i}`} className="grid h-6 w-6 place-items-center border border-[#2bb1a3]/25 bg-[#2bb1a3]/8 text-xs">{icon}</span>)}
    </div>
  );
});

// 已解锁路线小徽章：hud.paths 引用稳定，memo 同上
const HudPaths = memo(function HudPaths({ paths }: { paths: string[] }) {
  if (paths.length === 0) return null;
  return (
    <div className="hidden flex-wrap justify-end gap-1 sm:flex">
      {paths.slice(0, 4).map((p) => (
        <span key={p} className="border border-[#c6a968]/30 bg-[#c6a968]/8 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#d9c47f]">{p}</span>
      ))}
    </div>
  );
});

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
  // 天赋星盘已点亮节点：每次加点换一个新 Set，驱动 TalentScreen 与渲染器同步
  const [talentUnlocked, setTalentUnlocked] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState<GameOverResult | null>(null);
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [highlight, setHighlight] = useState<number | undefined>(undefined);
  const [isRecord, setIsRecord] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);
  const [cheat, setCheat] = useState(false);
  const [pendingCharacter, setPendingCharacter] = useState('blade');
  const [meta, setMeta] = useState<MetaData>(loadMeta);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shakeOn, setShakeOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [quality, setQuality] = useState<QualityLevel>('auto');
  // 波次开始横幅：2s 后自行消隐
  const [waveBanner, setWaveBanner] = useState<{ wave: number; boss: boolean; mode: string } | null>(null);
  const bannerWaveRef = useRef(0);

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
        if (p.quality === 'auto' || p.quality === 'high' || p.quality === 'low') setQuality(p.quality);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem('neon-settings', JSON.stringify({ shake: shakeOn, haptics: hapticsOn, reduceMotion, quality })); } catch {}
    gameRef.current?.setShake(shakeOn);
    gameRef.current?.setHaptics(hapticsOn);
    gameRef.current?.setReduceMotion(reduceMotion);
    gameRef.current?.setQuality(quality);
  }, [shakeOn, hapticsOn, reduceMotion, quality]);

  // 界面主色跟随所选武器：覆盖 index.css 的 --neon-active / --neon-active-rgb，
  // 霓虹工具类（.neon-text/.neon-panel/.neon-btn/扫描线/网格）都引用它们
  useEffect(() => {
    const root = document.documentElement;
    if (PRE_RUN_STATES.includes(state)) {
      // 开局前回落到 index.css 的青色默认值，避免菜单/选角/选武器界面被染成武器色
      root.style.removeProperty('--neon-active');
      root.style.removeProperty('--neon-active-rgb');
    } else {
      const kind = hud.weaponKind;
      if (kind && WEAPON_RGB[kind]) {
        root.style.setProperty('--neon-active', WEAPON_HEX[kind]);
        root.style.setProperty('--neon-active-rgb', WEAPON_RGB[kind]);
      }
    }
  }, [state, hud.weaponKind]);

  // 打开设置面板时以引擎为准回显当前画质档
  useEffect(() => {
    if (!settingsOpen) return;
    const q = gameRef.current?.getQuality();
    if (q) setQuality(q);
  }, [settingsOpen]);

  // 波次推进时弹一次横幅，Boss 波换配色；卸载/重触发都清掉定时器
  useEffect(() => {
    if (hud.wave <= 0 || hud.wave === bannerWaveRef.current) return;
    bannerWaveRef.current = hud.wave;
    setWaveBanner({ wave: hud.wave, boss: hud.waveMode === '首领降临', mode: hud.waveMode });
    const timer = window.setTimeout(() => setWaveBanner(null), 2000);
    return () => window.clearTimeout(timer);
    // waveMode 随波次一起刷新，只跟 wave 变化触发，避免同波次内被反复重置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud.wave]);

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
      onTalent: () => {
        setTalentUnlocked(game.getUnlockedTalents());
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

    let previousHud = { ...game.getHud() };
    setHud(previousHud);
    const hudTimer = window.setInterval(() => {
      const next = game.getHud();
      if ((Object.keys(next) as (keyof Hud)[]).some(key => next[key] !== previousHud[key])) {
        previousHud = { ...next };
        setHud(previousHud);
      }
    }, 100);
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
      if (e.repeat || (e.target instanceof Element && e.target.closest('button, input, select, textarea'))) return;
      if (k === 'enter' && g.state === 'menu') start();
      if (k === 'enter' && (g.state === 'dying' || g.state === 'gameover')) quickRestart();
      if (g.state === 'upgrade' && ['1', '2', '3'].includes(k)) {
        const n = Number(k) - 1;
        if (upgrades[n]) g.applyUpgrade(upgrades[n].id);
      }
      if (g.state === 'upgrade' && k === 'r') g.rerollUpgrades();
      if (g.state === 'talent' && k === 'r') g.rerollUpgrades();
      if (g.state === 'talent' && k === 'enter') g.closeTalentScreen();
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

  // 开局第一步是挑角色：角色定核心技与起始属性，再选武器，然后开打。
  const start = () => {
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    // 上一局可能刚解锁新角色，进选择界面前刷新一次档案
    setMeta(gameRef.current?.getMeta() ?? loadMeta());
    gameRef.current?.openCharacterSelect();
  };

  const beginRun = (characterId: string) => {
    setPendingCharacter(characterId);
    gameRef.current?.openWeaponSelect();
  };

  const selectWeapon = (weaponId: string) => {
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    gameRef.current?.startRun(pendingCharacter, weaponId);
  };

  // 星盘加点走引擎校验，成功后同步一份新的解锁集合给 UI
  const unlockTalent = (id: string) => {
    const g = gameRef.current;
    if (!g) return;
    g.unlockTalent(id);
    setTalentUnlocked(g.getUnlockedTalents());
  };

  // Enter on death/gameover restarts instantly with the same character.
  const quickRestart = () => {
    const g = gameRef.current;
    if (!g) return;
    setResult(null);
    setIsRecord(false);
    setHighlight(undefined);
    g.startRun(g.hud.characterId ?? 'blade');
  };

  const hpPct = Math.max(0, Math.min(1, hud.hp / hud.maxHp));
  const showHud = state === 'playing' || state === 'paused';

  return (
    <div className={`game-shell fixed inset-0 flex items-center justify-center bg-[#0c111b] ${reduceMotion ? 'reduce-motion' : ''}`}>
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
                    <p className="font-display neon-text mt-1 text-xl font-black tabular-nums text-[#dff7ef]">{hud.hp}<span className="text-xs font-semibold text-[#86a6a8]"> / {hud.maxHp}</span></p>
                  </div>
                  <span className="font-display text-xs font-bold tracking-[0.12em] text-[#c6a968]">¢ {hud.gold}</span>
                </div>
                <div className="meter-track mt-2 h-2">
                  <div className={`h-full ${hpPct > .35 ? 'bg-[#71d5a4]' : 'bg-[#ff7777]'}`} style={{ width: `${hpPct * 100}%` }} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between gap-1"><span className="hud-label">冲刺</span><span className="text-[10px] text-slate-300">{hud.dashReady >= 1 ? '就绪' : `${Math.round(hud.dashReady * 100)}%`}</span></div>
                    <div className="meter-track mt-1 h-1"><div className="h-full bg-[#80b8f0]" style={{ width: `${hud.dashReady * 100}%` }} /></div>
                  </div>
                  <div>
                    <div className="flex justify-between gap-1"><span className="hud-label">核心技</span><span className="text-[10px] text-slate-300">{hud.overReady ? '就绪' : `${Math.round(hud.overdrive * 100)}%`}</span></div>
                    <div className="meter-track mt-1 h-1"><div className={`h-full ${hud.overReady ? 'bg-[#edc780]' : 'bg-[#9f89ce]'}`} style={{ width: `${hud.overdrive * 100}%` }} /></div>
                  </div>
                </div>
                <HudTrinkets relics={hud.relics} enchantIcons={hud.enchantIcons} />
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="pointer-events-auto flex gap-px">
                  <button onClick={() => setSettingsOpen(v => !v)} className={`hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef] ${settingsOpen ? 'border-[#5cf0c2]/60 text-[#5cf0c2]' : ''}`} aria-label="设置"><GearIcon /></button>
                  <button onClick={() => { sfx.unlock(); const m = !muted; setMuted(m); sfx.setMuted(m); }} className="hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef]" aria-label="声音"><SoundIcon muted={muted} /></button>
                  <button onClick={() => gameRef.current?.togglePause()} className="hud-panel grid h-9 w-9 place-items-center text-[#a9c3c1] transition hover:text-[#dff7ef]" aria-label="暂停">{state === 'paused' ? '▶' : 'Ⅱ'}</button>
                </div>
                <div className="hud-panel px-3 py-2 text-right">
                  <div className="flex items-end gap-3">
                    <div><p className="hud-label">波次</p><p className="font-display neon-text text-2xl font-black tabular-nums text-[#dff7ef]">{String(hud.wave).padStart(2, '0')}<span className="text-xs text-[#607e80]"> / {hud.wave <= 15 ? '15' : '∞'}</span></p></div>
                    <div className="pb-0.5 text-left"><p className="font-display text-[10px] font-bold tracking-[.12em] text-[#a9c3c1]">敌人 {hud.enemiesLeft}</p><p className="font-display text-[10px] tracking-[.12em] text-[#607e80]">{formatTime(hud.time)}</p></div>
                  </div>
                  {hud.waveEnemyTotal > 0 && (
                    <div className="meter-track mt-1.5 h-1">
                      <div className="h-full bg-[#80b8f0]" style={{ width: `${Math.max(0, Math.min(1, 1 - hud.enemiesLeft / hud.waveEnemyTotal)) * 100}%` }} />
                    </div>
                  )}
                </div>
                <div className="hud-panel hidden max-w-56 px-3 py-2 text-right sm:block">
                  <div className="flex items-center justify-end gap-2">
                    <span className="font-display text-[10px] font-bold tracking-[.12em]" style={{ color: hud.coreColor }}>{hud.coreName} · T{hud.coreTier}</span>
                    <span className="font-display border px-1 py-0.5 text-[8px] font-bold tracking-wider" style={{ borderColor: hud.synergyColor + '66', color: hud.synergyColor }}>{hud.synergyLabel}</span>
                  </div>
                  <p className="mt-1 text-[10px] text-[#607e80]">{hud.weaponName} · 共鸣 {hud.resonance}</p>
                </div>
                <HudPaths paths={hud.paths} />
                {hud.curse && <div className="border border-[#ff6b65]/40 bg-[#ff6b65]/10 px-2 py-1 font-display text-[10px] font-bold tracking-wider text-[#ff9c91]">诅咒 · {hud.curse}</div>}
                {hud.enrageTier > 0 && state === 'playing' && <div className="border border-[#ff6b65]/50 bg-[#ff6b65]/15 px-2 py-1 font-display text-[10px] font-bold tracking-wider text-[#ff9c91]">狂暴 {hud.enrageTier} · 清场</div>}
              </div>
            </div>

            {/* Settings drawer */}
            {settingsOpen && (
              <div className="hud-panel pointer-events-auto absolute right-2 top-14 w-64 p-3 sm:right-4 sm:top-16">
                <div className="font-display neon-text mb-2 text-xs font-bold tracking-[0.2em] text-[#dff7ef] uppercase">显示与反馈</div>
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
                  <div className="border border-[#86a6a8]/12 bg-white/[.025] px-3 py-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#a9c3c1]">画质</span>
                      <span className="font-display text-[10px] tracking-[0.18em] text-[#607e80] uppercase">Quality</span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1">
                      {QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => { sfx.unlock(); setQuality(opt.id); }}
                          aria-pressed={quality === opt.id}
                          className={`neon-btn font-display border px-2 py-1 text-[11px] font-bold tracking-[0.12em] ${
                            quality === opt.id
                              ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/12 text-[#dff7ef] shadow-[0_0_16px_-5px_rgba(46,242,255,0.75)]'
                              : 'border-[#86a6a8]/20 text-[#86a6a8] hover:text-[#dff7ef]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] leading-relaxed text-[#607e80]">自动档优先保帧率，必要时降低战场分辨率与特效；界面文字保持清晰。高画质固定精细渲染。</div>
                </div>
              </div>
            )}

            {/* 波次开始横幅 */}
            {waveBanner && state === 'playing' && (
              <div className="pointer-events-none absolute inset-x-0 top-[17%] flex justify-center px-4">
                <div
                  key={'wave' + waveBanner.wave}
                  className={`wave-banner text-center ${waveBanner.boss ? 'wave-banner-boss' : ''}`}
                >
                  <div className="wave-banner-kicker font-display text-[10px] font-bold tracking-[0.5em] uppercase sm:text-[11px]">
                    {waveBanner.boss ? 'Warning · Boss Signal' : `Wave ${String(waveBanner.wave).padStart(2, '0')}`}
                  </div>
                  <div className="wave-banner-title font-display mt-1 text-4xl font-black tracking-[0.16em] sm:text-6xl">
                    {waveBanner.boss ? '首领降临' : `第 ${waveBanner.wave} 波`}
                  </div>
                  <div className="wave-banner-line mx-auto mt-2 w-56 max-w-[70vw]" />
                  <div className="font-display mt-2 text-[10px] tracking-[0.34em] text-[#a9c3c1] uppercase sm:text-xs">
                    {waveBanner.mode}
                  </div>
                </div>
              </div>
            )}

            {hud.combo > 1 && (
              <div key={'combo' + hud.combo} className="anim-pop pointer-events-none absolute top-24 left-1/2 w-32 -translate-x-1/2 text-center sm:top-20">
                <div
                  className="font-display neon-text neon-text-reward text-3xl font-black text-[#d9c47f]"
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
                <div className="font-display neon-text text-2xl font-black tracking-widest text-[#9df7dc] sm:text-3xl">
                  闪避 ×{hud.parryChain}
                </div>
                <div className="font-display text-[10px] tracking-[0.3em] text-[#607e80] uppercase">
                  Parry Chain
                </div>
              </div>
            )}

            {/* top boss health bar */}
            {hud.bossHp > 0 && (
              <div className="pointer-events-none absolute left-1/2 top-48 w-full max-w-[320px] -translate-x-1/2 px-4 sm:top-4 sm:max-w-md">
                <div className="hud-panel border-[#ff6b65]/40 p-2 text-center">
                  <div className="font-display neon-text neon-text-danger flex items-center justify-between text-xs font-black tracking-widest text-[#ff8a7e] uppercase">
                    <span>高危信号</span>
                    <span className="tabular-nums">{hud.bossHp} / {hud.bossMaxHp}</span>
                  </div>
                  <div className="relative mt-1 h-2 overflow-hidden border border-white/5 bg-black/55">
                    <div
                      className="h-full bg-[#ff6b65] transition-[width] duration-100"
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
                    {hud.synergies.slice(0, 3).map((s, i) => (
                      <span key={`syn:${s}-${i}`} className="border border-[#c6a968]/30 bg-[#c6a968]/8 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#d9c47f]">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {state === 'playing' && hud.wave === 1 && hud.time < 10.5 && (() => {
              const melee = hud.weaponKind === 'melee';
              const step = hud.time < 3.5 ? 0 : hud.time < 7 ? 1 : 2;
              const main = step === 0
                ? (isTouch ? `移动摇杆即自动攻击${melee ? ' · 点按挥砍钮主动挥砍' : ''}` : `移动即自动攻击${melee ? ' · J 主动挥砍' : ''}`)
                : step === 1
                  ? (isTouch ? '点按冲刺钮无敌冲刺' : '空格无敌冲刺')
                  : (isTouch ? '充能满后 · 点按核心技钮' : '充能满后 · Q 释放核心技');
              const sub = step === 0
                ? '靠近敌人自动锁定目标'
                : step === 1
                  ? '贴近危险时冲刺，可触发完美闪避'
                  : '核心技可瞬间扭转战局';
              return (
                <div key={'tutorial' + step} className="anim-tutorial hud-panel pointer-events-none absolute bottom-32 left-1/2 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 border-[#5cf0c2]/25 px-3 py-2 text-center sm:bottom-28 sm:w-auto sm:max-w-none sm:whitespace-nowrap sm:px-4">
                  <div className="font-display text-xs font-bold tracking-widest text-[#dff7ef]">{main}</div>
                  <div className="mt-0.5 text-[10px] tracking-widest text-[#607e80]">{sub}</div>
                </div>
              );
            })()}

            {state === 'playing' && hud.contextualHint && !(hud.wave === 1 && hud.time < 10.5) && (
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
                  className={`pointer-events-auto absolute h-24 w-24 rounded-full border font-display text-sm font-bold tracking-widest uppercase transition-colors active:brightness-125 sm:h-28 sm:w-28 ${
                    hud.dashReady >= 1
                      ? 'anim-press-ripple border-[#9df7dc]/70 bg-[#5cf0c2]/16 text-[#dff7ef] shadow-[0_12px_32px_rgba(0,0,0,.34)]'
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
                    right: 'calc(8.5rem + env(safe-area-inset-right, 0px))',
                    bottom: 'calc(3.5rem + env(safe-area-inset-bottom, 0px))'
                  }}
                  className={`pointer-events-auto absolute h-14 w-14 rounded-full border font-display text-xs font-bold tracking-widest uppercase transition-colors active:brightness-125 sm:h-16 sm:w-16 ${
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
                      bottom: 'calc(9.5rem + env(safe-area-inset-bottom, 0px))'
                    }}
                    className="pointer-events-auto absolute h-14 w-14 rounded-full border border-[#5cf0c2]/65 bg-[#5cf0c2]/15 font-display text-xs font-bold tracking-widest text-[#dff7ef] uppercase transition-colors active:brightness-125 sm:h-16 sm:w-16"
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
        {state === 'characterselect' && (
          <div className="absolute inset-0">
            <CharacterSelectScreen onPick={beginRun} onBack={() => gameRef.current?.quitToMenu()} meta={meta} />
          </div>
        )}
        {state === 'weaponselect' && (
          <div className="absolute inset-0">
            <WeaponSelectScreen
              coreId={CHARACTER_MAP[pendingCharacter]?.coreId ?? 'bulletstorm'}
              onPick={selectWeapon}
              onBack={() => gameRef.current?.openCharacterSelect()}
            />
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
              result={gameRef.current?.getRunStats() ?? null}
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
        {state === 'talent' && (
          <div className="absolute inset-0">
            <TalentScreen
              talentPoints={hud.talentPoints}
              unlocked={talentUnlocked}
              shop={shop}
              gold={hud.gold}
              rerolls={hud.rerolls}
              rerollCost={hud.rerollCost}
              characterId={hud.characterId}
              weaponKind={hud.weaponKind}
              wave={hud.wave}
              reduceMotion={reduceMotion}
              onUnlock={unlockTalent}
              onClose={() => gameRef.current?.closeTalentScreen()}
              onBuyShop={(id) => gameRef.current?.buyShop(id)}
              onReroll={() => gameRef.current?.rerollUpgrades()}
            />
          </div>
        )}
        {state === 'dying' && (
          <button
            onClick={start}
            className="scanline-overlay absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center bg-[#12000a]/25 text-center backdrop-blur-[1px]"
            aria-label="立即重新开始"
            onPointerDown={(e) => { e.preventDefault(); quickRestart(); }}
          >
            <div className="font-display neon-text neon-text-danger anim-shake text-3xl font-black tracking-[0.28em] text-rose-300 sm:text-5xl">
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
