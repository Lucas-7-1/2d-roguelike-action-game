import { useEffect, useRef, useState } from 'react';
import type { Upgrade } from '../game/upgrades';
import type { GameOverResult, ShopOffer } from '../game/engine';
import { CORES, CORE_MAP, RESONANCE_T2, RESONANCE_T3, coreWeaponSynergy, SYNERGY_META } from '../game/cores';
import { WEAPONS } from '../game/weapons';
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
      className={`relative overflow-hidden rounded-2xl border border-cyan-300/20 bg-[#0b0b1e]/85 shadow-[0_0_60px_-12px_rgba(126,249,224,0.35)] backdrop-blur-md ${className}`}
    >
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-40" />
      <div className="relative">{children}</div>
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
      ? 'bg-gradient-to-r from-cyan-400 to-emerald-300 text-[#04121a] shadow-[0_0_28px_-4px_rgba(126,249,224,0.8)] hover:brightness-110'
      : variant === 'danger'
        ? 'border border-rose-400/60 text-rose-200 hover:bg-rose-500/15'
        : 'border border-cyan-300/40 text-cyan-100 hover:bg-cyan-400/10';
  return (
    <button
      onClick={() => {
        sfx.unlock();
        sfx.click();
        onClick();
      }}
      className={`font-display cursor-pointer rounded-xl px-6 py-3 text-lg font-bold tracking-widest uppercase transition active:scale-95 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function ScoreTable({ scores, highlight }: { scores: ScoreEntry[]; highlight?: number }) {
  return (
    <div className="w-full">
      <div className="font-display mb-2 flex items-center gap-2 text-xs tracking-[0.3em] text-cyan-300/70 uppercase">
        <span className="h-px flex-1 bg-cyan-300/20" />
        名人堂 · HALL OF FAME
        <span className="h-px flex-1 bg-cyan-300/20" />
      </div>
      {scores.length === 0 ? (
        <p className="py-3 text-center text-sm text-slate-400">还没有记录，成为第一个传说。</p>
      ) : (
        <ul className="space-y-1">
          {scores.slice(0, 5).map((s, i) => {
            const isNew = highlight !== undefined && s.date === highlight;
            return (
              <li
                key={s.date + '-' + i}
                className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${
                  isNew ? 'bg-cyan-400/15 text-cyan-100 ring-1 ring-cyan-300/50' : 'text-slate-300 odd:bg-white/5'
                }`}
              >
                <span className={`font-display w-6 text-lg font-bold ${i === 0 ? 'text-amber-300' : 'text-slate-500'}`}>
                  {i + 1}
                </span>
                <span className="font-display flex-1 text-lg font-bold tabular-nums text-white">
                  {s.score.toLocaleString()}
                </span>
                <span className="text-xs text-cyan-300/80">第 {s.wave} 波</span>
                <span className="w-12 text-right text-xs tabular-nums text-slate-400">{formatTime(s.time)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------- enemy codex shapes (inline SVG) ---------- */

function EnemyGlyph({ sides, color }: { sides: number; color: string }) {
  const pts = [];
  if (sides === 0) {
    return (
      <svg viewBox="0 0 40 40" className="h-9 w-9">
        <circle cx="20" cy="20" r="12" fill={color} opacity="0.9" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <circle cx="20" cy="20" r="5" fill="#fff" opacity="0.7" />
      </svg>
    );
  }
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    pts.push(`${20 + Math.cos(a) * 13},${20 + Math.sin(a) * 13}`);
  }
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9">
      <polygon
        points={pts.join(' ')}
        fill={color}
        stroke="#fff"
        strokeOpacity="0.5"
        strokeWidth="1.5"
        style={{ filter: `drop-shadow(0 0 6px ${color})` }}
      />
    </svg>
  );
}

const BESTIARY: { name: string; sides: number; color: string; desc: string }[] = [
  { name: '追猎者', sides: 3, color: '#ff4d6d', desc: '成群逼近' },
  { name: '疾行者', sides: 3, color: '#ffd166', desc: '高速蛇形' },
  { name: '织网者', sides: 5, color: '#c77dff', desc: '远程弹幕' },
  { name: '重装者', sides: 4, color: '#ff7b29', desc: '皮糙肉厚' },
  { name: '自爆客', sides: 0, color: '#ff5ea8', desc: '近身殉爆' },
  { name: '深渊领主', sides: 6, color: '#ff2e63', desc: '每 5 波降临' },
];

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
    <div className="anim-in flex h-full w-full items-start justify-center overflow-y-auto p-3 sm:items-center">
      <Panel className="w-full max-w-lg p-5 sm:p-7">
        <div className="relative">
          <p className="font-display text-[11px] tracking-[0.5em] text-fuchsia-300/80 uppercase">Roguelite Arena</p>
          <h1
            className="glitch font-display mt-1 bg-gradient-to-b from-white via-cyan-200 to-cyan-500 bg-clip-text text-5xl font-black tracking-wider text-transparent drop-shadow-[0_0_25px_rgba(126,249,224,0.5)] sm:text-6xl"
            data-text="霓虹深渊"
          >
            霓虹深渊
          </h1>
          <p className="font-display mt-1 text-sm tracking-[0.35em] text-cyan-200/60 uppercase">Neon Abyss Rogue</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 text-sm text-slate-300">
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <span className="text-cyan-300">WASD / ←↑↓→</span>
            <br />
            移动（自动开火）
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <span className="text-cyan-300">空格 / 点击右侧</span>
            <br />
            无敌冲刺斩击
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <span className="text-cyan-300">左侧拖拽</span>
            <br />
            移动摇杆（手机）
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <span className="text-cyan-300">ESC / P</span>
            <br />
            暂停
          </div>
        </div>

        <div className="font-display mt-2 text-center text-xs tracking-[0.2em] text-emerald-200/75 uppercase">
          Q / E / Shift · 充满后释放全屏超载爆发
        </div>

        {/* codex */}
        <div className="mt-4">
          <div className="font-display mb-1.5 text-[10px] tracking-[0.35em] text-slate-500 uppercase">
            威胁图鉴 · Codex
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {BESTIARY.map((b) => (
              <div
                key={b.name}
                className="group flex flex-col items-center rounded-lg border border-white/10 bg-black/30 px-1 py-2 transition hover:-translate-y-0.5 hover:border-white/25"
              >
                <EnemyGlyph sides={b.sides} color={b.color} />
                <span className="mt-1 text-xs font-bold text-slate-200">{b.name}</span>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">{b.desc}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-amber-300/20 bg-amber-400/5 px-3 py-2 text-center text-xs text-amber-200/80">
          <span className="font-bold text-amber-300">新机制：</span> 危险禁区（持续灼烧） · 完美闪避（Q前瞬闪可时停回能） · 处决（残血增伤） · 挑战奖励（无伤/限时/连杀）
        </div>
        <p className="mt-3 text-center text-sm text-slate-400">
          清除每一波敌人，选择强化，活到第 <span className="text-amber-300">5 / 10 / 15</span> 波挑战首领。
        </p>

        <div className="mt-5 flex justify-center">
          <NeonButton onClick={onStart} className="w-full anim-glow">
            ▶ 开始闯关
          </NeonButton>
        </div>
        <div className="mt-2 flex items-center justify-center gap-3 text-xs tracking-widest text-slate-500 uppercase">
          <span>按 Enter 快速开始</span>
          <span className="text-slate-700">·</span>
          <button
            onClick={() => {
              sfx.unlock();
              sfx.click();
              onToggleCheat();
            }}
            className={`cursor-pointer rounded-full border px-3 py-1 font-bold transition active:scale-95 ${
              cheat
                ? 'border-amber-300/70 bg-amber-400/15 text-amber-300 anim-glow'
                : 'border-white/15 text-slate-400 hover:border-cyan-300/40 hover:text-cyan-200'
            }`}
          >
            {cheat ? '★ 作弊已开启' : '开发者模式'}
          </button>
        </div>
        <p className="mt-1 text-center text-[10px] tracking-widest text-slate-600 uppercase">
          作弊模式：无敌、三倍射速、必定暴击、无限超载 · ↑↑↓↓←→←→ B A
        </p>

        <div className="mt-5">
          <ScoreTable scores={scores} />
        </div>
      </Panel>
    </div>
  );
}

export function CoreSelectScreen({ onPick, onBack }: { onPick: (id: string) => void; onBack: () => void }) {
  const [sel, setSel] = useState(CORES[0].id);
  const core = CORES.find((c) => c.id === sel)!;
  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/85 p-3 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-3xl">
        <div className="anim-in mb-3 text-center">
          <p className="font-display text-[11px] tracking-[0.5em] text-fuchsia-300/80 uppercase">Choose Your Core</p>
          <h2 className="font-display text-3xl font-black tracking-widest text-white sm:text-4xl">选择核心</h2>
          <p className="mt-1 text-xs text-slate-400">核心 = 你的大招与流派。局内的模组（小技能）会与核心共鸣，越共鸣越爆炸。</p>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {CORES.map((c) => {
            const active = c.id === sel;
            return (
              <button
                key={c.id}
                onClick={() => { sfx.click(); setSel(c.id); }}
                className={`relative flex flex-col items-center rounded-xl border-2 px-1 py-2.5 transition active:scale-95 ${
                  active ? 'bg-white/10' : 'border-white/10 bg-black/30 hover:border-white/25'
                }`}
                style={active ? { borderColor: c.color, boxShadow: `0 0 22px -6px ${c.color}` } : undefined}
              >
                <span className="text-2xl leading-none" style={{ color: c.color, textShadow: `0 0 14px ${c.color}` }}>{c.icon}</span>
                <span className={`font-display mt-1 text-[10px] font-bold sm:text-xs ${active ? 'text-white' : 'text-slate-400'}`}>{c.name}</span>
              </button>
            );
          })}
        </div>

        <div
          key={core.id}
          className="anim-pop mt-3 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-4 sm:p-5"
          style={{ borderColor: core.color + '66' }}
        >
          <div className="flex items-start gap-3">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-3xl"
              style={{ background: core.color + '22', color: core.color, boxShadow: `inset 0 0 20px ${core.color}44` }}
            >
              {core.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-black text-white">{core.name}</div>
              <div className="font-display text-[10px] tracking-[0.3em] uppercase" style={{ color: core.color }}>{core.en}</div>
              <div className="mt-0.5 text-sm text-slate-300">{core.tagline}</div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5 text-sm">
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
              <span className="font-display mr-2 text-[10px] tracking-widest uppercase" style={{ color: core.color }}>大招</span>
              <span className="text-slate-200">{core.active}</span>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
              <span className="font-display mr-2 text-[10px] tracking-widest text-slate-400 uppercase">被动</span>
              <span className="text-slate-300">{core.passive}</span>
            </div>
          </div>

          <div className="mt-3">
            <div className="font-display mb-1.5 text-[10px] tracking-[0.28em] text-slate-500 uppercase">
              共鸣模组 · 拿到即累积共鸣
            </div>
            <div className="flex flex-wrap gap-1.5">
              {core.resonant.map((label) => (
                <span
                  key={label}
                  className="rounded-full border px-2 py-0.5 text-[11px] font-bold"
                  style={{ borderColor: core.color + '55', color: core.color, background: core.color + '14' }}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            <div className="rounded-lg border border-cyan-300/20 bg-cyan-400/5 px-3 py-2 text-xs text-cyan-100">
              <span className="font-display mr-1.5 font-black">T2</span>
              <span className="text-slate-400">（{RESONANCE_T2} 共鸣）</span>
              <div className="mt-0.5 text-slate-300">{core.tier2}</div>
            </div>
            <div className="rounded-lg border border-amber-300/25 bg-amber-400/5 px-3 py-2 text-xs text-amber-100">
              <span className="font-display mr-1.5 font-black">T3</span>
              <span className="text-slate-400">（{RESONANCE_T3} 共鸣）</span>
              <div className="mt-0.5 text-slate-300">{core.tier3}</div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <NeonButton onClick={() => onPick(core.id)} className="flex-1">
            下一步：选择武器 ➔
          </NeonButton>
          <NeonButton variant="ghost" onClick={onBack}>返回</NeonButton>
        </div>
      </div>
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
    <div className="flex h-full w-full items-center justify-center bg-[#02100a]/80 p-4 backdrop-blur-sm">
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
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3 backdrop-blur-md sm:items-center">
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
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3 backdrop-blur-md sm:items-center">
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
  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/85 p-3 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-3xl">
        <div className="anim-in mb-3 text-center">
          <p className="font-display text-[11px] tracking-[0.5em] text-fuchsia-300/80 uppercase">Equip Your Weapon</p>
          <h2 className="font-display text-3xl font-black tracking-widest text-white sm:text-4xl">选择武器</h2>
          <p className="mt-1 text-xs text-slate-400">武器改变你的攻击模式与位移性能。近战具备高额伤害与子弹反弹机制。</p>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {WEAPONS.map((w) => {
            const active = w.id === sel;
            return (
              <button
                key={w.id}
                onClick={() => { sfx.click(); setSel(w.id); }}
                className={`relative flex flex-col items-center rounded-xl border-2 px-1 py-3 transition active:scale-95 ${
                  active ? 'bg-white/10' : 'border-white/10 bg-black/30 hover:border-white/25'
                }`}
                style={active ? { borderColor: w.color, boxShadow: `0 0 22px -6px ${w.color}` } : undefined}
              >
                <span className="text-3xl leading-none" style={{ color: w.color, textShadow: `0 0 14px ${w.color}` }}>{w.icon}</span>
                <span className={`font-display mt-2 text-xs font-bold ${active ? 'text-white' : 'text-slate-400'}`}>{w.name}</span>
                {(() => {
                  const lv = coreWeaponSynergy(core.id, w.id);
                  const meta = SYNERGY_META[lv];
                  return (
                    <span
                      className="font-display mt-1 rounded-full border px-1.5 py-0.5 text-[8px] font-bold tracking-wider"
                      style={{ borderColor: meta.color + '55', color: meta.color, background: meta.color + '18' }}
                    >
                      {lv === 'synced' ? '★同频' : meta.label}
                    </span>
                  );
                })()}
              </button>
            );
          })}
        </div>

        <div
          key={wp.id}
          className="anim-pop mt-3 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-4 sm:p-5"
          style={{ borderColor: wp.color + '66' }}
        >
          <div className="flex items-start gap-3">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-3xl"
              style={{ background: wp.color + '22', color: wp.color, boxShadow: `inset 0 0 20px ${wp.color}44` }}
            >
              {wp.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-black text-white">{wp.name}</div>
              <div className="font-display text-[10px] tracking-[0.3em] uppercase" style={{ color: wp.color }}>{wp.styleDesc}</div>
              <div className="mt-0.5 text-sm text-slate-300">{wp.desc}</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center">
              <div className="text-[10px] text-slate-500 uppercase">基础伤害</div>
              <div className="font-display text-lg font-black text-white">{wp.baseDmg}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center">
              <div className="text-[10px] text-slate-500 uppercase">基础射速</div>
              <div className="font-display text-lg font-black text-white">{wp.fireRate}/s</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center">
              <div className="text-[10px] text-slate-500 uppercase">冲刺冷却</div>
              <div className="font-display text-lg font-black text-white">{wp.dashCd}s</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center">
              <div className="text-[10px] text-slate-500 uppercase">冲刺距离</div>
              <div className="font-display text-lg font-black text-white">{wp.dashDist}px</div>
            </div>
          </div>

          <div className="mt-3 space-y-1 text-xs">
            {(() => {
              const lv = coreWeaponSynergy(core.id, wp.id);
              const meta = SYNERGY_META[lv];
              return (
                <div className="rounded-lg border px-3 py-2" style={{ borderColor: meta.color + '55', background: meta.color + '12' }}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-display rounded px-1.5 py-0.5 text-[10px] font-black tracking-wider" style={{ color: '#0a0a1f', background: meta.color }}>
                      {meta.label}协同
                    </span>
                    <span className="font-display text-[10px]" style={{ color: meta.color }}>{meta.desc}</span>
                  </div>
                  <div className="text-slate-300"><span className="font-bold">与「{core.name}」：</span>{core.pairing[wp.id]}</div>
                </div>
              );
            })()}
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
              <div className="mb-1 font-display text-[10px] tracking-[0.24em] text-slate-500 uppercase">核心特性</div>
              <ul className="space-y-0.5">
                {wp.traits.map((t) => (
                  <li key={t} className="flex items-start gap-1.5 text-slate-300">
                    <span style={{ color: wp.color }}>▸</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            {wp.kind === 'melee' && (
              <div className="rounded-lg border border-emerald-300/20 bg-emerald-400/5 px-3 py-2 text-emerald-300">
                ⭐ <span className="font-bold">操作提示：</span>自动挥砍会在「敌人 / 敌弹 / 爆炸桶 / 塔柱」进入范围时触发；也可按 <span className="font-bold">J</span> 键（手机点攻击键）主动挥砍格挡。
              </div>
            )}
            {wp.kind === 'laser' && (
              <div className="rounded-lg border border-violet-300/25 bg-violet-400/5 px-3 py-2 text-violet-200">
                ⭐ <span className="font-bold">节奏提示：</span>蓄力 → 持续光束 → 后摇。光束期间移速大幅下降，需要提前用身体对准敌群，是四把武器里风险最高、上限也最高的一把。
              </div>
            )}
            {(wp.kind === 'shotgun' || wp.kind === 'rifle') && (
              <div className="rounded-lg border border-cyan-300/20 bg-cyan-400/5 px-3 py-2 text-cyan-300">
                ⭐ <span className="font-bold">远程专属：</span>安全的远程输出，冲刺距离更长但冷却较长，冲刺默认无伤害（相位斩击可激活）。
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <NeonButton onClick={() => onPick(wp.id)} className="flex-1">
            ▶ 装备武器出击
          </NeonButton>
          <NeonButton variant="ghost" onClick={onBack}>上一步</NeonButton>
        </div>
      </div>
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
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/70 p-3 backdrop-blur-sm sm:items-center">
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
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-[#12000a]/70 p-3 backdrop-blur-sm sm:items-center">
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
