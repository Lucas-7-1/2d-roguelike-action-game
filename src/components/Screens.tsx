import { useEffect, useRef, useState } from 'react';
import type { Upgrade } from '../game/upgrades';
import type { GameOverResult, ShopOffer } from '../game/engine';
import { CORES, CORE_MAP, RESONANCE_T2, RESONANCE_T3, coreWeaponSynergy, SYNERGY_META } from '../game/cores';
import { WEAPONS, type WeaponKind } from '../game/weapons';
import { type Relic } from '../game/relics';
import { ENCHANTS } from '../game/enchants';
import { formatTime, type ScoreEntry } from '../game/storage';
import { sfx } from '../game/sfx';

const rarityStyle: Record<Upgrade['rarity'], { ring: string; label: string; text: string }> = {
  common: { ring: 'border-cyan-400/40 hover:border-cyan-300', label: '常见', text: 'text-cyan-300' },
  rare: { ring: 'border-fuchsia-400/50 hover:border-fuchsia-300', label: '稀有', text: 'text-fuchsia-300' },
  epic: { ring: 'border-amber-400/60 hover:border-amber-300', label: '史诗', text: 'text-amber-300' },
};

const pathLabel: Record<string, string> = {
  tempo: '连斩流', guard: '格挡流', vampire: '吸血流', dash: '冲刺流',
  barrage: '弹幕流', pointblank: '贴脸流', slug: '独头流',
  guided: '追踪流', chain: '连锁流', ricochet: '弹射流', rate: '射速流',
};

export function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`tactical-panel relative overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

export function NeonButton({
  children,
  onClick,
  variant = 'primary',
  className = '',
}: {
  children: React.ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  className?: string;
}) {
  const styles =
    variant === 'primary'
      ? 'border border-[#9df7dc] bg-[#5cf0c2] text-[#041016] shadow-[0_10px_32px_-14px_rgba(92,240,194,0.72)] hover:bg-[#9df7dc]'
      : variant === 'danger'
        ? 'border border-[#ff6b65]/60 text-[#ff9c91] hover:bg-[#ff6b65]/12'
        : 'border border-[#86a6a8]/40 text-[#dff7ef] hover:border-[#9df7dc]/60 hover:bg-[#5cf0c2]/8';
  return (
    <button
      onClick={() => {
        sfx.unlock();
        sfx.click();
        onClick();
      }}
      className={`font-display cursor-pointer px-6 py-3 text-base font-bold tracking-[0.16em] uppercase transition active:scale-[0.98] ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function ScoreTable({ scores, highlight }: { scores: ScoreEntry[]; highlight?: number }) {
  return (
    <div className="w-full">
      <div className="font-display mb-2 flex items-center gap-2 text-[10px] tracking-[0.28em] text-[#86a6a8] uppercase">
        <span className="h-px flex-1 bg-[#86a6a8]/20" />
        最近信标
        <span className="h-px flex-1 bg-[#86a6a8]/20" />
      </div>
      {scores.length === 0 ? (
        <p className="py-3 text-center text-sm text-[#607e80]">尚无返航记录</p>
      ) : (
        <ul className="space-y-1">
          {scores.slice(0, 5).map((s, i) => {
            const isNew = highlight !== undefined && s.date === highlight;
            return (
              <li
                key={s.date + '-' + i}
                className={`flex items-center gap-3 border-l px-3 py-1.5 text-sm ${
                  isNew ? 'border-[#5cf0c2] bg-[#5cf0c2]/8 text-[#dff7ef]' : 'border-transparent text-[#a9c3c1] odd:bg-white/[.025]'
                }`}
              >
                <span className={`font-display w-6 text-lg font-bold ${i === 0 ? 'text-[#c6a968]' : 'text-[#607e80]'}`}>
                  {i + 1}
                </span>
                <span className="font-display flex-1 text-lg font-bold tabular-nums text-[#dff7ef]">
                  {s.score.toLocaleString()}
                </span>
                <span className="text-xs text-[#5cf0c2]/80">第 {s.wave} 波</span>
                <span className="w-12 text-right text-xs tabular-nums text-[#607e80]">{formatTime(s.time)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function WeaponGlyph({ kind, color, className = '' }: { kind: WeaponKind; color: string; className?: string }) {
  const common = { fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
      <circle cx="28" cy="28" r="25" fill="rgba(255,255,255,.018)" stroke="rgba(134,166,168,.18)" />
      {kind === 'melee' && (
        <g {...common}>
          <path d="M14 42 37 19l7-7-3 10-23 23Z" fill={`${color}28`} />
          <path d="m13 34 9 9M10 43l5 4" stroke="#c6a968" />
          <path d="m22 38 18-18" stroke="#dff7ef" strokeWidth="1.2" />
        </g>
      )}
      {kind === 'shotgun' && (
        <g {...common}>
          <path d="M10 25h31l5 5-5 5H24l-6 8h-7l5-11h-6Z" fill={`${color}22`} />
          <path d="M22 25v10M38 26v8" stroke="#dff7ef" strokeWidth="1.2" />
        </g>
      )}
      {kind === 'rifle' && (
        <g {...common}>
          <path d="M8 25h35l5 3-5 3H25l-6 10h-7l5-10H8Z" fill={`${color}22`} />
          <path d="M25 22h12M28 25v6" stroke="#dff7ef" strokeWidth="1.2" />
        </g>
      )}
      {kind === 'laser' && (
        <g {...common}>
          <path d="M9 30h24l5-7 9 5-9 5-5-3H19l-5 9H9l4-9Z" fill={`${color}22`} />
          <path d="M38 28h10" stroke="#dff7ef" strokeWidth="1.2" />
          <circle cx="30" cy="30" r="3" fill={color} stroke="none" />
        </g>
      )}
    </svg>
  );
}

function CoreGlyph({ id, color, className = '' }: { id: string; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 56 56" className={className} aria-hidden="true" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="28" cy="28" r="25" fill="rgba(255,255,255,.018)" stroke="rgba(134,166,168,.18)" />
      {id === 'singularity' && <><circle cx="28" cy="28" r="12" /><circle cx="28" cy="28" r="4" fill={color} /><path d="M8 28h8M40 28h8M28 8v8M28 40v8" /></>}
      {id === 'phaseblade' && <><path d="m15 40 25-25M22 43l21-21" /><path d="m13 29 7-7M36 36l7-7" stroke="#dff7ef" /></>}
      {id === 'bulletstorm' && <><path d="M12 20h25M16 28h28M12 36h25" /><path d="m37 16 8 4-8 4M44 24l7 4-7 4M37 32l8 4-8 4" fill={`${color}22`} /></>}
      {id === 'bloodpact' && <path d="M28 11c0 0-12 14-12 24a12 12 0 0 0 24 0c0-10-12-24-12-24Z" fill={`${color}1f`} />}
      {id === 'chronofield' && <><circle cx="28" cy="28" r="15" /><path d="M28 18v11l8 5M28 8v5M28 43v5M8 28h5M43 28h5" /></>}
    </svg>
  );
}

export function StartScreen({
  scores,
  onStart,
  cheat,
  onToggleCheat,
}: {
  scores: ScoreEntry[];
  onStart: () => void;
  cheat: boolean;
  onToggleCheat: () => void;
}) {
  return (
    <div className="anim-in flex h-full w-full items-center justify-center overflow-hidden bg-[#041016]/35 p-3 sm:p-6 lg:p-8">
      <div className="grid w-full max-w-5xl gap-4 lg:h-full lg:max-h-[720px] lg:grid-cols-[1.35fr_.65fr]">
        <Panel className="start-panel min-h-[520px] p-5 sm:min-h-[600px] sm:p-8 lg:h-full lg:min-h-0 lg:p-10">
          <div className="sonar-mark pointer-events-none absolute -right-36 -top-32 h-[440px] w-[440px] opacity-55 sm:h-[520px] sm:w-[520px]" />
          <div className="start-content relative flex h-full min-h-0 flex-col">
            <p className="font-display text-[11px] font-bold tracking-[0.42em] text-[#5cf0c2] uppercase">Abyss survey / Run 01</p>
            <h1 className="start-title font-display mt-4 max-w-xl text-5xl font-black leading-[0.9] tracking-[0.08em] text-[#dff7ef] sm:mt-5 sm:text-7xl">
              霓虹<br className="start-title-break" /><span className="text-[#5cf0c2]">深渊</span>
            </h1>
            <p className="font-display mt-3 text-xs tracking-[0.28em] text-[#86a6a8] uppercase sm:mt-4 sm:text-sm">Neon Abyss Rogue</p>
            <p className="mt-5 max-w-md text-sm leading-6 text-[#a9c3c1] sm:mt-8 sm:leading-7">
              进入失联区，清除 15 波异变信号。选择一枚核心与一件武器；其余规则，在战斗里学会。
            </p>

            <div className="mt-auto pt-5 sm:pt-10">
              <NeonButton onClick={onStart} className="w-full max-w-sm sm:w-auto sm:min-w-72">
                开始下潜 <span aria-hidden="true">→</span>
              </NeonButton>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="font-display text-[10px] tracking-[0.22em] text-[#607e80] uppercase">Enter 快速开始</p>
                <button
                  onClick={() => { sfx.unlock(); sfx.click(); onToggleCheat(); }}
                  className={`font-display border px-2 py-1 text-[9px] font-bold tracking-[0.14em] uppercase transition lg:hidden ${cheat ? 'border-[#c6a968]/60 text-[#dccb9a]' : 'border-[#607e80]/25 text-[#607e80]'}`}
                >
                  {cheat ? '开发模式 ON' : '开发模式'}
                </button>
              </div>
            </div>
          </div>
        </Panel>

        <div className="hidden min-h-0 flex-col gap-4 lg:flex">
          <Panel className="min-h-0 flex-1 overflow-y-auto p-5">
            <p className="hud-label">基础操作</p>
            <div className="mt-4 space-y-3 text-sm text-[#b9cfcc]">
              <div className="flex items-center gap-3"><span className="control-key">WASD</span><span>移动 · 自动锁定攻击</span></div>
              <div className="flex items-center gap-3"><span className="control-key">Space</span><span>无敌冲刺</span></div>
              <div className="flex items-center gap-3"><span className="control-key">Q</span><span>核心技</span></div>
              <div className="flex items-center gap-3"><span className="control-key">J</span><span>近战武器主动挥砍</span></div>
            </div>
          </Panel>

          <Panel className="p-5">
            <ScoreTable scores={scores} />
          </Panel>

          <button
            onClick={() => {
              sfx.unlock();
              sfx.click();
              onToggleCheat();
            }}
            className={`font-display self-end border px-3 py-2 text-[10px] font-bold tracking-[0.18em] uppercase transition ${
              cheat
                ? 'border-[#c6a968]/70 bg-[#c6a968]/10 text-[#dccb9a]'
                : 'border-[#607e80]/25 text-[#607e80] hover:border-[#86a6a8]/50 hover:text-[#a9c3c1]'
            }`}
          >
            {cheat ? '开发模式已开启' : '开发模式'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CoreSelectScreen({ onPick, onBack }: { onPick: (id: string) => void; onBack: () => void }) {
  const [sel, setSel] = useState(CORES[0].id);
  const core = CORES.find((c) => c.id === sel)!;
  return (
    <div className="selection-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#041016]/90 p-4 backdrop-blur-sm">
      <Panel className="selection-panel anim-in grid w-full max-w-5xl gap-0 md:grid-cols-[280px_1fr]">
        <aside className="selection-aside border-b border-[#86a6a8]/18 p-4 md:border-r md:border-b-0 md:p-6">
          <p className="hud-label">01 / 核心</p>
          <h2 className="font-display mt-1 text-2xl font-black tracking-[0.12em] text-[#dff7ef] md:mt-2 md:text-3xl">选择核心</h2>
          <p className="selection-description mt-1 text-[11px] leading-5 text-[#607e80] md:mt-2 md:text-xs">决定核心技与构筑方向。</p>
          <div className="selection-rail core-rail mt-3 grid grid-cols-5 gap-1.5 md:mt-5 md:grid-cols-1 md:gap-2">
            {CORES.map((c) => {
              const active = c.id === sel;
              return (
                <button
                  key={c.id}
                  title={c.name}
                  onClick={() => { sfx.click(); setSel(c.id); }}
                  className={`selection-option flex flex-col items-center justify-center gap-1 border p-1.5 text-center transition active:scale-[.98] md:flex-row md:justify-start md:gap-3 md:p-2 md:text-left ${active ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/8' : 'border-[#86a6a8]/14 bg-black/10 hover:border-[#86a6a8]/35'}`}
                >
                  <CoreGlyph id={c.id} color={active ? c.color : '#607e80'} className="h-10 w-10 shrink-0 md:h-12 md:w-12" />
                  <span className="selection-option-label hidden min-w-0 md:block"><span className={`font-display block truncate text-xs font-bold ${active ? 'text-[#dff7ef]' : 'text-[#86a6a8]'}`}>{c.name}</span><span className="font-display mt-1 block text-[8px] tracking-[.13em] text-[#607e80]">{c.en}</span></span>
                </button>
              );
            })}
          </div>
        </aside>

        <section key={core.id} className="selection-detail anim-pop flex min-h-0 flex-col p-4 md:min-h-[540px] md:p-8">
          <div className="flex items-start gap-4 md:gap-5">
            <CoreGlyph id={core.id} color={core.color} className="h-16 w-16 shrink-0 md:h-28 md:w-28" />
            <div className="min-w-0 flex-1">
              <p className="hud-label">{core.en}</p>
              <h3 className="font-display mt-1 text-2xl font-black text-[#dff7ef] md:mt-2 md:text-3xl">{core.name}</h3>
              <p className="mt-1 text-xs leading-5 text-[#a9c3c1] md:mt-3 md:text-sm md:leading-6">{core.tagline}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-2 md:mt-6 md:grid-cols-2 md:gap-3">
            <div className="border border-[#86a6a8]/16 bg-white/[.025] p-3 md:p-4">
              <p className="hud-label" style={{ color: core.color }}>核心技 · Q</p>
              <p className="mt-1 text-xs leading-5 text-[#dff7ef] md:mt-2 md:text-sm md:leading-6">{core.active}</p>
            </div>
            <div className="border border-[#86a6a8]/16 bg-white/[.025] p-3 md:p-4">
              <p className="hud-label">常驻被动</p>
              <p className="mt-1 text-xs leading-5 text-[#a9c3c1] md:mt-2 md:text-sm md:leading-6">{core.passive}</p>
            </div>
          </div>

          <div className="selection-desktop-only mt-5 hidden md:block">
            <p className="hud-label">共鸣方向</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {core.resonant.map((label) => <span key={label} className="border px-2 py-1 text-[10px] font-bold" style={{ borderColor: core.color + '44', color: core.color, background: core.color + '0d' }}>{label}</span>)}
            </div>
          </div>

          <div className="selection-desktop-only mt-5 hidden gap-px bg-[#86a6a8]/12 md:grid md:grid-cols-2">
            <div className="bg-[#071a22] p-4 text-xs leading-5 text-[#a9c3c1]"><span className="font-display mr-2 font-black text-[#5cf0c2]">T2 / {RESONANCE_T2}</span>{core.tier2}</div>
            <div className="bg-[#071a22] p-4 text-xs leading-5 text-[#a9c3c1]"><span className="font-display mr-2 font-black text-[#c6a968]">T3 / {RESONANCE_T3}</span>{core.tier3}</div>
          </div>

          <div className="mt-4 flex gap-2 md:mt-auto md:pt-6">
            <NeonButton onClick={() => onPick(core.id)} className="flex-1">确认核心 · 下一步 →</NeonButton>
            <NeonButton variant="ghost" onClick={onBack}>返回</NeonButton>
          </div>
        </section>
      </Panel>
    </div>
  );
}

export function VictoryScreen({
  score,
  time,
  onEndless,
  onFinish,
}: {
  score: number;
  time: number;
  onEndless: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="flow-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#02100a]/80 p-4 backdrop-blur-sm">
      <Panel className="anim-pop w-full max-w-md border-emerald-300/40 p-7 text-center shadow-[0_0_70px_-10px_rgba(52,211,153,0.6)]">
        <p className="font-display text-[11px] tracking-[0.5em] text-emerald-300/80 uppercase">Abyss Cleared</p>
        <h2 className="font-display mt-1 text-4xl font-black tracking-[0.2em] text-emerald-300 drop-shadow-[0_0_24px_rgba(52,211,153,0.8)]">
          深渊征服!
        </h2>
        <p className="mt-2 text-sm text-slate-300">15 波全部清除，深渊之心已被击碎。</p>
        <div className="mt-5 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">通关得分</div>
            <div className="font-display text-2xl font-black tabular-nums text-amber-300 drop-shadow-[0_0_14px_rgba(252,211,77,0.6)]">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">通关用时</div>
            <div className="font-display text-2xl font-black tabular-nums text-white">{formatTime(time)}</div>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-3">
          <NeonButton onClick={onEndless}>∞ 挑战无尽深渊</NeonButton>
          <p className="-mt-1 text-[11px] text-slate-500">无尽模式敌人指数强化，检验构筑极限</p>
          <NeonButton variant="ghost" onClick={onFinish}>结算战绩</NeonButton>
        </div>
      </Panel>
    </div>
  );
}

export function EnchantSelectScreen({
  weaponKind,
  levels,
  wave,
  onPick,
}: {
  weaponKind: string;
  levels: Record<string, number>;
  wave: number;
  onPick: (id: string) => void;
}) {
  const available = ENCHANTS.filter((e) => (levels[e.id] ?? 0) < e.max);
  const [offerIds] = useState(() => [...available].sort(() => Math.random() - 0.5).slice(0, 3).map((e) => e.id));
  const offers = ENCHANTS.filter((e) => offerIds.includes(e.id));
  const [sel, setSel] = useState(offers[0]?.id ?? available[0]?.id ?? ENCHANTS[0].id);
  const ench = offers.find((e) => e.id === sel) ?? offers[0] ?? available[0] ?? ENCHANTS[0];
  return (
    <div className="flow-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3 backdrop-blur-md">
      <div className="w-full max-w-3xl">
        <div className="anim-in mb-3 text-center">
          <p className="font-display text-[11px] tracking-[0.5em] text-fuchsia-300 uppercase anim-glow">Enchant Forge</p>
          <h2 className="font-display text-3xl font-black tracking-widest text-white sm:text-4xl">元素附魔</h2>
          <p className="mt-1 text-xs text-slate-400">给武器附魔一种元素效果。同一种附魔在任何武器上都有效，但表现形式不同。</p>
          <div className="font-display mt-2 inline-flex rounded-full border border-fuchsia-300/25 bg-fuchsia-400/10 px-3 py-1 text-[10px] font-bold tracking-[0.22em] text-fuchsia-200 uppercase">
            奖励步骤 1/{wave % 5 === 0 ? 3 : 2} · 附魔后继续选择{wave % 5 === 0 ? '遗物与' : ''}技能 / 商店
          </div>
        </div>

        <div className="mx-auto grid max-w-xl grid-cols-3 gap-2">
          {offers.map((e) => {
            const active = e.id === sel;
            const current = levels[e.id] ?? 0;
            const maxed = current >= e.max;
            return (
              <button
                key={e.id}
                disabled={maxed}
                onClick={() => { if (!maxed) { sfx.click(); setSel(e.id); } }}
                className={`relative flex flex-col items-center rounded-xl border-2 px-1 py-3 transition active:scale-95 ${
                  maxed ? 'cursor-not-allowed border-white/5 bg-black/20 opacity-35' : active ? 'bg-white/10' : 'border-white/10 bg-black/40 hover:border-white/25'
                }`}
                style={active ? { borderColor: e.color, boxShadow: `0 0 24px -4px ${e.color}` } : { borderColor: 'rgba(255,255,255,0.08)' }}
              >
                <span className="text-3xl leading-none mb-1" style={{ textShadow: `0 0 16px ${e.color}` }}>{e.icon}</span>
                <span className={`font-display text-xs font-bold ${active ? 'text-white' : 'text-slate-400'}`}>{e.name}</span>
                <span className="mt-1 text-[9px] text-slate-500">{maxed ? '已满级' : `Lv.${current}/${e.max}`}</span>
              </button>
            );
          })}
        </div>

        <div
          key={ench.id}
          className="anim-pop mt-4 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-5"
          style={{ borderColor: ench.color + '66' }}
        >
          <div className="flex items-start gap-4">
            <div
              className="flex h-16 w-14 shrink-0 items-center justify-center rounded-xl text-4xl"
              style={{ background: ench.color + '18', color: ench.color, boxShadow: `inset 0 0 20px ${ench.color}22` }}
            >
              {ench.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-black text-white">{ench.name}</div>
              <div className="text-sm leading-relaxed text-slate-300 mt-1 bg-white/5 border border-white/5 p-3 rounded-lg">{ench.desc}</div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-3">
            <div className="font-display mb-2 text-[10px] tracking-[0.28em] text-slate-500 uppercase">
              当前武器表现
            </div>
            <div className="text-sm font-bold" style={{ color: ench.color }}>
              {ench.weaponDesc[weaponKind] ?? ench.desc}
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              当前 Lv.{levels[ench.id] ?? 0} → 选择后 Lv.{Math.min(ench.max, (levels[ench.id] ?? 0) + 1)} / {ench.max}
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <NeonButton onClick={() => onPick(ench.id)} className="flex-1 anim-glow">
            ▶ 附魔融合
          </NeonButton>
        </div>
      </div>
    </div>
  );
}

export function RelicSelectScreen({ offers, onPick }: { offers: Relic[]; onPick: (id: string) => void }) {
  const [sel, setSel] = useState(offers[0]?.id || '');
  const relic = offers.find((r) => r.id === sel) || offers[0];

  useEffect(() => {
    if (offers.length && !offers.some(o => o.id === sel)) {
      setSel(offers[0].id);
    }
  }, [offers, sel]);

  if (!relic) return null;

  return (
    <div className="flow-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3 backdrop-blur-md">
      <div className="w-full max-w-3xl">
        <div className="anim-in mb-3 text-center">
          <p className="font-display text-[11px] tracking-[0.5em] text-amber-300 uppercase anim-glow">Artifact Chamber</p>
          <h2 className="font-display text-3xl font-black tracking-widest text-white sm:text-4xl">深渊遗物</h2>
          <p className="mt-1 text-xs text-slate-400">击破领主或精英级守护，激活古老禁忌构筑。遗物自带独特的整场战局被动改变。</p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {offers.map((r) => {
            const active = r.id === sel;
            return (
              <button
                key={r.id}
                onClick={() => { sfx.click(); setSel(r.id); }}
                className={`relative flex flex-col items-center rounded-xl border-2 px-1 py-4 transition active:scale-95 ${
                  active ? 'bg-white/10' : 'border-white/10 bg-black/40 hover:border-white/25'
                }`}
                style={active ? { borderColor: r.color, boxShadow: `0 0 24px -4px ${r.color}` } : { borderColor: 'rgba(255,255,255,0.08)' }}
              >
                <span className="text-4xl leading-none mb-2" style={{ textShadow: `0 0 16px ${r.color}` }}>{r.icon}</span>
                <span className={`font-display text-sm font-bold truncate max-w-full px-1 ${active ? 'text-white' : 'text-slate-400'}`}>{r.name}</span>
                <span className={`font-display text-[9px] mt-1 tracking-widest uppercase ${r.rarity === 'legendary' ? 'text-rose-400' : 'text-amber-300'}`}>
                  {r.rarity === 'legendary' ? '传世' : '珍品'}
                </span>
              </button>
            );
          })}
        </div>

        <div
          key={relic.id}
          className="anim-pop mt-4 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-5"
          style={{ borderColor: relic.color + '66' }}
        >
          <div className="flex items-start gap-4">
            <div
              className="flex h-16 w-14 shrink-0 items-center justify-center rounded-xl text-4xl"
              style={{ background: relic.color + '18', color: relic.color, boxShadow: `inset 0 0 20px ${relic.color}22` }}
            >
              {relic.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-black text-white">{relic.name}</div>
              <div className="font-display text-[10px] tracking-[0.3em] uppercase mb-1" style={{ color: relic.color }}>
                {relic.rarity === 'legendary' ? 'LEGENDARY ARTIFACT' : 'RARE RELIC'}
              </div>
              <div className="text-sm leading-relaxed text-slate-300 bg-white/5 border border-white/5 p-3 rounded-lg">{relic.desc}</div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <NeonButton onClick={() => onPick(relic.id)} className="flex-1 anim-glow">
            ▶ 契约融合 · 激活遗物
          </NeonButton>
        </div>
      </div>
    </div>
  );
}

export function WeaponSelectScreen({ coreId, onPick, onBack }: { coreId: string; onPick: (id: string) => void; onBack: () => void }) {
  const core = CORE_MAP[coreId] ?? CORES[0];
  const [sel, setSel] = useState(core.recommendedWeapons[0] ?? WEAPONS[0].id);
  const wp = WEAPONS.find((w) => w.id === sel)!;
  const synergy = coreWeaponSynergy(core.id, wp.id);
  const synergyMeta = SYNERGY_META[synergy];
  return (
    <div className="selection-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#041016]/90 p-4 backdrop-blur-sm">
      <Panel className="selection-panel anim-in grid w-full max-w-5xl gap-0 md:grid-cols-[280px_1fr]">
        <aside className="selection-aside border-b border-[#86a6a8]/18 p-4 md:border-r md:border-b-0 md:p-6">
          <p className="hud-label">02 / 装备</p>
          <h2 className="font-display mt-1 text-2xl font-black tracking-[0.12em] text-[#dff7ef] md:mt-2 md:text-3xl">选择武器</h2>
          <p className="selection-description mt-1 text-[11px] leading-5 text-[#607e80] md:mt-2 md:text-xs">决定攻击距离与战斗节奏。</p>
          <div className="selection-rail weapon-rail mt-3 grid grid-cols-4 gap-1.5 md:mt-5 md:grid-cols-1 md:gap-2">
            {WEAPONS.map((w) => {
              const active = w.id === sel;
              const meta = SYNERGY_META[coreWeaponSynergy(core.id, w.id)];
              return (
                <button
                  key={w.id}
                  title={w.name}
                  onClick={() => { sfx.click(); setSel(w.id); }}
                  className={`selection-option flex flex-col items-center justify-center gap-1 border p-1.5 text-center transition active:scale-[.98] md:flex-row md:justify-start md:gap-3 md:p-2 md:text-left ${active ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/8' : 'border-[#86a6a8]/14 bg-black/10 hover:border-[#86a6a8]/35'}`}
                >
                  <WeaponGlyph kind={w.kind} color={active ? '#5cf0c2' : '#607e80'} className="h-10 w-10 shrink-0 md:h-12 md:w-12" />
                  <span className="selection-option-label hidden min-w-0 md:block">
                    <span className={`font-display block truncate text-xs font-bold ${active ? 'text-[#dff7ef]' : 'text-[#86a6a8]'}`}>{w.name}</span>
                    <span className="font-display mt-1 block text-[8px] font-bold tracking-[.12em]" style={{ color: meta.color }}>{meta.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section key={wp.id} className="selection-detail anim-pop flex min-h-0 flex-col p-4 md:min-h-[540px] md:p-8">
          <div className="flex items-start gap-4 md:gap-5">
            <WeaponGlyph kind={wp.kind} color={wp.color} className="h-16 w-16 shrink-0 md:h-28 md:w-28" />
            <div className="min-w-0 flex-1">
              <p className="hud-label">{wp.styleDesc}</p>
              <h3 className="font-display mt-1 text-2xl font-black text-[#dff7ef] md:mt-2 md:text-3xl">{wp.name}</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-[#a9c3c1] md:mt-3 md:text-sm md:leading-6">{wp.desc}</p>
            </div>
          </div>

          <div className="weapon-stats mt-4 grid grid-cols-4 border-y border-[#86a6a8]/16 py-2 md:mt-6 md:py-3">
            {[
              ['伤害', wp.baseDmg],
              ['频率', `${wp.fireRate}/s`],
              ['冲刺冷却', `${wp.dashCd}s`],
              ['冲刺距离', wp.dashDist],
            ].map(([label, value]) => (
              <div key={label} className="border-r border-[#86a6a8]/12 px-2 text-center last:border-r-0">
                <p className="hud-label">{label}</p>
                <p className="font-display mt-1 text-sm font-black text-[#dff7ef] md:text-lg">{value}</p>
              </div>
            ))}
          </div>

          <div className="weapon-analysis mt-4 grid gap-2 md:mt-5 md:grid-cols-[1fr_1.2fr] md:gap-3">
            <div className="selection-desktop-only hidden border border-[#86a6a8]/16 bg-white/[.025] p-4 md:block">
              <p className="hud-label">战斗特性</p>
              <ul className="mt-3 space-y-2 text-xs leading-5 text-[#a9c3c1]">
                {wp.traits.map((trait) => <li key={trait} className="flex gap-2"><span style={{ color: wp.color }}>／</span><span>{trait}</span></li>)}
              </ul>
            </div>
            <div className="border p-3 md:p-4" style={{ borderColor: synergyMeta.color + '55', background: synergyMeta.color + '0d' }}>
              <div className="flex items-center gap-2">
                <span className="font-display border px-2 py-1 text-[9px] font-black tracking-wider" style={{ borderColor: synergyMeta.color + '66', color: synergyMeta.color }}>{synergyMeta.label}协同</span>
                <span className="font-display text-[9px] tracking-wider" style={{ color: synergyMeta.color }}>{synergyMeta.desc}</span>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-[#a9c3c1] md:mt-3 md:text-xs"><span className="font-bold text-[#dff7ef]">与「{core.name}」：</span>{core.pairing[wp.id]}</p>
              {wp.kind === 'melee' && <p className="mt-3 border-l-2 border-[#5cf0c2] pl-3 text-xs leading-5 text-[#9df7dc]">实体光刃具备三段刀轨；按 J 可主动挥砍、格挡并反射敌弹。</p>}
              {wp.kind === 'laser' && <p className="mt-3 border-l-2 pl-3 text-xs leading-5 text-[#a9c3c1]" style={{ borderColor: wp.color }}>蓄力 → 持续光束 → 后摇。开火期间大幅减速。</p>}
            </div>
          </div>

          <div className="mt-4 flex gap-2 md:mt-auto md:pt-6">
            <NeonButton onClick={() => onPick(wp.id)} className="flex-1">装备并出击 →</NeonButton>
            <NeonButton variant="ghost" onClick={onBack}>上一步</NeonButton>
          </div>
        </section>
      </Panel>
    </div>
  );
}

export function UpgradeScreen({
  upgrades,
  wave,
  levels,
  rerolls,
  gold,
  rerollCost,
  shop,
  coreId,
  onReroll,
  onBuyShop,
  onPick,
}: {
  upgrades: Upgrade[];
  wave: number;
  levels: Record<string, number>;
  rerolls: number;
  gold: number;
  rerollCost: number;
  shop: ShopOffer[];
  coreId: string;
  onReroll: () => void;
  onBuyShop: (id: string) => void;
  onPick: (id: string) => void;
}) {
  return (
    <div className="flow-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/70 p-3 backdrop-blur-sm">
      <div className="w-full max-w-3xl">
        <div className="anim-in mb-4 text-center">
          <p className="font-display text-2xl font-black tracking-widest text-emerald-300 drop-shadow-[0_0_20px_rgba(74,222,128,0.6)]">
            第 {wave} 波 · 区域清除
          </p>
          <p className="text-sm tracking-[0.3em] text-cyan-200/60 uppercase">最终奖励步骤 · 先逛商店，再选择一项免费强化进入下一波</p>
          <div className="font-display mt-2 inline-flex rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-sm font-black tracking-widest text-amber-300">
            金币 {gold}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {upgrades.map((u, i) => {
            const st = rarityStyle[u.rarity];
            const cur = levels[u.id] ?? 0;
            const core = CORE_MAP[coreId];
            const resonant = !!core && u.tags.some((tag) => core.effectTypes.includes(tag));
            const layerLabel = u.layer === 'root' ? '开启路线' : u.layer === 'deepen' ? '路线深化' : '通用模组';
            return (
              <button
                key={u.id}
                onClick={() => {
                  sfx.click();
                  onPick(u.id);
                }}
                style={{ animationDelay: `${i * 70}ms` }}
                className={`anim-pop group relative cursor-pointer overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/90 p-5 text-left transition-transform hover:-translate-y-1 active:scale-95 ${st.ring}`}
              >
                <div
                  className="pointer-events-none absolute -top-16 -right-12 h-32 w-32 rounded-full opacity-25 blur-2xl transition group-hover:opacity-50"
                  style={{ background: u.color }}
                />
                <div className="flex items-center justify-between">
                  <span className="font-display text-xl font-black tracking-tight drop-shadow-[0_0_12px_rgba(255,255,255,0.35)]" style={{ color: u.color }}>
                    {u.icon}
                  </span>
                  <span className={`font-display text-[10px] tracking-[0.25em] uppercase ${st.text}`}>{st.label}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <span className={`font-display rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wider ${
                    u.layer === 'root' ? 'border-amber-300/35 bg-amber-400/10 text-amber-300' :
                    u.layer === 'deepen' ? 'border-fuchsia-300/35 bg-fuchsia-400/10 text-fuchsia-200' :
                    'border-white/15 bg-white/5 text-slate-400'
                  }`}>{layerLabel}</span>
                  {resonant && (
                    <span className="font-display rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wider" style={{ borderColor: core.color + '66', color: core.color, background: core.color + '14' }}>
                      核心共鸣 +1
                    </span>
                  )}
                </div>
                <h3 className="font-display mt-3 text-xl font-bold text-white">{u.name}</h3>
                <p className="mt-1 text-sm text-slate-300">{u.desc}</p>
                {u.synergy && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-cyan-200/80">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: u.color }} />
                    {u.synergy}
                  </div>
                )}
                <div className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase ${
                  u.cat === 'attack' ? 'bg-rose-500/15 text-rose-300' :
                  u.cat === 'defense' ? 'bg-emerald-500/15 text-emerald-300' :
                  u.cat === 'mobility' ? 'bg-sky-500/15 text-sky-300' : 'bg-violet-500/15 text-violet-300'
                }`}>{u.path ? (pathLabel[u.path] ?? u.path) : (u.cat === 'attack' ? '火力' : u.cat === 'defense' ? '生存' : u.cat === 'mobility' ? '机动' : '科技')}</div>
                {/* level pips */}
                <div className="mt-3 flex items-center gap-1">
                  {Array.from({ length: u.max }).map((_, j) => (
                    <span
                      key={j}
                      className="h-1.5 flex-1 rounded-full transition"
                      style={{
                        background: j < cur ? u.color : 'rgba(255,255,255,0.12)',
                        boxShadow: j < cur ? `0 0 6px ${u.color}` : 'none',
                      }}
                    />
                  ))}
                </div>
                <div className="font-display mt-3 flex justify-between text-xs tracking-[0.25em] text-slate-500 uppercase">
                  <span>
                    Lv.{cur} / {u.max}
                  </span>
                  <span>按 {i + 1} 选择</span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex justify-center">
          <button
            disabled={gold < rerollCost}
            onClick={onReroll}
            className="font-display cursor-pointer rounded-lg border border-fuchsia-300/35 bg-fuchsia-400/10 px-5 py-2 text-xs font-bold tracking-[0.24em] text-fuchsia-200 uppercase transition hover:bg-fuchsia-400/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            R · 重构牌面（{rerollCost} 金币）{rerolls > 0 ? ` · 老情报 ${rerolls}` : ''}
          </button>
        </div>
        <div className="mt-5 rounded-2xl border border-amber-300/15 bg-[#0b0b1e]/90 p-3">
          <div className="font-display mb-3 flex items-center justify-between text-xs tracking-[0.24em] text-amber-300/80 uppercase">
            <span>黑市商店 · Shop</span>
            <span className="text-slate-500">购买不结束回合</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {shop.map((o) => (
              <button
                key={o.id}
                disabled={o.sold || gold < o.cost}
                onClick={() => onBuyShop(o.id)}
                className={`relative overflow-hidden rounded-xl border p-3 text-left transition active:scale-95 disabled:cursor-not-allowed ${
                  o.sold ? 'border-slate-700 bg-slate-900/50 opacity-45' : gold >= o.cost ? 'border-amber-300/35 bg-amber-400/10 hover:bg-amber-400/15' : 'border-white/10 bg-white/5 opacity-55'
                }`}
              >
                <div className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full opacity-20 blur-xl" style={{ background: o.color }} />
                <div className="relative flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-xs font-black tracking-widest" style={{ color: o.color }}>{o.icon}</div>
                    <div className="mt-1 text-sm font-bold text-white">{o.title}</div>
                    <div className="mt-1 text-xs leading-snug text-slate-400">{o.desc}</div>
                  </div>
                  <div className="font-display shrink-0 rounded-full border border-amber-300/30 bg-black/25 px-2 py-0.5 text-xs font-black text-amber-300">
                    {o.sold ? '已售' : o.cost}
                  </div>
                </div>
                <div className={`font-display mt-2 text-[10px] tracking-[0.2em] uppercase ${o.kind === 'risk' ? 'text-rose-300' : o.kind === 'skill' ? 'text-cyan-300' : o.kind === 'status' ? 'text-emerald-300' : 'text-slate-500'}`}>
                  {o.kind === 'risk' ? '风险交易' : o.kind === 'skill' ? '技能' : o.kind === 'status' ? '状态' : '数值'}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PauseScreen({
  onResume,
  onRestart,
  onQuit,
}: {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#05050f]/75 p-4 backdrop-blur-sm">
      <Panel className="anim-pop w-full max-w-xs p-6 text-center">
        <h2 className="font-display text-3xl font-black tracking-[0.3em] text-cyan-200 uppercase">暂停</h2>
        <div className="mt-6 flex flex-col gap-3">
          <NeonButton onClick={onResume}>继续</NeonButton>
          <NeonButton variant="ghost" onClick={onRestart}>
            重新开始
          </NeonButton>
          <NeonButton variant="danger" onClick={onQuit}>
            返回主菜单
          </NeonButton>
        </div>
      </Panel>
    </div>
  );
}

function useCountUp(target: number, dur = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}

export function GameOverScreen({
  result,
  scores,
  isRecord,
  highlight,
  onRestart,
  onQuit,
}: {
  result: GameOverResult;
  scores: ScoreEntry[];
  isRecord: boolean;
  highlight?: number;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const shown = useCountUp(result.score);
  const waveRef = useRef(result.wave);
  waveRef.current = result.wave;
  return (
    <div className="flow-shell flex h-full w-full items-start justify-center overflow-y-auto bg-[#12000a]/70 p-3 backdrop-blur-sm">
      <Panel className="anim-in w-full max-w-md border-rose-400/30 p-6 shadow-[0_0_70px_-10px_rgba(255,46,99,0.5)]">
        <h2 className="font-display anim-shake text-center text-4xl font-black tracking-[0.25em] text-rose-400 uppercase drop-shadow-[0_0_20px_rgba(255,46,99,0.7)]">
          信号中断
        </h2>
        {isRecord && (
          <p className="font-display anim-glow mt-2 text-center text-sm tracking-[0.3em] text-amber-300 uppercase">
            ★ 新纪录 ★
          </p>
        )}
        {result.cheated && (
          <p className="font-display mt-2 text-center text-xs font-bold tracking-[0.24em] text-amber-300 uppercase">
            开发者模式 · 本局不计入排行榜
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">得分</div>
            <div className="font-display text-2xl font-black tabular-nums text-amber-300 drop-shadow-[0_0_14px_rgba(252,211,77,0.6)]">
              {shown.toLocaleString()}
            </div>
          </div>
          <Stat label="到达波次" value={`${result.wave}`} />
          <Stat label="击杀" value={`${result.kills}`} />
          <Stat label="存活" value={formatTime(result.time)} />
        </div>
        <div className="mt-4 rounded-xl border border-amber-300/15 bg-amber-400/5 px-3 py-2 text-center">
          <div className="font-display text-[10px] tracking-[0.28em] text-amber-300/70 uppercase">本局羁绊</div>
          {result.synergies.length ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {result.synergies.map((s) => (
                <span key={s} className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-xs font-bold text-amber-100">
                  {s}
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-1 text-xs text-slate-500">尚未形成羁绊，下局试试追踪+连锁或冲刺三件套。</div>
          )}
        </div>
        <div className="mt-5 flex gap-3">
          <NeonButton onClick={onRestart} className="flex-1">
            ↻ 再来一局
          </NeonButton>
          <NeonButton variant="ghost" onClick={onQuit}>
            菜单
          </NeonButton>
        </div>
        <p className="mt-2 text-center text-xs tracking-widest text-slate-500 uppercase">按 Enter 立即重开</p>
        <div className="mt-5">
          <ScoreTable scores={scores} highlight={highlight} />
        </div>
      </Panel>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
      <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">{label}</div>
      <div className="font-display text-2xl font-black tabular-nums text-white">{value}</div>
    </div>
  );
}
