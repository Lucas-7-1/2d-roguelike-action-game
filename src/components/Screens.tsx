import { useEffect, useMemo, useRef, useState } from 'react';
import { UPGRADES, type Upgrade } from '../game/upgrades';
import type { GameOverResult, ShopOffer } from '../game/engine';
import { CORES, CORE_MAP, RESONANCE_T2, RESONANCE_T3, coreWeaponSynergy, SYNERGY_META } from '../game/cores';
import { WEAPONS, type WeaponKind } from '../game/weapons';
import { RELIC_MAP, type Relic } from '../game/relics';
import { ENCHANTS, ENCHANT_MAP } from '../game/enchants';
import { formatTime, loadMeta, metaPerks, type MetaData, type ScoreEntry } from '../game/storage';
import { CHARACTERS, CHARACTER_MAP, describeStatBias, isCharacterUnlocked } from '../game/characters';
import { TALENT_MAP, TALENT_ROOT_ID, WEAPON_ROUTES, getTalentNodes, canUnlock, talentCost } from '../game/talent-graph';
import { TalentRenderer } from '../game/talent-canvas';
import { sfx } from '../game/sfx';
import { GameIcon, ShopIcon } from './GameIcon';

const rarityStyle: Record<Upgrade['rarity'], { ring: string; label: string; text: string }> = {
  common: { ring: 'border-cyan-400/40 hover:border-cyan-300', label: '常见', text: 'text-cyan-300' },
  rare: { ring: 'border-fuchsia-400/50 hover:border-fuchsia-300 neon-btn-magenta', label: '稀有', text: 'text-fuchsia-300' },
  epic: { ring: 'border-amber-400/60 hover:border-amber-300 neon-btn-reward', label: '史诗', text: 'text-amber-300' },
};

const pathLabel: Record<string, string> = {
  tempo: '连斩流', guard: '格挡流', vampire: '吸血流', dash: '冲刺流',
  barrage: '弹幕流', pointblank: '贴脸流', slug: '独头流',
  guided: '追踪流', chain: '连锁流', ricochet: '弹射流', rate: '射速流',
};

/** 商店四类商品的底色渐变与标签：不用读字就能分出"这张是赌还是堆数值" */
const shopKindStyle: Record<ShopOffer['kind'], { bg: string; text: string; label: string }> = {
  risk: { bg: 'bg-gradient-to-br from-red-950/60 to-transparent', text: 'text-rose-300', label: '风险交易' },
  skill: { bg: 'bg-gradient-to-br from-sky-950/60 to-transparent', text: 'text-cyan-300', label: '技能' },
  status: { bg: 'bg-gradient-to-br from-emerald-950/60 to-transparent', text: 'text-emerald-300', label: '状态' },
  stat: { bg: 'bg-gradient-to-br from-orange-950/60 to-transparent', text: 'text-slate-500', label: '数值' },
};

function ShopCard({ offer: o, gold, onBuy }: { offer: ShopOffer; gold: number; onBuy: (id: string) => void }) {
  const kind = shopKindStyle[o.kind];
  const [prevOld, prevNew] = o.preview ? o.preview.split(' → ') : [undefined, undefined];
  return (
    <button
      type="button"
      disabled={o.sold || gold < o.cost}
      onClick={() => onBuy(o.id)}
      className={`supply-card flex min-w-0 flex-col gap-3 border p-3 text-left disabled:cursor-not-allowed ${
        o.sold ? 'is-sold' : gold < o.cost ? 'is-unaffordable' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <span className="shrink-0" style={{ color: o.color }}>
          <ShopIcon glyph={o.id} size={26} />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-100">{o.title}</div>
          <div className={`mt-1 text-[10px] ${kind.text}`}>{kind.label}</div>
        </div>
      </div>
      <p className="text-xs leading-5 text-slate-300">{o.desc}</p>
      {prevOld && (
        <div className="text-xs tabular-nums text-slate-400">
          {prevOld}
          {prevNew && <span className="font-bold text-slate-100"> → {prevNew}</span>}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
        <span className="font-bold tabular-nums text-amber-200">{o.cost} 金币</span>
        <span className="text-slate-400">{o.sold ? '已售出' : gold < o.cost ? '金币不足' : '可购买'}</span>
      </div>
    </button>
  );
}

export function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`tactical-panel neon-panel relative overflow-hidden ${className}`}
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
        ? 'border border-[#ff6b65]/60 text-[#ff9c91] hover:bg-[#ff6b65]/12 neon-btn-danger'
        : 'border border-[#86a6a8]/40 text-[#dff7ef] hover:border-[#9df7dc]/60 hover:bg-[#5cf0c2]/8';
  return (
    <button
      onClick={() => {
        sfx.unlock();
        sfx.click();
        onClick();
      }}
      className={`neon-btn font-display cursor-pointer px-6 py-3 text-base font-bold tracking-[0.16em] uppercase ${styles} ${className}`}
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

/** 结算 / 胜利共用的本局构筑回顾：路线 · 遗物 · 附魔，空数据整体隐藏 */
function BuildRecap({ result }: { result: GameOverResult }) {
  const enchantEntries = Object.entries(result.enchantLevels).filter(([id, lv]) => lv > 0 && ENCHANT_MAP[id]);
  if (result.paths.length === 0 && result.relics.length === 0 && enchantEntries.length === 0) return null;
  return (
    <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-cyan-300/15 bg-cyan-400/5 px-3 py-2 text-center text-[11px] text-slate-400">
      <div className="font-display text-[10px] tracking-[0.28em] text-slate-400 uppercase">本局构筑</div>
      <div className="mt-2 flex flex-wrap justify-center gap-1.5">
        {result.paths.map((p) => (
          <span key={'p:' + p} className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2 py-0.5 font-bold text-slate-300">路线 · {p}</span>
        ))}
        {result.relics.map((rid) => {
          const rel = RELIC_MAP[rid];
          return rel ? (
            <span key={'r:' + rid} className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-slate-300">{rel.icon} {rel.name}</span>
          ) : null;
        })}
        {enchantEntries.map(([id, lv]) => (
          <span key={'e:' + id} className="rounded-full border border-teal-300/25 bg-teal-400/10 px-2 py-0.5 text-slate-300">{ENCHANT_MAP[id].icon} {ENCHANT_MAP[id].name} Lv.{lv}</span>
        ))}
      </div>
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
  // 挂载时读取局外档案；App 每次切回菜单都会重挂本组件，数据自然刷新
  const [meta] = useState(loadMeta);
  const perks = metaPerks(meta);
  const unlockedChars = CHARACTERS.filter((c) => isCharacterUnlocked(c, meta)).length;
  const perkText = [perks.bonusHp > 0 ? `生命上限 +${perks.bonusHp}` : '', perks.bonusGold > 0 ? `起始金币 +${perks.bonusGold}` : '']
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="launch-screen h-full w-full overflow-y-auto p-4 sm:p-6">
      <div className="launch-layout mx-auto grid w-full max-w-5xl gap-8 md:grid-cols-[1.1fr_.9fr]">
        <main className="launch-main min-w-0">
          <p className="launch-kicker text-xs font-bold tracking-[0.2em]">NEON ABYSS / 生存行动</p>
          <h1 className="launch-title mt-4 text-5xl font-black leading-tight sm:text-7xl">
            霓虹<br /><span>深渊</span>
          </h1>
          <p className="launch-description mt-5 max-w-sm text-sm leading-7">
            移动、闪避，在十五波战斗中构筑你的武器。
          </p>
          <button
            type="button"
            className="launch-start mt-6 flex w-full max-w-sm items-center justify-between gap-4 px-5 py-4 text-lg font-bold"
            onClick={() => { sfx.unlock(); sfx.click(); onStart(); }}
          >
            <span>开始下潜</span><span className="text-xs">ENTER <span aria-hidden="true">→</span></span>
          </button>
          <dl className="launch-stats mt-6 grid grid-cols-3 gap-4">
            {[
              ['角色数', `${unlockedChars}/${CHARACTERS.length}`],
              ['最佳波', `${meta.bestWave}`],
              ['出击数', `${meta.runs}`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="launch-footnote mt-4 text-xs leading-5">里程碑加成 · {perkText || '暂无'}</p>
          <button
            type="button"
            aria-pressed={cheat}
            className="launch-dev mt-4 border px-3 py-2 text-xs"
            onClick={() => { sfx.unlock(); sfx.click(); onToggleCheat(); }}
          >
            {cheat ? '开发模式已开启' : '开发模式'}
          </button>
        </main>
        <aside className="launch-side flex min-w-0 flex-col gap-6">
          <section className="launch-arsenal">
            <h2 className="text-sm font-bold">四种武器 · 四种战斗节奏</h2>
            <ul className="mt-4 grid grid-cols-4 gap-2">
              {WEAPONS.map((weapon) => (
                <li key={weapon.id} className="flex min-w-0 flex-col items-center gap-2 text-center">
                  <WeaponGlyph kind={weapon.kind} color={weapon.color} className="h-12 w-12" />
                  <span className="text-xs leading-5">{weapon.name}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="launch-controls">
            <h2 className="text-sm font-bold">基础操作</h2>
            <dl className="mt-3 space-y-2 text-xs leading-5">
              {[
                ['WASD', '移动 · 自动锁定攻击'],
                ['Space', '无敌冲刺'],
                ['Q', '核心技'],
                ['J', '近战武器主动挥砍'],
              ].map(([key, action]) => (
                <div key={key} className="flex items-center gap-3">
                  <dt className="w-14 shrink-0"><kbd>{key}</kbd></dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-label="最近成绩">
            <ScoreTable scores={scores} />
          </section>
        </aside>
      </div>
    </div>
  );
}

export function CharacterSelectScreen({ onPick, onBack, meta }: { onPick: (id: string) => void; onBack: () => void; meta: MetaData }) {
  const [sel, setSel] = useState(CHARACTERS[0].id);
  const char = CHARACTER_MAP[sel] ?? CHARACTERS[0];
  const unlocked = isCharacterUnlocked(char, meta);
  const core = CORE_MAP[char.coreId];
  const unlockedCount = CHARACTERS.filter((c) => isCharacterUnlocked(c, meta)).length;
  return (
    <div className="selection-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#041016]/90 p-4">
      <Panel className="selection-panel anim-scale-in grid w-full max-w-5xl gap-0 md:grid-cols-[280px_1fr]">
        <aside className="selection-aside border-b border-[#86a6a8]/18 p-4 md:border-r md:border-b-0 md:p-6">
          <p className="hud-label">01 / 档案</p>
          <h2 className="font-display neon-text mt-1 text-2xl font-black tracking-[0.12em] text-[#dff7ef] md:mt-2 md:text-3xl">选择角色</h2>
          <p className="selection-description mt-1 text-[11px] leading-5 text-[#607e80] md:mt-2 md:text-xs">
            决定核心技、起始属性与本命武器。已解锁 {unlockedCount}/{CHARACTERS.length}
          </p>
          <div className="selection-rail mt-3 grid grid-cols-4 gap-1.5 md:mt-5 md:grid-cols-1 md:gap-2">
            {CHARACTERS.map((c) => {
              const active = c.id === sel;
              const open = isCharacterUnlocked(c, meta);
              return (
                <button
                  key={c.id}
                  title={open ? `${c.name} · ${c.title}` : `${c.name} · 未解锁`}
                  onClick={() => { sfx.click(); setSel(c.id); }}
                  className={`selection-option neon-btn flex flex-col items-center justify-center gap-1 border p-1.5 text-center md:flex-row md:justify-start md:gap-3 md:p-2 md:text-left ${
                    active ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/8 shadow-[0_0_20px_-6px_rgba(46,242,255,0.65)]' : 'border-[#86a6a8]/14 bg-black/10 hover:border-[#86a6a8]/35'
                  } ${open ? '' : 'opacity-45 grayscale'}`}
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center border md:h-12 md:w-12"
                    style={{ borderColor: (active && open ? c.color : '#607e80') + '55', background: (active && open ? c.color : '#607e80') + '12' }}
                  >
                    {open ? <CoreGlyph id={c.coreId} color={c.color} className="h-8 w-8 md:h-10 md:w-10" /> : <span className="text-[10px]">锁定</span>}
                  </span>
                  <span className="selection-option-label block min-w-0">
                    <span className={`font-display block break-words text-xs font-bold ${active ? 'text-[#dff7ef]' : 'text-[#86a6a8]'}`}>{c.name}</span>
                    <span className="font-display mt-1 block truncate text-[8px] tracking-[.13em] text-[#607e80]">{open ? c.title : '未解锁'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <section key={char.id} className="selection-detail anim-pop flex min-h-0 flex-col p-4 md:min-h-[540px] md:p-8">
          <div className="flex items-start gap-4 md:gap-5">
            <span
              className="grid h-16 w-16 shrink-0 place-items-center border md:h-28 md:w-28"
              style={{ borderColor: char.color + '55', background: char.color + '10' }}
            >
              {unlocked ? <CoreGlyph id={char.coreId} color={char.color} className="h-14 w-14 md:h-24 md:w-24" /> : <span className="text-sm">锁定</span>}
            </span>
            <div className="min-w-0 flex-1">
              <p className="hud-label" style={{ color: char.color }}>{char.title}</p>
              <h3 className="font-display neon-text mt-1 text-2xl font-black text-[#dff7ef] md:mt-2 md:text-3xl">{char.name}</h3>
              <p className="mt-1 text-xs leading-5 text-[#a9c3c1] md:mt-3 md:text-sm md:leading-6">{char.desc}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-2 md:mt-6 md:grid-cols-2 md:gap-3">
            <div className="border border-[#86a6a8]/16 bg-white/[.025] p-3 md:p-4">
              <p className="hud-label" style={{ color: char.color }}>天赋被动</p>
              <p className="mt-1 text-xs leading-5 text-[#dff7ef] md:mt-2 md:text-sm md:leading-6">{char.passiveDesc}</p>
            </div>
            <div className="border border-[#86a6a8]/16 bg-white/[.025] p-3 md:p-4">
              <p className="hud-label">绑定核心技 · Q</p>
              <p className="mt-1 text-xs leading-5 text-[#a9c3c1] md:mt-2 md:text-sm md:leading-6">
                {core ? <><span className="font-bold text-[#dff7ef]">{core.name}</span> · {core.active}</> : '未绑定'}
              </p>
            </div>
          </div>

          <div className="mt-4 border-y border-[#86a6a8]/16 py-3 md:mt-5">
            <p className="hud-label">起始属性偏移</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
              {describeStatBias(char.statBias).map((line) => {
                const buff = !line.startsWith('-');
                return (
                  <span key={line} className={`font-display text-xs font-bold tabular-nums ${buff ? 'text-[#5cf0c2]' : 'text-[#ff9c91]'}`}>
                    {line}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 md:mt-5">
            <p className="hud-label shrink-0">本命武器</p>
            <div className="flex gap-1.5">
              {char.recommendedWeapons.map((kind) => (
                <WeaponGlyph key={kind} kind={kind} color={char.color} className="h-9 w-9 md:h-10 md:w-10" />
              ))}
            </div>
          </div>

          <div className="mt-4 flex gap-2 md:mt-auto md:pt-6">
            {unlocked ? (
              <NeonButton onClick={() => onPick(char.id)} className="flex-1">确认角色 · 下一步 →</NeonButton>
            ) : (
              <div className="font-display flex-1 border border-[#607e80]/30 bg-black/20 px-6 py-3 text-center text-xs font-bold tracking-[0.14em] text-[#607e80]">
                未解锁 · 达成「{char.unlockDesc ?? '隐藏条件'}」后开放
              </div>
            )}
            <NeonButton variant="ghost" onClick={onBack}>返回</NeonButton>
          </div>
        </section>
      </Panel>
    </div>
  );
}

export function CoreSelectScreen({ onPick, onBack }: { onPick: (id: string) => void; onBack: () => void }) {
  const [sel, setSel] = useState(CORES[0].id);
  const core = CORES.find((c) => c.id === sel)!;
  return (
    <div className="selection-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#041016]/90 p-4">
      <Panel className="selection-panel anim-scale-in grid w-full max-w-5xl gap-0 md:grid-cols-[280px_1fr]">
        <aside className="selection-aside border-b border-[#86a6a8]/18 p-4 md:border-r md:border-b-0 md:p-6">
          <p className="hud-label">01 / 核心</p>
          <h2 className="font-display neon-text mt-1 text-2xl font-black tracking-[0.12em] text-[#dff7ef] md:mt-2 md:text-3xl">选择核心</h2>
          <p className="selection-description mt-1 text-[11px] leading-5 text-[#607e80] md:mt-2 md:text-xs">决定核心技与构筑方向。</p>
          <div className="selection-rail core-rail mt-3 grid grid-cols-5 gap-1.5 md:mt-5 md:grid-cols-1 md:gap-2">
            {CORES.map((c) => {
              const active = c.id === sel;
              return (
                <button
                  key={c.id}
                  title={c.name}
                  onClick={() => { sfx.click(); setSel(c.id); }}
                  className={`selection-option neon-btn flex flex-col items-center justify-center gap-1 border p-1.5 text-center md:flex-row md:justify-start md:gap-3 md:p-2 md:text-left ${active ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/8 shadow-[0_0_20px_-6px_rgba(46,242,255,0.65)]' : 'border-[#86a6a8]/14 bg-black/10 hover:border-[#86a6a8]/35'}`}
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
              <h3 className="font-display neon-text mt-1 text-2xl font-black text-[#dff7ef] md:mt-2 md:text-3xl">{core.name}</h3>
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
  result,
  onEndless,
  onFinish,
}: {
  score: number;
  time: number;
  result: GameOverResult | null;
  onEndless: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="flow-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#02100a]/80 p-4">
      <Panel className="anim-scale-in neon-panel-signal w-full max-w-md border-emerald-300/40 p-7 text-center shadow-[0_0_70px_-10px_rgba(52,211,153,0.6)]">
        <p className="font-display neon-text neon-text-signal text-[11px] tracking-[0.5em] text-emerald-300/80 uppercase">Abyss Cleared</p>
        <h2 className="font-display neon-text neon-text-signal mt-1 text-4xl font-black tracking-[0.2em] text-emerald-300">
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
        {result && <BuildRecap result={result} />}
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
    <div className="flow-shell scanline-overlay glass-overlay-strong flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3">
      <div className="w-full max-w-3xl">
        <div className="anim-slide-up mb-3 text-center">
          <p className="font-display neon-text neon-text-magenta text-[11px] tracking-[0.5em] text-fuchsia-300 uppercase anim-glow">Enchant Forge</p>
          <h2 className="font-display neon-text neon-text-magenta text-3xl font-black tracking-widest text-white sm:text-4xl">元素附魔</h2>
          <p className="mt-1 text-xs text-slate-400">给武器附魔一种元素效果。同一种附魔在任何武器上都有效，但表现形式不同。</p>
          <div className="font-display mt-2 inline-flex rounded-full border border-fuchsia-300/25 bg-fuchsia-400/10 px-3 py-1 text-[10px] font-bold tracking-[0.22em] text-fuchsia-200 uppercase">
            奖励步骤 1/{wave % 5 === 0 ? 3 : 2} · 附魔后继续{wave % 5 === 0 ? '挑选遗物、' : ''}规划天赋星盘 / 商店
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
                className={`neon-btn neon-btn-magenta relative flex flex-col items-center rounded-xl border-2 px-1 py-3 ${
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
          className="anim-scale-in neon-panel neon-panel-magenta mt-4 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-5"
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
              <div className="font-display neon-text neon-text-magenta text-xl font-black text-white">{ench.name}</div>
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
          <NeonButton onClick={() => onPick(ench.id)} className="flex-1 anim-glow neon-btn-magenta">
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
    <div className="flow-shell scanline-overlay glass-overlay-strong flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/90 p-3">
      <div className="w-full max-w-3xl">
        <div className="anim-slide-up mb-3 text-center">
          <p className="font-display neon-text neon-text-reward text-[11px] tracking-[0.5em] text-amber-300 uppercase anim-glow">Artifact Chamber</p>
          <h2 className="font-display neon-text neon-text-reward text-3xl font-black tracking-widest text-white sm:text-4xl">深渊遗物</h2>
          <p className="mt-1 text-xs text-slate-400">击破领主或精英级守护，激活古老禁忌构筑。遗物自带独特的整场战局被动改变。</p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {offers.map((r) => {
            const active = r.id === sel;
            return (
              <button
                key={r.id}
                onClick={() => { sfx.click(); setSel(r.id); }}
                className={`neon-btn neon-btn-reward relative flex flex-col items-center rounded-xl border-2 px-1 py-4 ${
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
          className="anim-scale-in neon-panel neon-panel-reward mt-4 overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/95 p-5"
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
              <div className="font-display neon-text neon-text-reward text-xl font-black text-white">{relic.name}</div>
              <div className="font-display text-[10px] tracking-[0.3em] uppercase mb-1" style={{ color: relic.color }}>
                {relic.rarity === 'legendary' ? 'LEGENDARY ARTIFACT' : 'RARE RELIC'}
              </div>
              <div className="text-sm leading-relaxed text-slate-300 bg-white/5 border border-white/5 p-3 rounded-lg">{relic.desc}</div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <NeonButton onClick={() => onPick(relic.id)} className="flex-1 anim-glow neon-btn-reward">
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
    <div className="selection-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#041016]/90 p-4">
      <Panel className="selection-panel anim-scale-in grid w-full max-w-5xl gap-0 md:grid-cols-[280px_1fr]">
        <aside className="selection-aside border-b border-[#86a6a8]/18 p-4 md:border-r md:border-b-0 md:p-6">
          <p className="hud-label">02 / 装备</p>
          <h2 className="font-display neon-text mt-1 text-2xl font-black tracking-[0.12em] text-[#dff7ef] md:mt-2 md:text-3xl">选择武器</h2>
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
                  className={`selection-option neon-btn flex flex-col items-center justify-center gap-1 border p-1.5 text-center md:flex-row md:justify-start md:gap-3 md:p-2 md:text-left ${active ? 'border-[#5cf0c2]/70 bg-[#5cf0c2]/8 shadow-[0_0_20px_-6px_rgba(46,242,255,0.65)]' : 'border-[#86a6a8]/14 bg-black/10 hover:border-[#86a6a8]/35'}`}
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
              <h3 className="font-display neon-text mt-1 text-2xl font-black text-[#dff7ef] md:mt-2 md:text-3xl">{wp.name}</h3>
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
  // 已投资路线：levels 中任一同 path 升级 >0 即视为投资过该路线
  const investedPaths = new Set(
    UPGRADES.filter((u) => u.path && (levels[u.id] ?? 0) > 0).map((u) => u.path as string),
  );
  return (
    <div className="flow-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#05050f]/70 p-3">
      <div className="w-full max-w-3xl">
        <div className="anim-slide-up mb-4 text-center">
          <p className="font-display neon-text neon-text-signal text-2xl font-black tracking-widest text-emerald-300">
            第 {wave} 波 · 区域清除
          </p>
          <p className="text-sm tracking-[0.3em] text-cyan-200/60 uppercase">最终奖励步骤 · 先逛商店，再选择一项免费强化进入下一波</p>
          <div className="font-display neon-text neon-text-reward mt-2 inline-flex rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-sm font-black tracking-widest text-amber-300">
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
                key={`${u.id}-${i}`}
                onClick={() => {
                  sfx.click();
                  onPick(u.id);
                }}
                style={{ animationDelay: `${i * 70}ms` }}
                className={`anim-pop neon-btn group relative cursor-pointer overflow-hidden rounded-2xl border-2 bg-[#0b0b1e]/90 p-5 text-left ${st.ring}`}
              >
                <div
                  className="pointer-events-none absolute -top-16 -right-12 h-32 w-32 rounded-full opacity-25 blur-2xl transition group-hover:opacity-50"
                  style={{ background: u.color }}
                />
                <div className="flex items-center justify-between">
                  <span style={{ color: u.color }}>
                    <GameIcon id={u.id} size={30} className="drop-shadow-[0_0_8px_currentColor]" />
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
                  {u.path && investedPaths.has(u.path) && (
                    <span className="font-display rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-wider" style={{ borderColor: u.color + '66', color: u.color, background: u.color + '14' }}>
                      路线 · 已投资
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
            className="neon-btn neon-btn-magenta font-display cursor-pointer rounded-lg border border-fuchsia-300/35 bg-fuchsia-400/10 px-5 py-2 text-xs font-bold tracking-[0.24em] text-fuchsia-200 uppercase hover:bg-fuchsia-400/20 disabled:cursor-not-allowed disabled:opacity-35"
          >
            R · 重构牌面（{rerollCost} 金币）{rerolls > 0 ? ` · 老情报 ${rerolls}` : ''}
          </button>
        </div>
        <div className="mt-5 neon-panel neon-panel-reward rounded-2xl border border-amber-300/15 bg-[#0b0b1e]/90 p-3">
          <div className="font-display mb-3 flex items-center justify-between text-xs tracking-[0.24em] text-amber-300/80 uppercase">
            <span>黑市商店 · Shop</span>
            <span className="text-slate-500">购买不结束回合</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {shop.map((o, i) => (
              <ShopCard key={`shop:${o.id}-${i}`} offer={o} gold={gold} onBuy={onBuyShop} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TalentScreen({
  talentPoints, unlocked, shop, gold, rerolls, rerollCost, characterId, weaponKind, wave,
  reduceMotion = false, onUnlock, onClose, onBuyShop, onReroll,
}: {
  talentPoints: number;
  unlocked: Set<string>;
  shop: ShopOffer[];
  gold: number;
  rerolls: number;
  rerollCost: number;
  characterId: string;
  weaponKind: WeaponKind;
  wave: number;
  reduceMotion?: boolean;
  onUnlock: (id: string) => void;
  onClose: () => void;
  onBuyShop: (id: string) => void;
  onReroll: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<TalentRenderer | null>(null);
  const nodes = useMemo(() => getTalentNodes(weaponKind), [weaponKind]);
  const routes = WEAPON_ROUTES[weaponKind];
  const [selected, setSelected] = useState(routes[0][0]);
  const [view, setView] = useState<'routes' | 'map'>('routes');
  const weapon = WEAPONS.find(w => w.kind === weaponKind)!;
  const char = CHARACTER_MAP[characterId];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = new TalentRenderer(canvas, nodes, setSelected, weaponKind, reduceMotion);
    rendererRef.current = r;
    const ro = new ResizeObserver(() => r.resize());
    ro.observe(canvas);
    return () => { ro.disconnect(); r.destroy(); rendererRef.current = null; };
  }, [nodes, weaponKind, reduceMotion, view]);

  useEffect(() => {
    rendererRef.current?.setUnlocked(unlocked);
    rendererRef.current?.setSelected(selected);
    rendererRef.current?.setPoints(talentPoints);
  }, [unlocked, selected, talentPoints, nodes, reduceMotion, view]);

  const node = TALENT_MAP[selected];
  const isUnlocked = unlocked.has(node.id);
  const reachable = canUnlock(node.id, unlocked, weaponKind);
  const cost = talentCost(node);
  const affordable = reachable && talentPoints >= cost;
  const parents = [...node.requires, ...(node.anyOf ?? [])].filter(id => id !== TALENT_ROOT_ID && nodes.some(n => n.id === id));
  const selectButton = (id: string, stage?: number) => {
    const n = TALENT_MAP[id];
    const ready = canUnlock(id, unlocked, weaponKind);
    const installed = unlocked.has(id);
    const points = talentCost(n);
    const status = installed ? '已安装' : !ready ? '需前置改装' : talentPoints >= points ? `${points} 点可安装` : `需 ${points} 天赋点`;
    return (
      <button key={id} data-talent-id={id} aria-pressed={selected === id}
        className={`workshop-node ${selected === id ? 'is-selected' : ''} ${installed ? 'is-installed' : ready ? 'is-available' : 'is-locked'}`}
        onClick={() => setSelected(id)}>
        <GameIcon id={id} size={22} />
        <span><strong>{n.name}</strong><small>{stage !== undefined ? `${stage + 1} 阶 · ` : ''}{status}</small></span>
      </button>
    );
  };

  return (
    <div className="workshop" style={{ '--workshop-accent': weapon.color } as React.CSSProperties}>
      <header className="workshop-header">
        <div>
          <p className="workshop-eyebrow">FIELD WORKSHOP / WAVE {String(wave).padStart(2, '0')}</p>
          <h2>改装武器 <span>{weapon.name}</span></h2>
          <p className="workshop-subtitle">{char?.name} · 选择一条路线，逐步强化你的战斗方式</p>
        </div>
        <div className="workshop-wallet">
          <div><strong>{talentPoints}</strong><span>可用天赋点</span></div>
          <div><strong>{gold}</strong><span>金币</span></div>
          <button className="workshop-continue" onClick={() => { sfx.click(); onClose(); }}>继续战斗 <span>ENTER →</span></button>
        </div>
      </header>
      <div className="workshop-toolbar">
        <p>先选改装，再确认安装</p>
        <div className="workshop-views" aria-label="改装视图">
          <button aria-pressed={view === 'routes'} onClick={() => setView('routes')}>路线卡片</button>
          <button aria-pressed={view === 'map'} onClick={() => setView('map')}>星盘总览</button>
        </div>
      </div>
      <div className={`workshop-main ${view === 'map' ? 'is-map' : ''}`}>
        <nav className="workshop-routes" aria-label="天赋路线">
          <div className="workshop-stage-labels"><span>武器路线</span><span>机制解锁 → 路线强化 → 完整形态</span></div>
          {routes.map((route, i) => (
            <div className="workshop-route" key={route[0]}>
              <p><b>{String(i + 1).padStart(2, '0')}</b><span>{route.filter(id => unlocked.has(id)).length}/3</span></p>
              <div>{route.map((id, stage) => selectButton(id, stage))}</div>
            </div>
          ))}
          <h3 className="workshop-section-title">通用能力 <span>不改变武器路线</span></h3>
          <div className="workshop-common">{nodes.filter(n => n.ring > 0 && n.ring < 2).map(n => selectButton(n.id))}</div>
          <h3 className="workshop-section-title">终极改装 <span>完成一条路线后开放</span></h3>
          <div className="workshop-common">{nodes.filter(n => n.tier === 'keystone').map(n => selectButton(n.id))}</div>
        </nav>
        {view === 'map' && <div className="workshop-map">
          <div className="workshop-map-caption"><span>{nodes.length - 1} 个可选节点</span><button onClick={() => rendererRef.current?.resetView()}>重置视图</button></div>
          <canvas ref={canvasRef} aria-label={`${weapon.name}天赋星盘；也可切回路线卡片选择节点`} />
          <p className="workshop-map-legend"><span>● 可解锁</span> 圆形 / 能力 · 六边形 / 终极 <span>拖拽平移 · 滚轮缩放</span></p>
        </div>}
        <aside className="workshop-detail" aria-live="polite">
          <div className="workshop-detail-top"><span>{node.tier === 'keystone' ? '终极改装' : node.weaponAffinity ? '武器改装' : '通用能力'}</span><span>{isUnlocked ? 'INSTALLED' : `COST / ${cost}`}</span></div>
          <div className="workshop-detail-icon"><GameIcon id={node.id} size={44} /></div>
          <h3>{node.name}</h3>
          <p className="workshop-effect">{node.desc}</p>
          <div className="workshop-requirements">
            <p>{node.anyOf ? '解锁下列任意一项' : parents.length ? '先修改装' : '开局即可选择'}</p>
            {parents.map(id => <button key={id} onClick={() => setSelected(id)}>{TALENT_MAP[id].name}<span>{unlocked.has(id) ? '已完成' : '查看 →'}</span></button>)}
          </div>
          <button className="workshop-install" disabled={!affordable || isUnlocked} onClick={() => { sfx.click(); onUnlock(node.id); }}>
            {isUnlocked ? '已安装' : !reachable ? '先完成前置改装' : !affordable ? `需要 ${cost} 点 · 可留到下一波` : `安装改装 · ${cost} 天赋点`}
          </button>
          <p className="workshop-note">未花完的点数保留到下一波。标注“基础增幅”的伤害和攻速加成会随已有强化递减。</p>
        </aside>
      </div>
      <footer className="workshop-shop">
        <div className="workshop-shop-heading"><span>补给终端 <small>SUPPLY TERMINAL</small></span>
          <button disabled={gold < rerollCost} onClick={onReroll}>R · 换一批 / {rerollCost} 金币{rerolls > 0 ? ` · 情报 ${rerolls}` : ''}</button>
        </div>
        <div className="workshop-offers">{shop.map(o => <ShopCard key={o.id} offer={o} gold={gold} onBuy={onBuyShop} />)}</div>
      </footer>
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
    <div className="scanline-overlay glass-overlay flex h-full w-full items-center justify-center bg-[#05050f]/75 p-4">
      <Panel className="anim-scale-in w-full max-w-xs p-6 text-center">
        <h2 className="font-display neon-text text-3xl font-black tracking-[0.3em] text-cyan-200 uppercase">暂停</h2>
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
  result: GameOverResult | null;
  scores: ScoreEntry[];
  isRecord: boolean;
  highlight?: number;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const shown = useCountUp(result?.score ?? 0);
  const waveRef = useRef(result?.wave ?? 0);
  waveRef.current = result?.wave ?? 0;
  if (!result) return null;
  return (
    <div className="flow-shell scanline-overlay glass-overlay flex h-full w-full items-start justify-center overflow-y-auto bg-[#12000a]/70 p-3">
      <Panel className="anim-slide-up neon-panel-danger w-full max-w-md border-rose-400/30 p-6">
        <h2 className="font-display neon-text neon-text-danger anim-shake text-center text-4xl font-black tracking-[0.25em] text-rose-400 uppercase">
          信号中断
        </h2>
        {isRecord && (
          <p className="font-display neon-text neon-text-reward anim-glow mt-2 text-center text-sm tracking-[0.3em] text-amber-300 uppercase">
            ★ 新纪录 ★
          </p>
        )}
        {result.cheated && (
          <p className="font-display mt-2 text-center text-xs font-bold tracking-[0.24em] text-amber-300 uppercase">
            开发者模式 · 本局不计入排行榜
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2 text-center">
          <div className="col-span-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">得分</div>
            <div className="font-display text-2xl font-black tabular-nums text-amber-300 drop-shadow-[0_0_14px_rgba(252,211,77,0.6)]">
              {shown.toLocaleString()}
            </div>
          </div>
          <Stat label="到达波次" value={`${result.wave}`} />
          <Stat label="击杀" value={`${result.kills}`} />
          <Stat label="存活" value={formatTime(result.time)} />
          <Stat label="金币" value={`${result.gold}`} />
        </div>
        {result.deathCause && (
          <div className="mt-3 rounded-xl border border-[var(--danger)]/25 bg-[var(--danger)]/5 px-3 py-2 text-center">
            <p className="font-display neon-text neon-text-danger text-sm font-bold text-[var(--danger)]">
              击败你的是：{result.deathCause}
            </p>
          </div>
        )}
        <BuildRecap result={result} />
        <div className="mt-4 rounded-xl border border-amber-300/15 bg-amber-400/5 px-3 py-2 text-center">
          <div className="font-display text-[10px] tracking-[0.28em] text-amber-300/70 uppercase">本局羁绊</div>
          {result.synergies.length ? (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {result.synergies.map((s, i) => (
                <span key={`syn:${s}-${i}`} className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-xs font-bold text-amber-100">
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
