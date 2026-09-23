import { UPGRADES, type Upgrade } from './upgrades';
import { CORE_MAP, coreTier, coreWeaponSynergy, SYNERGY_META, type Core, type SynergyLevel } from './cores';
import { WEAPON_MAP, type Weapon } from './weapons';
import { RELICS, RELIC_MAP, type Relic } from './relics';
import { ENCHANTS, ENCHANT_MAP, type EnchantId } from './enchants';
import { loadMeta, saveMeta, metaPerks, type MetaData } from './storage';
import { sfx } from './sfx';
import {
  Pool, TRAIL_LEN, PARTICLE_CAP,
  newParticle, resetParticle,
  newFloatText, resetFloatText,
  newBullet, resetBullet,
  newEnemyBullet, resetEnemyBullet,
} from './pool';
import { SpatialGrid } from './spatial-grid';
import { softcap, enemyHpScale, enemyDmgScale, DMG_STACK_DECAY, RATE_STACK_DECAY } from './formulas';
import { CHARACTERS, CHARACTER_MAP, type Character } from './characters';
import { canUnlock, supportsWeapon, talentCost, TALENT_MAP, TALENT_ROOT_ID } from './talent-graph';
import { FEEL, MOVE, IMPACT_COOLDOWN, type FeelBeat } from './feel';

export type GameState = 'menu' | 'characterselect' | 'coreselect' | 'weaponselect' | 'playing' | 'paused' | 'upgrade' | 'talent' | 'relicselect' | 'enchantselect' | 'victory' | 'dying' | 'gameover';

/** 玩家可选画质：'auto' 由帧时自适应，'high'/'low' 手动锁定 */
export type GfxQuality = 'auto' | 'high' | 'low';
/** 当前生效档位（auto 下由自适应探测下调） */
export type GfxTier = 'high' | 'medium' | 'low';
/** 画质设置的 localStorage 键。独立于 storage.ts 的 MetaData，保证老存档兼容 */
export const GFX_QUALITY_KEY = 'gfxQuality';
/** glow 精灵缓存容量：按 LRU 保留最近若干项，防止 color×radius 组合无上限膨胀 */
const GLOW_CACHE_MAX = 128;
/** 精灵内部超采样倍数：高/中档 2x，低档 1x（屏上尺寸不变，只降精灵分辨率） */
const SPRITE_SS_HIGH = 2;
const SPRITE_SS_LOW = 1;
/** 通用 glow 精灵色标（白心 + 主色 + 归零），%C% 由具体颜色展开 */
const GLOW_STOPS: readonly [number, string][] = [
  [0, 'rgba(255,255,255,0.85)'],
  [0.22, 'rgba(%C%,0.9)'],
  [1, 'rgba(%C%,0)'],
];
/** 玩家脚下 under-glow：常态青、作弊态金，外圈归零 */
const UNDERGLOW_STOPS: readonly [number, string][] = [
  [0, 'rgba(126,249,224,0.13)'],
  [1, 'rgba(126,249,224,0)'],
];
const UNDERGLOW_CHEAT_STOPS: readonly [number, string][] = [
  [0, 'rgba(255,209,102,0.16)'],
  [1, 'rgba(126,249,224,0)'],
];
/** aura 光圈：内 40% 透明、外缘最亮；透明度由 globalAlpha 逐帧调制 */
const AURA_STOPS: readonly [number, string][] = [
  [0, 'rgba(74,222,128,0)'],
  [1, 'rgba(74,222,128,1)'],
];

export interface Hud {
  hp: number;
  maxHp: number;
  score: number;
  wave: number;
  combo: number;
  comboTimer: number;
  dashReady: number;
  enemiesLeft: number;
  waveEnemyTotal: number;
  time: number;
  level: number;
  overdrive: number;
  overReady: boolean;
  cheat: boolean;
  waveMode: string;
  objective: string;
  objectiveProgress: number;
  objectiveFailed: boolean;
  rerolls: number;
  gold: number;
  rerollCost: number;
  synergies: string[];
  parryChain: number;
  characterId: string;
  /** 天赋星盘当前可用点数 */
  talentPoints: number;
  coreId: string;
  coreName: string;
  coreIcon: string;
  coreColor: string;
  coreTier: number;
  resonance: number;
  curse: string;
  weaponId: string;
  weaponName: string;
  weaponIcon: string;
  weaponColor: string;
  weaponKind: Weapon['kind'];
  relics: string[];
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  paths: string[];
  enchantIcons: string[];
  enchantLevels: Record<string, number>;
  enrageTier: number;
  waveAge: number;
  synergyLevel: SynergyLevel;
  synergyLabel: string;
  synergyColor: string;
  contextualHint: string;
}

export interface GameOverResult {
  score: number;
  wave: number;
  time: number;
  kills: number;
  cheated: boolean;
  synergies: string[];
  /** 本局已解锁的 root 路线名 */
  paths: string[];
  relics: string[];
  enchantLevels: Record<string, number>;
  gold: number;
  deathCause: string;
  /** 本局点亮的天赋星盘节点 id */
  unlockedTalents: string[];
}

export interface ShopOffer {
  id: string;
  title: string;
  desc: string;
  cost: number;
  icon: string;
  color: string;
  kind: 'stat' | 'skill' | 'status' | 'risk';
  sold?: boolean;
  /** stat 类商品的"当前 → 购后"数值预览 */
  preview?: string;
}

type WaveMode = 'standard' | 'swarm' | 'rush' | 'arsenal' | 'elite' | 'boss';
type ChallengeKind = 'nohit' | 'speed' | 'combo';

export interface Vec {
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  /**
   * spark 圆点 / ring 扩散细环 / smoke 膨胀雾团 / shard 旋转碎条 /
   * shockwave 冲击波（lineWidth 渐粗、纯描边、不用 shadowBlur）/
   * impact 方向性碎片（沿速度方向拉伸的亮条）
   */
  kind: 'spark' | 'ring' | 'smoke' | 'shard' | 'shockwave' | 'impact';
  drag: number;
  rot: number;
  spin: number;
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  /** 生成时的 life，供渲染层派生 spawn scale pop */
  maxLife: number;
  /** 每秒下坠加速度；0 表示沿用阻尼上浮（大字公告） */
  gravity: number;
  text: string;
  color: string;
  size: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  pierce: number;
  crit: boolean;
  life: number;
  hit: Set<number>;
  /** 定长环形缓冲（TRAIL_LEN），配合 trailHead/trailLen 读写 */
  trail: Vec[];
  trailHead: number;
  trailLen: number;
  bounce: number;
  /** 弹幕附魔生成的额外弹丸使用专属轨迹色 */
  trailColor?: string;
  /** remaining homing fuel in seconds; 0 = flies straight */
  fuel?: number;
}

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  color: string;
  source?: string;
}

type EnemyKind =
  | 'grunt' | 'runner' | 'shooter' | 'tank' | 'bomber' | 'boss'
  | 'shielder' | 'splitter' | 'sniper' | 'healer'
  | 'charger' | 'nest';

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  score: number;
  color: string;
  flash: number;
  hitScale: number;
  impactAt: number;
  slow: number;
  spawnDelay: number;
  fireTimer: number;
  fuse: number;
  wobble: number;
  angle: number;
  phase: number;
  elite: boolean;
  stage: number;
  /** 变异词缀：shield 铁壁 / phase 相位 / burn 焚躯 / frenzy 狂怒 / guardian 守护 */
  mutation: string[];
  /** 铁壁护盾剩余抵挡次数 */
  shieldHp: number;
  /** 相位无敌帧计时 */
  invuln: number;
  /** 相位切换计时 */
  mutTimer: number;
  /** 高频伤害源的元素触发节流 */
  enchantCd: number;
  /** 冰冻时间（硬控） */
  freeze: number;
  /** 时停时间（硬控） */
  timeStop: number;
  /** 死亡标记，防并发逻辑中重复击杀 */
  dead?: boolean;
  /** 孵化巢子体归属：巢的 id，用于统计同屏子体上限 */
  parentId?: number;
  /** 包抄方向与目标环参数，生成时固定，避免每帧左右横跳 */
  flankSide: -1 | 1;
  flankAngle: number;
  flankRange: number;
  /** 远程单位的安全距离滞回状态 */
  rangeHold: boolean;
}

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'gem' | 'heart';
  life: number;
  value: number;
}

interface DemoDrone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  rot: number;
  spin: number;
  sides: number;
}

interface PropBarrel {
  id: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  flash: number;
  armed: boolean;
  fuse: number;
}

interface PropPylon {
  id: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  kind: 'heal' | 'shield';
  pulseTimer: number;
  friendly: boolean;
  hackProgress: number; // 0..1.6 seconds stand-near hack progress
}

interface Telegraph {
  id: number;
  kind: 'line' | 'sector' | 'circle';
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  onFire?: () => void;
}

interface Callbacks {
  onState: (s: GameState) => void;
  onUpgrades: (u: Upgrade[], shop: ShopOffer[]) => void;
  onRelicOffers: (r: Relic[]) => void;
  onGameOver: (r: GameOverResult) => void;
  /** 进入天赋星盘界面 */
  onTalent?: () => void;
}

const TAU = Math.PI * 2;
/** 一局的通关目标：打穿 15 波（第 15 波为终极首领）。之后可选无尽模式。 */
const FINAL_WAVE = 15;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];

const ENEMY_COLORS: Record<EnemyKind, string> = {
  grunt: '#ff4d6d',
  runner: '#ffd166',
  shooter: '#c77dff',
  tank: '#ff7b29',
  bomber: '#ff5ea8',
  boss: '#ff2e63',
  shielder: '#60a5fa',
  splitter: '#a3e635',
  sniper: '#f472b6',
  healer: '#34d399',
  charger: '#fbbf24',
  nest: '#22d3ee',
};

/** 敌人中文名，用于死亡结算的"死于…"来源展示；Boss 使用 hud.bossName 的每局随机名 */
const ENEMY_NAMES: Record<EnemyKind, string> = {
  grunt: '突击兵', runner: '疾行者', shooter: '射手', tank: '重装',
  bomber: '爆破手', boss: '深渊领主', shielder: '盾卫', splitter: '分裂体',
  sniper: '狙击手', healer: '治愈者', charger: '冲锋者', nest: '虫巢',
};

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: Callbacks;
  private raf = 0;
  private lastTime = 0;
  private destroyed = false;

  state: GameState = 'menu';
  hud: Hud = {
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
    talentPoints: 0,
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

  W = 800;
  H = 600;
  dpr = 1;
  private coarse = false;

  // player
  private px = 400;
  private py = 300;
  private pvx = 0;
  private pvy = 0;
  private pr = 14;
  private hp = 100;
  private maxHp = 100;
  private iframe = 0;
  private dashTime = 0;
  private dashCd = 0;
  private dashCharges = 1;
  private dashDir: Vec = { x: 1, y: 0 };
  private facing = 0;
  private afterimages: { x: number; y: number; life: number; a: number }[] = [];
  private fireTimer = 0;
  private orbitAngle = 0;
  private auraTick = 0;
  private muzzle = 0;
  private recoil = 0;

  private stats = {
    damage: 11,
    fireRate: 4.6,
    speed: 268,
    bulletSpeed: 660,
    bulletR: 5,
    multishot: 1,
    pierce: 0,
    crit: 0.05,
    lifesteal: 0,
    dashCdMax: 1.15,
    magnet: 110,
    orbit: 0,
    explode: 0,
    frost: 0,
    aura: 0,
    chain: 0,
    homing: 0,
    ricochet: 0,
    thorns: 0,
    overcharge: 0,
    dashstrike: 0,
    execution: 0,
    perfect: 0,
    timewarp: 0,
    vampiric: 0,
    // weapon-specific stats — never surfaced to another weapon's draft pool
    meleeReach: 1,
    meleeGuard: 0,
    meleeSpinWave: 0,
    shotgunPellets: 5,
    shotgunSpread: 0.55,
    shotgunPointBlank: 0,
    shotgunSlug: 0,
    shotgunSlugDmg: 1,
    shotgunSlugPierce: 2,
    shotgunBreach: 0,
    shotgunVolley: 0,
    rifleSeeker: 0,
    chainPower: 0,
    // homing is now a limited resource, not a permanent auto-win
    homingFuel: 0.4,
    homingTurn: 1,
    // melee multi-strike
    meleeExtraSwings: 0,
    meleeExtraDmg: 0.65,
    meleeSpread: 0,
    // laser
    laserBeams: 1,
    laserBeamDmg: 1,
    laserDuration: 1,
    laserTickRate: 1,
    laserFocus: 0,
    laserFocusCap: 1.2,
    laserPierce: 0,
    laserRecycle: 0,
    laserMoveRelief: 0,
    laserDetonate: 0,
    laserTickCrit: 0,
    // New weapon-specific stats
    bladeSustain: 0,
    bladeArmor: 0,
    slowShell: 0,
    closeArmor: 0,
    lifestealBurst: 0,
    reloadHeal: 0,
    rangeArmor: 0,
    magnetCrit: 0,
    // element enchant levels
    enchFrost: 0,
    enchMagma: 0,
    enchStorm: 0,
    enchNature: 0,
    enchShadow: 0,
    enchThunder: 0,
    enchBarrage: 0,
  };
  /** Currently owned enchants (id → level), used by draft + HUD */
  private enchants: Record<string, number> = {};
  private barrageApplied = 0;
  private stormSpeedBuff = 0; // accumulated storm speed bonus
  private levels: Record<string, number> = {};
  private activeSynergies = new Set<string>();

  // entities
  private bullets: Bullet[] = [];
  private ebullets: EnemyBullet[] = [];
  private enemies: Enemy[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private lightningArcs: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];
  // object pools & spatial index
  private particlePool = new Pool<Particle>(newParticle);
  private floatPool = new Pool<FloatText>(newFloatText);
  private bulletPool = new Pool<Bullet>(newBullet);
  private ebulletPool = new Pool<EnemyBullet>(newEnemyBullet);
  private grid = new SpatialGrid<Enemy>();
  private pickups: Pickup[] = [];
  private barrels: PropBarrel[] = [];
  private pylons: PropPylon[] = [];
  private telegraphs: Telegraph[] = [];
  private relics: string[] = [];
  private relicOffers: Relic[] = [];
  private relicGrantedWaves = new Set<number>();
  private propId = 1;
  private meleeStep = 0;
  private meleeResetTimer = 0;
  private dashChainCount = 0;
  private dashChainTimer = 0;
  private rifleShotCounter = 0;
  private rifleFocusId = -1;
  private rifleFocusHits = 0;
  private splashLock = false;
  private shieldTimer = 0;
  private shieldLayer = false;
  private overloadTime = 0;
  private lockOnTargetId = -1;
  private burnTick = 0;
  // ---- laser weapon state ----
  private laserPhase: 'idle' | 'charge' | 'fire' | 'recover' = 'idle';
  private laserTimer = 0;
  private laserAngle = 0;
  private laserTickTimer = 0;
  private laserFocusId = -1;
  private laserFocusStack = 0;
  private laserHitCount = 0;
  private manualAttack = false;
  private pendingSwings: { delay: number; dmgMul: number; angleOffset: number }[] = [];
  private enemyId = 1;

  // wave / score
  private wave = 0;
  private spawnQueue: { kind: EnemyKind; delay: number }[] = [];
  private waveClearTimer = 0;
  private kills = 0;
  private score = 0;
  private gold = 0;
  private combo = 0;
  private comboTimer = 0;
  private elapsed = 0;
  private waveMode: WaveMode = 'standard';
  private waveModeLabel = '常规入侵';
  private eliteBudget = 0;
  /** 已吃到的伤害类乘法加成层数，用于逐层递减（0.85^n） */
  private dmgStacks = 0;
  /** 已吃到的攻速类乘法加成层数，用于逐层递减（0.85^n） */
  private rateStacks = 0;
  private waveHpMul = 1;
  private waveStartTime = 0;
  private waveHit = false;
  private bestWaveCombo = 0;
  private waveEnemyTotal = 1;
  private waveEnrageAnnounced = false;
  /** 通关后玩家主动选择的无尽模式，敌人指数强化 */
  private endless = false;
  private victoryAwarded = false;
  private challenge: ChallengeKind = 'nohit';
  private challengeTarget = 1;
  private challengeSettled = false;
  private rerolls = 2;
  private rerollCount = 0;
  /** 幸运骰核：本波是否已用掉免费重抽 */
  private freeRerollUsed = false;
  /** 局外成长档案（localStorage 持久化） */
  private meta: MetaData = loadMeta();
  /** 本局战绩是否已计入档案，防止重复累计 */
  private metaCommitted = false;
  /** 棱镜残片反弹的下一次就绪时刻（elapsed 秒） */
  private mirrorReadyAt = 0;
  /** 新遗物运行时状态：数值护盾、双 Buff 计时、攻击计数与敌人标记/减速 */
  private relicShield = 0;
  private relicBuffs = { timeCrystal: 0, bloodRune: 0 };
  private echoAttackCount = 0;
  private relicEnemyEffects = new Map<number, { marked: boolean; slow: number; orbitCd: number }>();
  private shopOffers: ShopOffer[] = [];
  private draftOffers: Upgrade[] = [];
  /** 波间奖励改为天赋星盘加点：这里是未消耗的点数 */
  private talentPoints = 0;
  /** 本局已点亮的星盘节点 */
  private unlockedTalents = new Set<string>();
  // hazard & perfect
  private hazard: { x:number; y:number; r:number; active:number } | null = null;
  private hazardTick = 0;
  private perfectWindow = 0;
  // settings
  private shakeEnabled = true;
  private hapticsEnabled = true;
  private reduceMotion = false;

  // fx
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitStop = 0;
  private impactCooldown = 0;
  private timeScale = 1;
  private timeScaleRecovery = 2.2;
  /** 最近一次命中的"玩家 → 敌人"方向，震屏沿这个方向偏置，让打击有推力感 */
  private lastHitAngle = 0;
  private parryChain = 0;
  private parryChainTimer = 0;

  // ---- core system ----
  /** 本局所选角色 id，决定绑定核心与起始属性偏移 */
  private characterId = 'blade';
  private core: Core = CORE_MAP.bulletstorm;
  private weapon: Weapon = WEAPON_MAP.plasma_blade;
  private synergy: SynergyLevel = 'neutral';
  private resonance = 0;
  // Melee attack animation parameters.  The hit shape stays mathematical,
  // while this state describes the blade players actually see.
  private swingProgress = 0; // 1 -> 0 during the recovery window
  private swingSide = 1;     // -1 left, 1 right, 0 full spin
  private swingStep = 0;
  private swingAngleOffset = 0;
  private tier: 1 | 2 | 3 = 1;
  /** singularity black holes */
  private singularities: { x: number; y: number; t: number; life: number; r: number }[] = [];
  /** lingering burn / rift / blood zones */
  private zones: { x: number; y: number; r: number; life: number; maxLife: number; dps: number; color: string; slow: number; slowMul?: number }[] = [];
  /** burn mutation death trails — hurt the player, forcing movement */
  private burnTrails: { x: number; y: number; r: number; life: number; maxLife: number; dps: number }[] = [];
  /** bullet storm */
  private stormTime = 0;
  /** chrono field */
  private chronoTime = 0;
  private chronoDamageTaken = 0;
  /** blood pact */
  private bloodTime = 0;
  private spiralAngle = 0;

  // ---- wave curse ----
  private curseName = '';
  private curseGoldMul = 1;
  private curseScoreMul = 1;
  private curseSpeedMul = 1;
  private curseHpMul = 1;
  private flash = 0;
  private vignette = 0;
  private bgOffset = 0;
  private ambientT = 0;
  private glowCache = new Map<string, HTMLCanvasElement>();
  // ---- 画质档 ----
  /** 玩家选择的档位（持久化到 localStorage 'gfxQuality'） */
  private gfxQuality: GfxQuality = 'auto';
  /** 当前生效档位；'auto' 时由帧时探测从 high 逐级下调 */
  private gfxTier: GfxTier = 'high';
  /** 自适应探测：约 60 帧一个采样窗口 */
  private frameSampleTime = 0;
  private frameSampleCount = 0;
  /** 连续慢帧（平均 >20ms）累计时长，达 2s 降一档 */
  private slowSpan = 0;
  /** 开局后的热机时间，避开首帧 JIT / 资源初始化造成的误判 */
  private gfxWarmup = 0;
  // 渐变缓存：背景在 resize 时重建；暗角按量化后的 vignette 值重建
  private bgGradient: CanvasGradient | null = null;
  private vignetteGradient: CanvasGradient | null = null;
  private vignetteKey = -1;
  /** HUD 集合字段（synergies/relics/paths/enchant*）脏标记 */
  private hudCollectionsDirty = true;

  // overdrive ultimate + cheat
  private overdrive = 0;
  private overActive = 0;
  private overRequested = false;
  cheat = false;
  private dashHits = new Set<number>();
  private deathTimer = 0;
  private deathResult: GameOverResult | null = null;
  private lastDamageSource = '';

  // sfx throttles
  private lastShotSnd = -1;
  private lastHitSnd = -1;
  private lastGemSnd = -1;

  // input
  private keys = new Set<string>();
  private moveVec: Vec = { x: 0, y: 0 };
  private touchMove: Vec = { x: 0, y: 0 };
  private joyId: number | null = null;
  private joyOrigin: Vec = { x: 0, y: 0 };
  private joyPos: Vec = { x: 0, y: 0 };
  private joyActive = false;
  private dashRequested = false;
  private dashBuffer = 0;

  // background + menu demo
  private stars: { x: number; y: number; r: number; a: number; s: number }[] = [];
  private starsFar: { x: number; y: number; r: number; a: number; s: number }[] = [];
  private shapes: { x: number; y: number; r: number; rot: number; spin: number; sides: number; color: string; vy: number }[] = [];
  private demo: DemoDrone[] = [];

  constructor(canvas: HTMLCanvasElement, cb: Callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.cb = cb;
    this.coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    this.loop = this.loop.bind(this);
    this.loadQuality();
    this.resize();
    this.bindInput();
  }

  /* ------------------------------ setup ------------------------------ */

  resize = () => {
    const rect = this.canvas.getBoundingClientRect();
    this.W = Math.max(320, rect.width);
    this.H = Math.max(320, rect.height);
    this.resizeRenderTarget();
    this.stars = Array.from({ length: 60 }, () => ({
      x: Math.random() * this.W,
      y: Math.random() * this.H,
      r: rand(0.8, 2.1),
      a: rand(0.2, 0.8),
      s: rand(4, 18),
    }));
    this.starsFar = Array.from({ length: 40 }, () => ({
      x: Math.random() * this.W,
      y: Math.random() * this.H,
      r: rand(0.5, 1.1),
      a: rand(0.1, 0.35),
      s: rand(1.5, 5),
    }));
    const shapeColors = ['#7ef9e0', '#c77dff', '#ff5ea8', '#38bdf8'];
    this.shapes = Array.from({ length: 7 }, () => ({
      x: Math.random() * this.W,
      y: Math.random() * this.H,
      r: rand(36, 110),
      rot: rand(0, TAU),
      spin: rand(-0.35, 0.35),
      sides: pick([3, 4, 6]),
      color: pick(shapeColors),
      vy: rand(4, 12),
    }));
    this.px = clamp(this.px, 40, this.W - 40);
    this.py = clamp(this.py, 40, this.H - 40);
    this.rebuildGradients();
    this.requestFrame();
  };

  private resizeRenderTarget() {
    const cap = this.gfxTier === 'low' ? 1 : this.gfxTier === 'medium' || this.coarse ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const width = Math.floor(this.W * dpr);
    const height = Math.floor(this.H * dpr);
    if (this.dpr === dpr && this.canvas.width === width && this.canvas.height === height) return;
    this.dpr = dpr;
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.glowCache.clear();
    this.rebuildGradients();
    this.requestFrame();
  }

  /** 尺寸相关渐变缓存重建（resize 时调用）；暗角渐变按量化 vignette 惰性重建 */
  private rebuildGradients() {
    const g = this.ctx.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, '#0b111b');
    g.addColorStop(0.5, '#101927');
    g.addColorStop(1, '#0d1520');
    this.bgGradient = g;
    this.vignetteGradient = null;
    this.vignetteKey = -1;
  }

  private bindInput() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.repeat) return;
    if (e.target instanceof Element && e.target.closest('button, input, select, textarea') && k !== 'escape') return;
    if (k === 'escape' || k === 'p') { this.togglePause(); return; }
    if (this.state !== 'playing') return;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (this.keys.has(k)) return;
    this.keys.add(k);
    if (k === ' ') this.dashRequested = true;
    if (k === 'q' || k === 'e' || k === 'shift') this.overRequested = true;
    if (k === 'j' || k === 'f') this.manualAttack = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.state !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (this.joyId === null && x < this.W * 0.6) {
      this.joyId = e.pointerId;
      this.joyOrigin = { x, y };
      this.joyPos = { x, y };
      this.joyActive = true;
      this.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    this.dashRequested = true;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== this.joyId) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let dx = x - this.joyOrigin.x;
    let dy = y - this.joyOrigin.y;
    const d = Math.hypot(dx, dy);
    const max = 58;
    if (d > max) {
      this.joyOrigin.x += dx - (dx / d) * max;
      this.joyOrigin.y += dy - (dy / d) * max;
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    this.joyPos = { x: this.joyOrigin.x + dx, y: this.joyOrigin.y + dy };
    // after clamping, d <= max, so (dx/max, dy/max) has magnitude <= 1
    this.touchMove = { x: dx / max, y: dy / max };
    if (d < 8) this.touchMove = { x: 0, y: 0 };
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.joyActive = false;
      this.touchMove = { x: 0, y: 0 };
    }
  };

  /* ------------------------------ state ------------------------------ */

  private setState(s: GameState) {
    this.state = s;
    this.lastTime = 0;
    this.cb.onState(s);
    this.requestFrame();
  }

  /**
   * 开一局新的下潜。
   * @param characterId 角色 id；角色绑定的核心会自动装配，未知 id 时沿用上一局配置
   */
  startRun(characterId?: string, weaponId?: string) {
    this.loadQuality();
    const char: Character | undefined = CHARACTER_MAP[characterId ?? this.characterId];
    if (char) {
      this.characterId = char.id;
      if (CORE_MAP[char.coreId]) this.core = CORE_MAP[char.coreId];
    }
    if (weaponId && WEAPON_MAP[weaponId]) this.weapon = WEAPON_MAP[weaponId];
    // 星盘要在第一帧 syncHud 之前就知道本局武器，否则武器亲和着色会闪一下默认值
    this.hud.weaponKind = this.weapon.kind;
    this.hud.weaponColor = this.weapon.color;
    this.synergy = coreWeaponSynergy(this.core.id, this.weapon.id);
    this.resonance = 0;
    this.tier = 1;
    this.swingProgress = 0;
    this.swingSide = 1;
    this.swingStep = 0;
    this.swingAngleOffset = 0;
    this.singularities = [];
    this.zones = [];
    this.stormTime = 0;
    this.chronoTime = 0;
    this.chronoDamageTaken = 0;
    this.bloodTime = 0;
    this.curseName = '';
    this.curseGoldMul = 1;
    this.curseScoreMul = 1;
    this.curseSpeedMul = 1;
    this.curseHpMul = 1;
    this.keys.clear();
    this.touchMove = { x: 0, y: 0 };
    this.moveVec = { x: 0, y: 0 };
    this.joyId = null;
    this.joyActive = false;
    this.px = this.W / 2;
    this.py = this.H / 2;
    this.pvx = this.pvy = 0;
    this.hp = this.maxHp = 100;
    // ══════════ 局外成长：历史战绩换来的开局加成 ══════════
    this.meta = loadMeta();
    this.metaCommitted = false;
    const perks = metaPerks(this.meta);
    if (perks.bonusHp > 0) this.hp = this.maxHp = 100 + perks.bonusHp;
    this.iframe = 1;
    this.dashCd = 0;
    this.dashTime = 0;
    this.dashCharges = this.relics.includes('ghost_boots') ? 2 : 1;
    this.afterimages = [];
    
    // Weapon stats scaling
    const w = this.weapon;
    this.stats = {
      damage: w.baseDmg,
      fireRate: w.fireRate,
      speed: 268,
      bulletSpeed: 660,
      bulletR: 5,
      multishot: 1,
      pierce: 0,
      crit: 0.05,
      lifesteal: 0,
      dashCdMax: w.dashCd,
      magnet: 110,
      orbit: 0,
      explode: 0,
      frost: 0,
      aura: 0,
      chain: 0,
      homing: 0,
      ricochet: 0,
      thorns: 0,
      overcharge: 0,
      dashstrike: 0,
      execution: 0,
      perfect: 0,
      timewarp: 0,
      vampiric: 0,
      meleeReach: 1,
      meleeGuard: 0,
      meleeSpinWave: 0,
      shotgunPellets: 5,
      shotgunSpread: 0.55,
      shotgunPointBlank: 0,
      shotgunSlug: 0,
      shotgunSlugDmg: 1,
      shotgunSlugPierce: 2,
      shotgunBreach: 0,
       shotgunVolley: 0,
       rifleSeeker: 0,
       chainPower: 0,
       homingFuel: 0.4,
       homingTurn: 1,
       meleeExtraSwings: 0,
       meleeExtraDmg: 0.65,
       meleeSpread: 0,
       laserBeams: 1,
       laserBeamDmg: 1,
       laserDuration: 1,
       laserTickRate: 1,
       laserFocus: 0,
       laserFocusCap: 1.2,
       laserPierce: 0,
       laserRecycle: 0,
       laserMoveRelief: 0,
       laserDetonate: 0,
       laserTickCrit: 0,
       bladeSustain: 0,
       bladeArmor: 0,
       slowShell: 0,
       closeArmor: 0,
       lifestealBurst: 0,
        reloadHeal: 0,
        rangeArmor: 0,
        magnetCrit: 0,
        enchFrost: 0,
        enchMagma: 0,
        enchStorm: 0,
        enchNature: 0,
        enchShadow: 0,
        enchThunder: 0,
        enchBarrage: 0,
      };
    this.enchants = {};
    this.barrageApplied = 0;
    this.stormSpeedBuff = 0;
    this.laserPhase = 'idle';
    this.laserTimer = 0;
    this.laserTickTimer = 0;
    this.laserFocusId = -1;
    this.laserFocusStack = 0;
    this.laserHitCount = 0;
    this.manualAttack = false;
    // Core passives are applied once at run start; no tooltip without an effect.
    if (this.core.id === 'singularity') this.stats.magnet *= 1.25;
    if (this.core.id === 'phaseblade') this.stats.dashCdMax *= 0.82;
    if (this.core.id === 'bloodpact') this.stats.lifesteal += 0.06;
    // 角色起始属性偏移：在核心被动之后结算，让两者叠加而非互相覆盖
    this.applyCharacterBias(char);
    this.levels = {};
    this.dmgStacks = 0;
    this.rateStacks = 0;
    this.activeSynergies.clear();
    this.hudCollectionsDirty = true;
    // ══════════ 天赋星盘：清空后点亮起点，再补上角色的起始天赋（不消耗点数）══════════
    this.talentPoints = 0;
    this.unlockedTalents.clear();
    this.grantTalent(TALENT_ROOT_ID);
    for (const id of char?.startTalents ?? []) this.grantTalent(id);
    this.bullets = [];
    this.ebullets = [];
    this.enemies = [];
    this.particles = [];
    this.texts = [];
    this.lightningArcs = [];
    this.pickups = [];
    this.barrels = [];
    this.pylons = [];
    this.telegraphs = [];
    this.relics = [];
    this.relicOffers = [];
    this.relicGrantedWaves.clear();
    this.shieldLayer = false;
    this.shieldTimer = 0;
    this.overloadTime = 0;
    this.meleeStep = 0;
    this.meleeResetTimer = 0;
    this.dashChainCount = 0;
    this.dashChainTimer = 0;
    this.rifleShotCounter = 0;
    this.rifleFocusId = -1;
    this.rifleFocusHits = 0;
    this.spawnQueue = [];
    this.demo = [];
    this.wave = 0;
    this.kills = 0;
    this.score = 0;
    this.gold = perks.bonusGold;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsed = 0;
    this.waveMode = 'standard';
    this.waveModeLabel = '常规入侵';
    this.eliteBudget = 0;
    this.waveHpMul = 1;
    this.waveHit = false;
    this.bestWaveCombo = 0;
    this.waveEnrageAnnounced = false;
    this.challengeSettled = false;
    this.rerolls = 2;
    this.rerollCount = 0;
    this.freeRerollUsed = false;
    this.mirrorReadyAt = 0;
    this.relicShield = 0;
    this.relicBuffs.timeCrystal = 0;
    this.relicBuffs.bloodRune = 0;
    this.echoAttackCount = 0;
    this.relicEnemyEffects.clear();
    this.shopOffers = [];
    this.draftOffers = [];
    this.endless = false;
    this.victoryAwarded = false;
    this.dashHits.clear();
    this.shake = 0;
    this.hitStop = 0;
    this.impactCooldown = 0;
    this.flash = 0;
    this.timeScale = 1;
    this.timeScaleRecovery = 2.2;
    this.parryChain = 0;
    this.parryChainTimer = 0;
    this.overdrive = this.cheat ? 1 : 0;
    this.overActive = 0;
    this.overRequested = false;
    this.dashRequested = false;
    this.dashBuffer = 0;
    this.deathTimer = 0;
    this.deathResult = null;
    this.lastDamageSource = '';
    sfx.startBgm();
    this.setState('playing');
    this.nextWave();
  }

  setCheat(on: boolean) {
    this.cheat = on;
    if (on) {
      this.overdrive = 1;
      this.hp = this.maxHp;
    }
  }

  setShake(on: boolean) { this.shakeEnabled = on; if (!on) this.shake = 0; }
  setHaptics(on: boolean) { this.hapticsEnabled = on; }
  setReduceMotion(on: boolean) {
    this.reduceMotion = on;
    if (on) { this.hitStop = 0; this.flash = 0; this.shake = 0; }
  }
  getSettings() { return { shake: this.shakeEnabled, haptics: this.hapticsEnabled, reduceMotion: this.reduceMotion }; }

  /* ------------------------------ game feel ------------------------------ */

  /**
   * 施加一次手感反馈。所有维度按"取更重的那一个"叠加，
   * 所以同一帧里小反馈永远不会把大反馈冲掉（暴击 + 击杀同帧时保留击杀的顿帧）。
   *
   * 无障碍门控集中在这里：shake 需要 shakeEnabled 且非 reduceMotion，
   * hitStop 在 reduceMotion 下完全跳过（顿帧对前庭敏感人群最不友好）。
   */
  private applyFeel(f: FeelBeat) {
    if (f.shake !== undefined && this.shakeEnabled && !this.reduceMotion) {
      this.shake = Math.max(this.shake, f.shake);
    }
    if (f.hitStop !== undefined && !this.reduceMotion && (f.priority || this.impactCooldown <= 0 || this.hitStop > 0)) {
      this.hitStop = Math.max(this.hitStop, f.hitStop);
      this.impactCooldown = IMPACT_COOLDOWN;
    }
    if (f.flash !== undefined && !this.reduceMotion) this.flash = Math.max(this.flash, f.flash);
    if (f.timeScale !== undefined) {
      // 取 min：多个时缩同时命中时保留最慢的那个
      this.timeScale = Math.min(this.timeScale, f.timeScale);
      if (f.recovery !== undefined) this.timeScaleRecovery = f.recovery;
    } else if (f.recovery !== undefined) {
      this.timeScaleRecovery = f.recovery;
    }
  }

  /* ------------------------------ graphics quality ------------------------------ */

  /**
   * 切换画质档。'auto' 交给帧时探测（从 high 起逐级下调），
   * 'high'/'low' 手动锁定并覆盖自动结果。
   */
  setQuality(q: GfxQuality) {
    this.gfxQuality = q;
    try { localStorage.setItem(GFX_QUALITY_KEY, q); } catch { /* 隐私模式下写入失败，忽略 */ }
    // auto 重新从 high 起探测；手动档直接锁定
    this.gfxTier = q === 'auto' ? 'high' : q;
    this.resetQualityProbe();
    this.resizeRenderTarget();
  }

  getQuality(): GfxQuality { return this.gfxQuality; }

  /** 当前生效档位。渲染层据此决定粒子上限 / 扫描线 / glow 尺寸 */
  getTier(): GfxTier { return this.gfxTier; }

  private loadQuality() {
    let v: string | null = null;
    try { v = localStorage.getItem(GFX_QUALITY_KEY); } catch { /* 同上 */ }
    // 读不到（首次运行 / 隐私模式写入失败）时保留内存里已有的选择
    if (v === 'high' || v === 'low' || v === 'auto') this.gfxQuality = v;
    this.gfxTier = this.gfxQuality === 'auto' ? 'high' : this.gfxQuality;
    this.resetQualityProbe();
    this.resizeRenderTarget();
  }

  private resetQualityProbe() {
    this.frameSampleTime = 0;
    this.frameSampleCount = 0;
    this.slowSpan = 0;
    this.gfxWarmup = 1.5;
  }

  /** 当前生效的粒子上限 */
  private get particleCap(): number {
    if (this.reduceMotion || this.gfxTier === 'low') return PARTICLE_CAP.low;
    if (this.gfxTier === 'medium') return PARTICLE_CAP.medium;
    return PARTICLE_CAP.high;
  }

  /**
   * 氛围光晕的屏上半径系数。低档减半：这些大半径低透明度圆是纯装饰的填充率大户，
   * 与判定无关（aura 等表达机制范围的光圈不套用此系数）。
   */
  private get glowScale(): number { return this.gfxTier === 'low' ? 0.5 : 1; }

  /** 扫描线等全屏后处理开关（渲染层读取；低于 high 档一律关闭） */
  get scanlinesEnabled(): boolean { return this.gfxTier === 'high' && !this.reduceMotion; }

  // 按时间窗口采样，避免越卡越要等待更多时间才能降档。
  private sampleFrame(rawDt: number) {
    if (this.gfxWarmup > 0) { this.gfxWarmup -= rawDt; return; }
    if (this.gfxQuality !== 'auto' || this.gfxTier === 'low') return;
    this.frameSampleTime += rawDt;
    this.frameSampleCount++;
    if (this.frameSampleTime < 0.5) return;
    const span = this.frameSampleTime;
    const avg = span / this.frameSampleCount;
    this.frameSampleTime = 0;
    this.frameSampleCount = 0;
    if (avg > 0.020) {
      this.slowSpan += span;
      if (this.slowSpan >= 2) {
        this.gfxTier = this.gfxTier === 'high' ? 'medium' : 'low';
        this.slowSpan = 0;
        this.resizeRenderTarget();
        if (this.gfxTier === 'low') this.glowCache.clear();
      }
    } else {
      this.slowSpan = 0;
    }
  }

  togglePause() {
    if (this.state === 'playing') this.setState('paused');
    else if (this.state === 'paused') this.setState('playing');
  }

  resume() {
    if (this.state === 'paused') this.setState('playing');
  }

  quitToMenu() {
    this.enemies = [];
    this.bullets = [];
    this.ebullets = [];
    this.pickups = [];
    this.deathTimer = 0;
    this.deathResult = null;
    this.keys.clear();
    sfx.stopBgm();
    this.setState('menu');
  }

  getLevels(): Record<string, number> {
    return this.levels;
  }

  getRelicOffers(): Relic[] {
    return this.relicOffers;
  }

  triggerDash() {
    this.dashRequested = true;
  }

  triggerOverdrive() {
    this.overRequested = true;
  }

  /** Manual attack — melee uses this to parry / trigger props on demand. */
  triggerAttack() {
    this.manualAttack = true;
  }

  /** Overdrive charge multiplier from core×weapon synergy and combo relic. */
  private chargeMul() {
    const comboBoost = this.relics.includes('overclock_chip')
      ? 1 + Math.min(0.5, Math.floor(this.combo / 10) * 0.05)
      : 1;
    return SYNERGY_META[this.synergy].chargeMul * comboBoost;
  }

  /** 回声弹匣按一次完整攻击计数；激光只在进入持续照射阶段时记一次。 */
  private recordRelicAttack() {
    if (!this.relics.includes('echo_mag')) return;
    this.echoAttackCount++;
    if (this.echoAttackCount < 5) return;
    this.echoAttackCount = 0;
    const radius = 132;
    this.explosionFriendly(this.px, this.py, radius, this.stats.damage * 0.5 * this.coreDamageMul());
    this.ringBurst(this.px, this.py, this.core.color, radius);
    this.addText(this.px, this.py - 40, '回声脉冲!', this.core.color, 18);
  }

  /** 共振回路强化随机已有升级的主效果，保持强化有可感知的实际收益。 */
  private strengthenRandomOwnedUpgrade() {
    const owned = Object.keys(this.levels).filter((id) => (this.levels[id] ?? 0) > 0 && id !== TALENT_ROOT_ID);
    if (!owned.length) return;
    const id = pick(owned);
    const upgrade = UPGRADES.find((u) => u.id === id);
    const tags = upgrade?.tags ?? [];
    if (id.includes('hp')) {
      const gain = Math.max(1, Math.round(this.maxHp * 0.1));
      this.maxHp += gain;
      this.hp = Math.min(this.maxHp, this.hp + gain);
    } else if (id.includes('speed') || id.includes('dash') || tags.includes('mobility')) this.stats.speed *= 1.1;
    else if (tags.includes('rate') || /tempo|pump|tick/.test(id)) this.stats.fireRate *= 1.1;
    else if (tags.includes('sustain')) this.stats.lifesteal += Math.max(0.005, Math.max(this.stats.lifesteal, this.stats.bladeSustain, this.stats.lifestealBurst) * 0.1);
    else this.stats.damage *= 1.1;
    this.addText(this.W / 2, this.H * 0.4, `共振强化 · ${upgrade?.name ?? TALENT_MAP[id]?.name ?? id} +10%`, '#f59e0b', 18);
  }

  private relicEnemyEffect(e: Enemy) {
    let effect = this.relicEnemyEffects.get(e.id);
    if (!effect) {
      effect = { marked: false, slow: 0, orbitCd: 0 };
      this.relicEnemyEffects.set(e.id, effect);
    }
    return effect;
  }

  /**
   * 元素附魔选择 · 从第 2 波起每 3 波触发一次
   * 每次随机出现 3 种附魔供玩家选择，可与核心共鸣
   */
  offerEnchant() {
    const avail = ENCHANTS.filter((e) => (this.enchants[e.id] ?? 0) < e.max);
    if (avail.length === 0) {
      this.offerUpgrades();
      return;
    }
    // Sync enchant icons to HUD before showing the screen
    this.hud.enchantIcons = Object.entries(this.enchants)
      .filter(([_, lvl]) => lvl > 0)
      .map(([id]) => ENCHANT_MAP[id]?.icon ?? '?');
    this.hud.enchantLevels = { ...this.enchants };
    this.setState('enchantselect');
  }

  /** Apply an element enchant — these are universal across all weapons. */
  applyEnchant(id: string) {
    // T0 fix: this action is invoked from the enchant selection screen.
    // The old guard rejected `enchantselect`, so the overlay never closed and
    // the game appeared completely frozen.
    if (this.state !== 'enchantselect') return;
    const ench = ENCHANT_MAP[id];
    if (!ench) return;
    const cur = this.enchants[id] ?? 0;
    if (cur >= ench.max) {
      // Defensive fallback: never trap the player on a stale/maxed option.
      this.addText(this.W / 2, this.H * 0.35, `${ench.name} 已满级`, '#94a3b8', 18);
      // Continue the reward chain instead of skipping the wave's normal draft.
      this.offerUpgrades();
      return;
    }
    this.enchants[id] = cur + 1;
    this.hudCollectionsDirty = true;
    const key = `ench${id.charAt(0).toUpperCase()}${id.slice(1)}` as keyof typeof this.stats;
    (this.stats[key] as number)++;
    this.addText(this.W / 2, this.H * 0.35, `附魔 · ${ench.name} Lv${cur + 1}`, ench.color, 26);
    this.flash = Math.max(this.flash, 0.4);
    sfx.upgrade();
    // Apply barrage effect immediately (affects base weapon stats)
    this.applyBarrage();
    // Check if enchant resonates with core
    if (ench.tags.some((t) => this.core.effectTypes.includes(t))) {
      this.resonance++;
      const nt = coreTier(this.resonance);
      if (nt !== this.tier) {
        this.tier = nt;
        this.addText(this.W / 2, this.H * 0.28, `核心进阶 T${nt}!`, this.core.color, 30);
        this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 16) : this.shake;
        sfx.streak();
      }
    }
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(80, 300), Math.sin(a) * rand(80, 300), 0.5, rand(2, 4), ench.color, 'spark');
    }
    // Reset touch-only movement state. Keyboard state is deliberately kept so
    // holding WASD while confirming an enchant resumes movement immediately.
    if (this.joyId !== null) {
      try { this.canvas.releasePointerCapture(this.joyId); } catch { /* pointer may already be released */ }
    }
    this.joyId = null;
    this.joyActive = false;
    this.touchMove = { x: 0, y: 0 };
    this.moveVec = { x: 0, y: 0 };
    this.dashRequested = false;
    this.dashBuffer = 0;
    this.overRequested = false;
    // Reward flow is intentionally chained:
    // enchant -> relic (boss wave, if any) -> skill/shop -> next wave.
    // Previously enchant skipped the regular draft entirely.
    this.offerUpgrades();
  }

  /** Barrage enchant: extra swings for melee, extra pellets for shotgun, extra shots for rifle, extra beams for laser. */
  private applyBarrage() {
    const lvl = this.enchants.barrage ?? 0;
    const delta = lvl - this.barrageApplied;
    if (delta <= 0) return;
    // Apply only the newly gained level, preserving weapon-path bonuses.
    this.stats.meleeExtraSwings += delta;
    this.stats.shotgunPellets += delta * 3;
    this.stats.multishot += delta;
    this.stats.laserBeams += delta;
    this.stats.laserBeamDmg = Math.max(0.7, 1 - lvl * 0.1);
    this.barrageApplied = lvl;
  }

  /** Get enchant level for use in combat effects. */
  ench(id: EnchantId): number {
    return this.enchants[id] ?? 0;
  }

  /**
   * 元素附魔命中触发器 · 任何武器命中敌人都走这里
   * 效果由附魔类型决定，不由武器类型决定——这就是"魔法拼接"
   */
  private onHitEnchant(e: Enemy, hx: number, hy: number, dmg: number) {
    // Do not let aura/laser/zone ticks recursively create hundreds of zones.
    if (e.enchantCd > 0) return;
    const cadence = this.weapon.kind === 'laser' ? 0.2 : this.weapon.kind === 'shotgun' ? 0.14 : 0.1;
    e.enchantCd = cadence;

    // Frost: hard freeze. Frozen enemies take bonus damage.
    if (this.ench('frost') > 0) {
      // If already frozen, hit deals extra shatter damage.
      if (e.freeze > 0) {
        this.addText(hx, hy - 14, '碎冰!', '#7dd3fc', 12);
        this.damageEnemy(e, dmg * 0.3 * this.ench('frost'), hx, hy, false, 0, false);
      }
      e.freeze = Math.max(e.freeze, 0.6 + this.ench('frost') * 0.2);
      const crystalCount = this.reduceMotion ? 3 : 6 + ((Math.random() * 3) | 0);
      for (let i = 0; i < crystalCount; i++) {
        const a = (i / crystalCount) * TAU + rand(-0.16, 0.16);
        const speed = rand(45, 95);
        this.addParticle(e.x, e.y, Math.cos(a) * speed, Math.sin(a) * speed, 0.3, rand(1.8, 3.2), '#a5f3fc', 'shard');
      }
    }

    // Magma: one zone per proc window, capped to protect performance.
    if (this.ench('magma') > 0 && this.zones.length < 36) {
      const r = 38 + this.ench('magma') * 14;
      this.zones.push({
        x: hx, y: hy, r,
        life: 1.7, maxLife: 1.7,
        dps: this.stats.damage * (0.55 + this.ench('magma') * 0.28),
        color: '#ff6b35', slow: 0,
      });
      this.addParticle(hx, hy, 0, 0, 1, r * 0.55, '#ff6b35', 'smoke');
    }

    // Storm: attacks build movement momentum; decay is handled in updatePlayer.
    if (this.ench('storm') > 0) {
      const weaponGain = this.weapon.kind === 'shotgun' ? 0.022 : this.weapon.kind === 'laser' ? 0.012 : 0.035;
      this.stormSpeedBuff = Math.min(0.18 + this.ench('storm') * 0.12, this.stormSpeedBuff + weaponGain * this.ench('storm'));
      this.addParticle(this.px, this.py, rand(-60, 60), rand(-60, 60), 0.18, 1.4, '#67e8f9', 'spark');
    }

    // Nature: normalised by weapon hit frequency. No shotgun/laser instant full-heal.
    if (this.ench('nature') > 0) {
      const hitFactor = this.weapon.kind === 'melee' ? 0.42 : this.weapon.kind === 'shotgun' ? 0.08 : this.weapon.kind === 'laser' ? 0.055 : 0.14;
      const heal = Math.min(1.4, Math.max(0.08, dmg * 0.015)) * hitFactor * this.ench('nature');
      const beforeHeal = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + heal);
      if (this.hp > beforeHeal) {
        const leafCount = this.reduceMotion ? 2 : 5;
        for (let i = 0; i < leafCount; i++) {
          this.addParticle(this.px + rand(-12, 12), this.py + rand(-6, 8), rand(-24, 24), -80, 0.38, rand(1.6, 2.8), '#4ade80', 'spark');
        }
      }
    }

    // Shadow: controlled vortex generation, also capped.
    if (this.ench('shadow') > 0 && this.zones.length < 36) {
      const r = 52 + this.ench('shadow') * 17;
      this.zones.push({
        x: e.x, y: e.y, r,
        life: 1.65, maxLife: 1.65,
        dps: this.stats.damage * (0.42 + this.ench('shadow') * 0.24),
        color: '#a855f7', slow: 0.3,
      });
      this.ringBurst(e.x, e.y, '#a855f7', r * 0.5);
    }

    // Thunder: chance-based chain lightning; enchantCd throttle above keeps laser/aura sane.
    if (this.ench('thunder') > 0) {
      const lvl = this.ench('thunder');
      if (Math.random() < 0.12 + lvl * 0.06) {
        this.chainLightning(e, dmg * 0.5, 1 + lvl);
        this.flash = Math.max(this.flash, 0.15);
        this.addParticle(hx, hy, rand(-40, 40), rand(-90, -30), 0.22, 2, '#fde047', 'spark');
      }
    }
  }

  /**
   * 应用角色起始属性偏移。键名规则见 characters.ts 文件头：
   * 'hp' 抬生命上限，'xxxMul' 对 stats.xxx 做乘法，其余键对同名字段做加法。
   */
  private applyCharacterBias(char: Character | undefined) {
    if (!char) return;
    const stats = this.stats as unknown as Record<string, number>;
    for (const [key, val] of Object.entries(char.statBias)) {
      if (key === 'hp') {
        this.maxHp += val;
        this.hp = Math.max(1, this.hp + val);
        continue;
      }
      if (key.endsWith('Mul')) {
        const field = key.slice(0, -3);
        if (typeof stats[field] === 'number') stats[field] *= val;
        continue;
      }
      if (typeof stats[key] === 'number') stats[key] += val;
    }
  }

  openCharacterSelect() {
    this.enemies = [];
    this.bullets = [];
    this.ebullets = [];
    this.pickups = [];
    this.setState('characterselect');
  }

  openCoreSelect() {
    this.enemies = [];
    this.bullets = [];
    this.ebullets = [];
    this.pickups = [];
    this.setState('coreselect');
  }

  openWeaponSelect() {
    this.setState('weaponselect');
  }

  /* --------------------------- 天赋星盘 --------------------------- */

  /** 免费点亮一个节点（起始天赋／调试用），不检查邻接也不扣点数 */
  private grantTalent(nodeId: string) {
    if (this.unlockedTalents.has(nodeId)) return;
    this.applyUpgradeEffect(nodeId);
  }

  getUnlockedTalents(): Set<string> {
    return new Set(this.unlockedTalents);
  }

  getTalentPoints(): number {
    return this.talentPoints;
  }

  unlockTalent(nodeId: string) {
    if (this.state !== 'talent') return;
    const node = TALENT_MAP[nodeId];
    if (!node || !canUnlock(nodeId, this.unlockedTalents, this.weapon.kind)) return;
    const cost = talentCost(node);
    if (this.talentPoints < cost) return;
    this.applyUpgradeEffect(nodeId);
    this.talentPoints -= cost;
    this.hudCollectionsDirty = true;
    this.hud.talentPoints = this.talentPoints;
    this.flash = Math.max(this.flash, 0.3);
    sfx.talentUnlock();
  }

  closeTalentScreen() {
    if (this.state !== 'talent') return;
    this.setState('playing');
    this.nextWave();
  }

  getRunStats(): GameOverResult {
    return {
      score: Math.round(this.score),
      wave: this.wave,
      time: this.elapsed,
      kills: this.kills,
      cheated: this.cheat,
      synergies: [...this.activeSynergies],
      paths: UPGRADES
        .filter((u) => u.layer === 'root' && (this.levels[u.id] ?? 0) > 0)
        .map((u) => u.name),
      relics: [...this.relics],
      enchantLevels: { ...this.enchants },
      gold: Math.round(this.gold),
      deathCause: this.lastDamageSource || '未知',
      unlockedTalents: [...this.unlockedTalents],
    };
  }

  /** 局外成长档案（只读副本，供档案 UI 展示） */
  getMeta(): MetaData {
    return { ...this.meta };
  }

  /** 一局结束时将战绩计入档案；cheat 局不计，且每局只计一次 */
  private commitMeta() {
    if (this.cheat || this.metaCommitted) return;
    this.metaCommitted = true;
    this.meta.runs += 1;
    this.meta.totalKills += this.kills;
    this.meta.bestWave = Math.max(this.meta.bestWave, this.wave);
    if (this.victoryAwarded) this.meta.totalClears += 1;
    // 本局战绩可能刚好满足某个角色的解锁条件，落盘前统一结算
    for (const c of CHARACTERS) {
      if (!c.unlockCondition || this.meta.unlockedCharacters.includes(c.id)) continue;
      if (c.unlockCondition(this.meta)) this.meta.unlockedCharacters.push(c.id);
    }
    saveMeta(this.meta);
  }

  /** 通关后主动挑战无尽深渊：敌人进入指数强化曲线 */
  continueEndless() {
    if (this.state !== 'victory') return;
    this.endless = true;
    this.addText(this.W / 2, this.H * 0.3, '无尽深渊 · 敌人大幅强化', '#ff5f7e', 26);
    sfx.boss();
    this.offerUpgrades();
  }

  /** 通关后结算离场：胜利战绩计入排行榜 */
  finishRunVictorious() {
    if (this.state !== 'victory') return;
    this.commitMeta();
    this.cb.onGameOver(this.getRunStats());
    this.setState('gameover');
  }

  /** blood pact T3: cannot die while the field is up */
  private bloodImmune() {
    return this.core.id === 'bloodpact' && this.tier >= 3 && this.bloodTime > 0;
  }

  /* ------------------------------ waves ------------------------------ */

  private nextWave() {
    this.wave++;
    const w = this.wave;
    const isBoss = w % 5 === 0;
    this.telegraphs = [];
    this.barrels = [];
    this.pylons = [];
    this.burnTrails = [];
    this.burnTick = 0;

    // Spawn Explosive Barrels
    const barrelCount = isBoss ? 2 : (rand(2, 4) | 0);
    for (let i = 0; i < barrelCount; i++) {
      this.barrels.push({
        id: this.propId++,
        x: rand(90, this.W - 90),
        y: rand(90, this.H - 90),
        r: 16,
        hp: 15,
        maxHp: 15,
        flash: 0,
        armed: false,
        fuse: 0,
      });
    }

    // Spawn Tactical Pylon on wave >= 2
    if (w >= 2 && Math.random() < 0.65) {
      this.pylons.push({
        id: this.propId++,
        x: rand(120, this.W - 120),
        y: rand(120, this.H - 120),
        r: 18,
        hp: 35 + w * 5,
        maxHp: 35 + w * 5,
        kind: Math.random() < 0.5 ? 'heal' : 'shield',
        pulseTimer: 2.0,
        friendly: false,
        hackProgress: 0,
      });
    }
    const list: { kind: EnemyKind; delay: number }[] = [];

    this.waveMode = isBoss
      ? 'boss'
      : w < 3
        ? 'standard'
        : pick<WaveMode>(['standard', 'swarm', 'rush', 'arsenal', 'elite']);
    const modeNames: Record<WaveMode, string> = {
      standard: '常规入侵',
      swarm: '虫群暴走',
      rush: '极速猎杀',
      arsenal: '弹幕封锁',
      elite: '精英狩猎',
      boss: '首领降临',
    };
    this.waveModeLabel = modeNames[this.waveMode];
    const earlyElite = w === 4 ? 1 : w >= 3 && Math.random() < 0.3 ? 1 : 0;
    this.eliteBudget = this.waveMode === 'elite' ? 2 + Math.floor(w / 6) : earlyElite;
    this.waveHpMul = this.waveMode === 'swarm' ? 0.72 : this.waveMode === 'rush' ? 0.88 : 1;

    if (isBoss) {
      list.push({ kind: 'boss', delay: 0.2 });
      const adds = 3 + Math.floor(w / 5);
      for (let i = 0; i < adds; i++) list.push({ kind: pick(['grunt', 'runner'] as EnemyKind[]), delay: 0.6 + i * 0.35 });
      this.applyFeel(FEEL.bossWaveStart);
      sfx.boss();
    } else {
      let count = Math.round(6 + w * 1.8);
      if (this.waveMode === 'swarm') count = Math.round(count * 1.6);
      const pool: EnemyKind[] = ['grunt'];
      if (w >= 2) pool.push('runner');
      if (w >= 3) pool.push('shooter');
      if (w >= 4) pool.push('tank', 'runner', 'splitter');
      if (w >= 5) pool.push('shielder');
      if (w >= 6) pool.push('bomber', 'shooter');
      if (w >= 7) pool.push('sniper');
      if (w >= 8) pool.push('healer', 'shielder');
      if (w >= 11) pool.push('sniper', 'splitter', 'healer');
      if (this.waveMode === 'swarm') pool.push('grunt', 'grunt', 'runner', 'splitter');
      if (this.waveMode === 'rush') pool.push('runner', 'runner', 'bomber');
      if (this.waveMode === 'arsenal') pool.push('shooter', 'shooter', 'tank', 'sniper');
      const gap = this.waveMode === 'rush' || this.waveMode === 'swarm' ? [0.07, 0.22] : [0.12, 0.42];
      for (let i = 0; i < count; i++) list.push({ kind: pick(pool), delay: i * rand(gap[0], gap[1]) });
      this.applyFeel(FEEL.waveStart);
      sfx.wave();
    }

    // ---- 深渊诅咒：负面词条，但直接抬高本波收益 ----
    this.curseSpeedMul = 1;
    this.curseHpMul = 1;
    this.curseGoldMul = 1;
    this.curseScoreMul = 1;
    this.curseName = '';
    if (w >= 4 && Math.random() < 0.45) {
      const curse = pick([
        { n: '狂暴', s: 1.3, h: 1, g: 1.45, sc: 1.2, d: '敌人移速 +30%' },
        { n: '硬化', s: 1, h: 1.4, g: 1.2, sc: 1.5, d: '敌人生命 +40%' },
        { n: '增殖', s: 1.1, h: 1, g: 1.5, sc: 1.35, d: '敌人数量 +35%' },
        { n: '狂潮', s: 1.18, h: 1.2, g: 1.6, sc: 1.45, d: '敌人更快更硬' },
      ]);
      this.curseName = curse.n;
      this.curseSpeedMul = curse.s;
      this.curseHpMul = curse.h;
      this.curseGoldMul = curse.g;
      this.curseScoreMul = curse.sc;
      if (curse.n === '增殖' || curse.n === '狂潮') {
        const extra = Math.round(list.length * 0.35);
        const basePool = list.length ? list : [{ kind: 'grunt' as EnemyKind, delay: 0 }];
        for (let i = 0; i < extra; i++) {
          const src = basePool[(Math.random() * basePool.length) | 0];
          list.push({ kind: src.kind, delay: rand(0.2, 3.5) });
        }
      }
      this.addText(this.W / 2, this.H * 0.44, `诅咒 · ${curse.n} — ${curse.d}｜金币 ×${curse.g}`, '#ff5f7e', 20);
    }

    // ---- 新敌种定点编成：数量确定不进随机池，也不被增殖诅咒复制 ----
    if (!isBoss) {
      // 冲锋者：w≥5 起，虫群波不加（虫群本就贴脸压迫，再加冲刺过载）
      if (w >= 5 && this.waveMode !== 'swarm') {
        const n = w >= 9 ? 2 + ((Math.random() * 2) | 0) : 1 + ((Math.random() * 2) | 0);
        for (let i = 0; i < n; i++) list.push({ kind: 'charger', delay: rand(1, 3) });
      }
      // 孵化巢：w≥7 起，rush/swarm 波不加（快节奏波不适合持续刷兵）
      if (w >= 7 && this.waveMode !== 'swarm' && this.waveMode !== 'rush') {
        const n = w >= 11 ? 1 + ((Math.random() * 2) | 0) : 1;
        for (let i = 0; i < n; i++) list.push({ kind: 'nest', delay: rand(0.5, 2) });
      }
    }

    this.spawnQueue = list;
    this.waveClearTimer = 0;
    this.waveStartTime = this.elapsed;
    this.waveHit = false;
    this.freeRerollUsed = false;
    this.bestWaveCombo = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.waveEnemyTotal = Math.max(1, list.length);
    this.challengeSettled = false;
    this.waveEnrageAnnounced = false;
    // hazard placement: 22% chance on non-boss waves >=4, always on arsenal
    if (!isBoss && (this.waveMode === 'arsenal' || (w >= 4 && Math.random() < 0.28))) {
      const hr = Math.min(this.W, this.H) * 0.22 + rand(-20, 30);
      this.hazard = {
        x: rand(this.W*0.25, this.W*0.75),
        y: rand(this.H*0.28, this.H*0.72),
        r: hr,
        active: 0,
      };
      this.hazardTick = 0;
    } else {
      this.hazard = null;
    }
    this.challenge = isBoss ? 'nohit' : pick<ChallengeKind>(['nohit', 'speed', 'combo']);
    this.challengeTarget = this.challenge === 'speed'
      ? Math.max(12, list.length * 0.72 + 6)
      : this.challenge === 'combo'
        ? Math.min(16, Math.max(5, Math.floor(list.length * 0.58)))
        : 1;
    this.addText(this.W / 2, this.H * 0.36, `第 ${w} 波 · ${this.waveModeLabel}`, isBoss ? '#ff2e63' : '#7ef9e0', 30);
    this.shake = Math.max(this.shake, isBoss ? 12 : 4);
  }

  private spawnEnemy(kind: EnemyKind) {
    const w = this.wave;
    // ══════════ 数值曲线：统一收敛到 formulas.ts，调参只改那一处 ══════════
    const hpScale = enemyHpScale(w, this.waveHpMul, this.curseHpMul);
    const dmgScale = enemyDmgScale(w);
    const margin = 46;
    const side = (Math.random() * 4) | 0;
    let x = 0;
    let y = 0;
    if (side === 0) { x = rand(margin, this.W - margin); y = margin; }
    else if (side === 1) { x = this.W - margin; y = rand(margin, this.H - margin); }
    else if (side === 2) { x = rand(margin, this.W - margin); y = this.H - margin; }
    else { x = margin; y = rand(margin, this.H - margin); }
    if (Math.hypot(x - this.px, y - this.py) < 140) {
      x = this.W - x;
      y = this.H - y;
    }

    const base: Enemy = {
      id: this.enemyId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      r: 15,
      hp: 26 * hpScale,
      maxHp: 26 * hpScale,
      speed: 92,
      damage: 9,
      score: 10,
      color: ENEMY_COLORS[kind],
      flash: 0,
      hitScale: 1, impactAt: -Infinity,
      slow: 0,
      spawnDelay: 0.55,
      fireTimer: rand(0.8, 2),
      fuse: -1,
      wobble: rand(0, TAU),
      angle: 0,
      phase: 0,
      elite: false,
      stage: 1,
      mutation: [],
      shieldHp: 0,
      invuln: 0,
      mutTimer: rand(1, 2),
      enchantCd: 0,
      freeze: 0,
      timeStop: 0,
      flankSide: Math.random() < 0.5 ? -1 : 1,
      flankAngle: rand(Math.PI / 3, Math.PI / 2),
      flankRange: rand(80, 120),
      rangeHold: false,
    };

    switch (kind) {
      case 'runner':
        base.r = 11; base.hp = base.maxHp = 16 * hpScale; base.speed = 178; base.damage = 7; base.score = 12;
        break;
      case 'shooter':
        base.r = 14; base.hp = base.maxHp = 24 * hpScale; base.speed = 78; base.damage = 8; base.score = 16;
        break;
      case 'tank':
        base.r = 26; base.hp = base.maxHp = 90 * hpScale; base.speed = 54; base.damage = 16; base.score = 30;
        break;
      case 'bomber':
        base.r = 16; base.hp = base.maxHp = 22 * hpScale; base.speed = 132; base.damage = 24; base.score = 20;
        break;
      case 'boss': {
        base.r = 46;
        // 第 15 波是终极首领"深渊之心"：更大、更狠、值得一个终局
        const isFinal = w >= FINAL_WAVE && !this.endless;
        const over2 = Math.max(0, w - FINAL_WAVE);
        const bossMul = (isFinal ? 1.55 : 1) * (over2 > 0 ? Math.pow(1.1, over2) : 1);
        base.hp = base.maxHp = (460 + w * 140) * 0.9 * bossMul;
        base.speed = isFinal ? 62 : 56;
        base.damage = isFinal ? 26 : 22;
        base.score = isFinal ? 600 : 260;
        base.spawnDelay = 1.1;
        if (isFinal) base.r = 54;
        break;
      }
      case 'shielder':
        // frontal shield blocks bullets — flank it, dash through it, or blow it up
        base.r = 20; base.hp = base.maxHp = 58 * hpScale; base.speed = 74; base.damage = 14; base.score = 34;
        break;
      case 'splitter':
        // dies into two minions
        base.r = 18; base.hp = base.maxHp = 34 * hpScale; base.speed = 96; base.damage = 10; base.score = 22;
        break;
      case 'sniper':
        // charges a telegraphed laser, huge damage, fragile
        base.r = 13; base.hp = base.maxHp = 20 * hpScale; base.speed = 62; base.damage = 26; base.score = 38;
        base.fuse = rand(1.6, 2.6);
        break;
      case 'healer':
        // heals nearby enemies — kill it first
        base.r = 15; base.hp = base.maxHp = 40 * hpScale; base.speed = 70; base.damage = 8; base.score = 40;
        base.fireTimer = 1.2;
        break;
      case 'charger':
        // 冲锋者：蓄力锁向后直线冲刺，预警线明确 —— 侧移即可躲开
        base.r = 17; base.hp = base.maxHp = 30 * hpScale; base.speed = 88; base.damage = 18; base.score = 26;
        base.fireTimer = 1.4; // 初始冷却，落地后不立刻起手
        break;
      case 'nest':
        // 孵化巢：低速远离玩家，周期孵化杂兵 —— 优先拔除
        base.r = 22; base.hp = base.maxHp = 55 * hpScale; base.speed = 36; base.damage = 10; base.score = 44;
        base.fireTimer = 2.2; // 首次孵化前的喘息窗口
        break;
    }
    base.damage *= dmgScale;
    base.speed *= this.curseSpeedMul;

    // elite variant — bigger, tougher, richer rewards
    if (kind !== 'boss' && w >= 3 && (this.eliteBudget > 0 || (w >= 6 && Math.random() < 0.13 + w * 0.008))) {
      base.elite = true;
      this.eliteBudget = Math.max(0, this.eliteBudget - 1);
      base.hp = base.maxHp = base.hp * 2.6;
      base.r *= 1.4;
      base.damage *= 1.3;
      base.score = Math.round(base.score * 3);
      base.speed *= 0.92;
    }

    // ══════════ 变异系统：后期敌人行为进化，杜绝割草 ══════════
    // 词缀不是"更多血"，而是改变击杀方式：
    //  shield   铁壁 —— 前 3 次伤害减免 85%，需要持续输出消耗护盾
    //  phase    相位 —— 周期性短暂无敌，需要抓住间隙输出
    //  burn     焚躯 —— 死后留下燃烧地带，逼你边打边走
    //  frenzy   狂怒 —— 低血量时移速攻速暴涨，需要快速斩杀
    //  guardian 守护 —— 附近敌人减伤 35%，必须优先处理
    if (kind !== 'boss' && w >= 4) {
      let mutCount = 0;
      const r = Math.random();
      if (w >= 13) mutCount = r < 0.18 ? 2 : r < 0.52 ? 1 : 0;
      else if (w >= 9) mutCount = r < 0.12 ? 2 : r < 0.4 ? 1 : 0;
      else if (w >= 6) mutCount = r < 0.22 ? 1 : 0;
      else if (w >= 4) mutCount = r < 0.12 ? 1 : 0;
      if (base.elite) mutCount = Math.max(mutCount, w >= 11 ? 2 : 1);
      const pool = ['shield', 'phase', 'burn', 'frenzy', 'guardian'];
      while (mutCount > 0 && pool.length) {
        const idx = (Math.random() * pool.length) | 0;
        base.mutation.push(pool[idx]);
        pool.splice(idx, 1);
        mutCount--;
      }
      if (base.mutation.includes('shield')) base.shieldHp = 3;
    }

    this.enemies.push(base);
    this.ringBurst(x, y, base.elite ? '#ffd166' : base.color, base.r * (base.elite ? 1.6 : 1));
  }

  /* ------------------------------ loop ------------------------------ */

  private requestFrame() {
    if (!this.destroyed && !this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  private loop(t: number) {
    this.raf = 0;
    if (this.destroyed) return;
    if (this.state !== 'playing' && this.state !== 'dying') {
      this.render(0);
      return;
    }
    if (!this.lastTime) this.lastTime = t;
    let dt = (t - this.lastTime) / 1000;
    this.lastTime = t;
    // 自适应画质用未截断的原始帧时采样（dt 会被 clamp 到 1/25，掩盖真实卡顿）
    const rawDt = dt;
    dt = Math.min(dt, 1 / 25);
    if (dt <= 0.0004) {
      this.render(dt);
      this.requestFrame();
      return;
    }
    this.sampleFrame(rawDt);
    this.ambientT += dt;
    this.impactCooldown = Math.max(0, this.impactCooldown - dt);
    this.shake *= Math.exp(-12 * dt);
    this.flash *= Math.exp(-18 * dt);
    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt * 18);
      e.hitScale += (1 - e.hitScale) * Math.min(1, dt * 22);
    }

    if (this.state === 'playing') {
      this.timeScale += (1 - this.timeScale) * Math.min(1, dt * this.timeScaleRecovery * (2 - this.timeScale));
      if (this.timeScale > 0.985) { this.timeScale = 1; this.timeScaleRecovery = 2.2; }
      const stopped = Math.min(dt, this.hitStop);
      this.hitStop = Math.max(0, this.hitStop - dt);
      if (stopped > 0) this.updateParticles(stopped);
      if (dt > stopped) this.update((dt - stopped) * this.timeScale);
    } else if (this.state === 'dying') {
      this.updateDying(dt);
    }
    this.render(dt);
    if (this.state === 'playing' || this.state === 'dying') this.requestFrame();
  }

  getHud(): Hud {
    this.syncHud();
    return this.hud;
  }

  private syncHud() {
    this.hud.hp = Math.max(0, Math.round(this.hp));
    this.hud.maxHp = Math.round(this.maxHp);
    this.hud.score = Math.round(this.score);
    this.hud.wave = this.wave;
    this.hud.combo = this.combo;
    this.hud.comboTimer = this.comboTimer;
    const maxCharges = this.relics.includes('ghost_boots') ? 2 : 1;
    this.hud.dashReady = this.dashCharges >= maxCharges ? 1 : this.dashCharges > 0 ? 0.99 : 1 - clamp(this.dashCd / this.stats.dashCdMax, 0, 1);
    this.hud.enemiesLeft = this.enemies.length + this.spawnQueue.length;
    this.hud.waveEnemyTotal = this.waveEnemyTotal;
    this.hud.time = this.elapsed;
    this.hud.level = Object.values(this.levels).reduce((a, b) => a + b, 0) + 1;
    this.hud.overdrive = clamp(this.overdrive, 0, 1);
    this.hud.overReady = this.overdrive >= 1 || this.cheat;
    this.hud.cheat = this.cheat;
    this.hud.rerolls = this.rerolls;
    this.hud.gold = Math.round(this.gold);
    this.hud.rerollCost = this.getRerollCost();
    if (this.hudCollectionsDirty) {
      this.hudCollectionsDirty = false;
      this.hud.synergies = [...this.activeSynergies];
      this.hud.relics = [...this.relics];
      this.hud.paths = UPGRADES
        .filter((u) => u.layer === 'root' && (this.levels[u.id] ?? 0) > 0)
        .map((u) => u.name);
      this.hud.enchantLevels = { ...this.enchants };
      this.hud.enchantIcons = Object.entries(this.enchants)
        .filter(([, level]) => level > 0)
        .map(([id]) => ENCHANT_MAP[id]?.icon ?? '?');
    }
    this.hud.parryChain = this.parryChain;
    this.hud.characterId = this.characterId;
    this.hud.talentPoints = this.talentPoints;
    this.hud.coreId = this.core.id;
    this.hud.coreName = this.core.name;
    this.hud.coreIcon = this.core.icon;
    this.hud.coreColor = this.core.color;
    this.hud.coreTier = this.tier;
    this.hud.resonance = this.resonance;
    this.hud.curse = this.curseName;
    this.hud.waveMode = this.waveModeLabel;
    this.hud.weaponId = this.weapon.id;
    this.hud.weaponName = this.weapon.name;
    this.hud.weaponIcon = this.weapon.icon;
    this.hud.weaponColor = this.weapon.color;
    this.hud.weaponKind = this.weapon.kind;
    const boss = this.enemies.find((e) => e.kind === 'boss' && !e.dead);
    if (boss) {
      this.hud.bossHp = Math.max(0, Math.round(boss.hp));
      this.hud.bossMaxHp = Math.round(boss.maxHp);
      this.hud.bossName = this.wave >= FINAL_WAVE && !this.endless
        ? '最终领主 · 深渊之心'
        : `第 ${this.wave} 波 · 深渊领主`;
    } else {
      this.hud.bossHp = 0;
      this.hud.bossMaxHp = 0;
      this.hud.bossName = '';
    }
    const age = this.state === 'playing' ? this.elapsed - this.waveStartTime : 0;
    this.hud.waveAge = age;
    this.hud.enrageTier = age > 55 ? 3 : age > 35 ? 2 : age > 20 ? 1 : 0;
    this.hud.synergyLevel = this.synergy;
    this.hud.synergyLabel = SYNERGY_META[this.synergy].label;
    this.hud.synergyColor = SYNERGY_META[this.synergy].color;
    this.hud.contextualHint = this.getContextualHint();
    const live = this.enemies.length + this.spawnQueue.length;
    if (this.challenge === 'nohit') {
      this.hud.objective = this.waveHit ? '无伤挑战失败' : '无伤清场';
      this.hud.objectiveProgress = this.waveHit ? 0 : clamp(1 - live / this.waveEnemyTotal, 0, 1);
      this.hud.objectiveFailed = this.waveHit;
    } else if (this.challenge === 'speed') {
      const left = Math.max(0, this.challengeTarget - (this.elapsed - this.waveStartTime));
      this.hud.objective = `限时清场 ${left.toFixed(1)}s`;
      this.hud.objectiveProgress = clamp(left / this.challengeTarget, 0, 1);
      this.hud.objectiveFailed = left <= 0;
    } else {
      this.hud.objective = `连杀挑战 ${this.bestWaveCombo}/${this.challengeTarget}`;
      this.hud.objectiveProgress = clamp(this.bestWaveCombo / this.challengeTarget, 0, 1);
      this.hud.objectiveFailed = false;
    }
  }

  /** Context-sensitive combat help. Only shows the one action relevant now. */
  private getContextualHint() {
    if (this.state !== 'playing') return '';
    const armed = this.barrels.find((b) => b.armed && Math.hypot(b.x - this.px, b.y - this.py) < 190);
    if (armed) return '雷桶已过载 · 冲刺离开黄色内圈';
    const hostilePylon = this.pylons.find((p) => !p.friendly && Math.hypot(p.x - this.px, p.y - this.py) < 125);
    if (hostilePylon) return `保持在圈内接管${hostilePylon.kind === 'heal' ? '治疗' : '护盾'}塔柱`;
    if (this.weapon.kind === 'melee') {
      const nearBullet = this.ebullets.some((b) => Math.hypot(b.x - this.px, b.y - this.py) < 130);
      if (nearBullet) return '敌弹接近 · 按 J / 挥砍键反弹';
      const prop = this.barrels.some((b) => !b.armed && Math.hypot(b.x - this.px, b.y - this.py) < 130);
      if (prop) return '挥砍雷桶后有 0.42 秒撤离窗口';
    }
    if (this.weapon.kind === 'laser') {
      if (this.laserPhase === 'charge') return '光束蓄力 · 用身体朝向敌群';
      if (this.laserPhase === 'fire') return '光束扫射中 · 移速降低，提前规划退路';
      if (this.laserPhase === 'recover') return '光矛冷却中 · 利用冲刺重新站位';
    }
    return '';
  }

  /* ------------------------------ update ------------------------------ */

  /** 双指针原地移除 dead 实体，每帧 update 末尾调用一次 */
  private compactEnemies() {
    const arr = this.enemies;
    let w = 0;
    const n = arr.length;
    for (let r = 0; r < n; r++) {
      if (!arr[r].dead) arr[w++] = arr[r];
    }
    arr.length = w;
  }

  private update(dt: number) {
    this.elapsed += dt;
    this.grid.rebuild(this.enemies);
    this.bgOffset += dt * 18;
    this.vignette += ((this.hp / this.maxHp < 0.34 ? 1 : 0) - this.vignette) * Math.min(1, dt * 4);
    if (this.parryChainTimer > 0) {
      this.parryChainTimer -= dt;
      if (this.parryChainTimer <= 0) this.parryChain = 0;
    }

    this.updateInput();
    this.updateCore(dt);
    this.updatePlayer(dt);
    this.updateTelegraphs(dt);
    this.updateBarrels(dt);
    this.updatePylons(dt);
    this.updateBurnTrails(dt);
    this.updatePendingSwings(dt);
    this.updateLaser(dt);
    if (this.state !== 'playing') {
      this.updateParticles(dt);
      this.compactEnemies();
      return;
    }
    this.updateWave(dt);
    if (this.state !== 'playing') {
      this.updateParticles(dt);
      this.compactEnemies();
      return;
    }
    this.updateEnemies(dt);
    if (this.state !== 'playing') {
      this.updateParticles(dt);
      this.compactEnemies();
      return;
    }
    this.updateBullets(dt);
    this.updateEnemyBullets(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.compactEnemies();

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
  }

  private updateDying(dt: number) {
    this.bgOffset += dt * 7;
    this.timeScale += (0.55 - this.timeScale) * Math.min(1, dt * 3);
    this.updateParticles(dt);
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      b.life -= dt * 2;
      b.vx *= Math.pow(0.02, dt);
      b.vy *= Math.pow(0.02, dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0) this.removeEnemyBullet(i);
    }
    this.deathTimer -= dt;
    if (this.deathTimer <= 0 && this.deathResult) {
      this.deathResult = null;
      this.setState('gameover');
    }
  }

  /** Follow-up melee swings from the multi-strike path. */
  private updatePendingSwings(dt: number) {
    if (!this.pendingSwings.length) return;
    const s = this.stats;
    for (let i = this.pendingSwings.length - 1; i >= 0; i--) {
      const sw = this.pendingSwings[i];
      sw.delay -= dt;
      if (sw.delay > 0) continue;
      this.pendingSwings.splice(i, 1);

      const radius = (82 + s.bulletR * 2.8) * s.meleeReach;
      const arc = s.meleeSpread ? TAU : 2.0;
      const baseAngle = this.facing + sw.angleOffset;
      this.swingProgress = Math.max(this.swingProgress, 0.75);
      this.swingSide = this.swingSide === 0 ? 1 : -this.swingSide;
      this.swingStep = 1;
      this.swingAngleOffset = sw.angleOffset;
      sfx.slash(2);

      const en = this.enemies.length;
      for (let k = 0; k < en; k++) {
        const e = this.enemies[k];
        if (e.dead || e.spawnDelay > 0) continue;
        const dx = e.x - this.px;
        const dy = e.y - this.py;
        if (Math.hypot(dx, dy) > radius + e.r) continue;
        let inArc = arc >= TAU;
        if (!inArc) {
          let diff = Math.atan2(dy, dx) - baseAngle;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          inArc = Math.abs(diff) < arc / 2;
        }
        if (!inArc) continue;
        const crit = this.cheat || Math.random() < s.crit;
        const dmg = s.damage * sw.dmgMul * (crit ? 2.4 : 1) * this.coreDamageMul();
        if (e.kind === 'bomber' && e.fuse >= 0) {
          e.fuse = -1;
          this.addText(e.x, e.y - 12, '拆弹!', '#38f8d4', 13);
        }
        this.damageEnemy(e, dmg, e.x, e.y, crit, 1.0);
      }
      const bn = this.barrels.length;
      for (let k = 0; k < bn; k++) {
        const b = this.barrels[k];
        if (Math.hypot(b.x - this.px, b.y - this.py) < radius + b.r) this.damageBarrel(b, s.damage);
      }
      for (let k = 0; k < 4; k++) {
        const a = baseAngle + rand(-arc / 2, arc / 2);
        this.addParticle(this.px + Math.cos(a) * radius * 0.7, this.py + Math.sin(a) * radius * 0.7,
          Math.cos(a) * rand(50, 160), Math.sin(a) * rand(50, 160), 0.2, rand(1.4, 2.8), '#2dd4bf', 'spark');
      }
    }
  }

  /**
   * Laser weapon: charge → sustained sweeping beam → recovery.
   * Movement is heavily penalised while firing, which is the cost of its DPS.
   */
  private updateLaser(dt: number) {
    if (this.weapon.kind !== 'laser') return;
    const s = this.stats;
    this.laserTimer -= dt;

    if (this.laserPhase === 'idle') {
      const target = this.nearestEnemy(this.px, this.py, this.weapon.range);
      if (target) {
        this.laserPhase = 'charge';
        this.laserTimer = 0.34;
        this.laserAngle = Math.atan2(target.y - this.py, target.x - this.px);
        sfx.dash();
      }
      return;
    }

    if (this.laserPhase === 'charge') {
      const target = this.nearestEnemy(this.px, this.py, this.weapon.range);
      if (target) this.laserAngle = Math.atan2(target.y - this.py, target.x - this.px);
      if (Math.random() < dt * 30) {
        const a = Math.random() * TAU;
        const d = rand(30, 70);
        this.addParticle(this.px + Math.cos(a) * d, this.py + Math.sin(a) * d,
          -Math.cos(a) * 220, -Math.sin(a) * 220, 0.22, rand(1.5, 3), '#a78bfa', 'spark');
      }
      if (this.laserTimer <= 0) {
        this.laserPhase = 'fire';
        this.laserTimer = 0.75 * s.laserDuration;
        this.laserTickTimer = 0;
        this.laserHitCount = 0;
        this.recordRelicAttack();
        this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 5) : this.shake;
        sfx.heavySlash();
      }
      return;
    }

    if (this.laserPhase === 'fire') {
      // The beam slowly tracks the nearest target — you still have to aim with your body.
      const target = this.nearestEnemy(this.px, this.py, this.weapon.range * 1.15);
      if (target) {
        const want = Math.atan2(target.y - this.py, target.x - this.px);
        let diff = want - this.laserAngle;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        this.laserAngle += diff * Math.min(1, dt * 3.2);
      }

      this.laserTickTimer -= dt;
      const tickInterval = 0.1 / s.laserTickRate;
      if (this.laserTickTimer <= 0) {
        this.laserTickTimer = tickInterval;
        this.fireLaserTick();
      }

      if (Math.random() < dt * 26) {
        const a = this.laserAngle + rand(-0.2, 0.2);
        const d = rand(40, this.weapon.range);
        this.addParticle(this.px + Math.cos(a) * d, this.py + Math.sin(a) * d,
          rand(-40, 40), rand(-40, 40), 0.28, rand(1.4, 3), '#c4b5fd', 'spark');
      }

      if (this.laserTimer <= 0) {
        this.laserPhase = 'recover';
        // Recovery is the real cost — no free sustained damage.
        this.laserTimer = (0.55 / Math.max(0.4, s.fireRate)) * (this.levels.path_sustain ? 0.75 : 1);
        if (s.laserRecycle && this.laserHitCount > 0) {
          const heal = Math.min(this.maxHp * 0.1, this.laserHitCount * 0.5);
          this.hp = Math.min(this.maxHp, this.hp + heal);
          this.overdrive = Math.min(1, this.overdrive + Math.min(0.2, this.laserHitCount * 0.006));
          this.addText(this.px, this.py - 34, `热能回收 +${Math.round(heal)}`, '#c4b5fd', 16);
        }
        this.laserFocusStack = 0;
        this.laserFocusId = -1;
      }
      return;
    }

    if (this.laserPhase === 'recover' && this.laserTimer <= 0) {
      this.laserPhase = 'idle';
    }
  }

  /** One damage tick of the laser beam across all its sub-beams. */
  private fireLaserTick() {
    const s = this.stats;
    const beams = s.laserBeams;
    const spread = beams > 1 ? 0.16 + beams * 0.05 : 0;
    const range = this.weapon.range;

    for (let bi = 0; bi < beams; bi++) {
      const a = this.laserAngle + (beams === 1 ? 0 : (bi / (beams - 1) - 0.5) * spread * 2);
      const dirX = Math.cos(a);
      const dirY = Math.sin(a);
      let hitOne = false;

      const candidates = this.enemies
        .filter((e) => !e.dead && e.spawnDelay <= 0)
        .map((e) => {
          const rel = (e.x - this.px) * dirX + (e.y - this.py) * dirY;
          const perp = Math.abs(-(e.x - this.px) * dirY + (e.y - this.py) * dirX);
          return { e, rel, perp };
        })
        .filter((c) => c.rel > 0 && c.rel < range && c.perp < c.e.r + 11)
        .sort((p, q) => p.rel - q.rel);

      for (const c of candidates) {
        let dmg = s.damage * s.laserBeamDmg * this.coreDamageMul();
        // Focus path: sustained fire on the same target ramps hard.
        if (s.laserFocus) {
          if (this.laserFocusId === c.e.id) this.laserFocusStack = Math.min(this.laserFocusStack + 0.06, s.laserFocusCap);
          else { this.laserFocusId = c.e.id; this.laserFocusStack = 0; }
          dmg *= 1 + this.laserFocusStack;
          if (this.laserFocusStack >= s.laserFocusCap - 0.01) {
            dmg *= 1.25;
            if (s.laserDetonate && c.e.hp <= dmg) {
              this.explosionFriendly(c.e.x, c.e.y, 105, s.damage * 4);
              this.ringBurst(c.e.x, c.e.y, '#f0abfc', 105);
            }
          }
        }
        const crit = this.cheat || Math.random() < s.crit + s.laserTickCrit;
        if (crit) dmg *= 2.2;
        this.damageEnemy(c.e, dmg, c.e.x, c.e.y, crit, 0.05);
        this.laserHitCount++;
        hitOne = true;
        if (!s.laserPierce) break;
      }
      void hitOne;
    }
  }

  private updateBurnTrails(dt: number) {
    for (let i = this.burnTrails.length - 1; i >= 0; i--) {
      const b = this.burnTrails[i];
      b.life -= dt;
      if (b.life <= 0) { this.burnTrails.splice(i, 1); continue; }
      if (Math.random() < dt * 22) {
        const a = Math.random() * TAU;
        this.addParticle(b.x + Math.cos(a) * b.r * rand(0, 0.8), b.y + Math.sin(a) * b.r * rand(0, 0.8), rand(-24, 24), rand(-40, -8), 0.55, rand(1.5, 3), '#fb923c', 'smoke');
      }
      // Damage player while standing inside, dashing dodges it.
      if (this.dashTime <= 0 && Math.hypot(this.px - b.x, this.py - b.y) < b.r + this.pr) {
        if (this.burnTick <= 0) {
          this.burnTick = 0.35;
          this.hurtPlayer(b.dps * 0.35, 0, 0, '焚躯灼烧');
          if (this.state !== 'playing') return;
          this.addText(this.px, this.py - 26, '灼烧!', '#fb923c', 14);
        }
      } else if (this.burnTick > 0) {
        this.burnTick = Math.max(0, this.burnTick - dt * 1.2);
      }
    }
  }

  private updateTelegraphs(dt: number) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.life -= dt;
      if (t.life <= 0) {
        if (t.onFire) t.onFire();
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private updateBarrels(dt: number) {
    // 倒序：detonateBarrel 会 splice 自身
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      b.flash = Math.max(0, b.flash - dt * 5);
      if (!b.armed) continue;
      b.fuse -= dt;
      // Clear, fair warning: armed mine can still be avoided or dashed away from.
      if (Math.random() < dt * 18) {
        const a = Math.random() * TAU;
        this.addParticle(b.x, b.y, Math.cos(a) * rand(24, 90), Math.sin(a) * rand(24, 90), 0.22, rand(1, 2.4), '#facc15', 'spark');
      }
      if (b.fuse <= 0) this.detonateBarrel(b);
    }
  }

  private updatePylons(dt: number) {
    for (let i = this.pylons.length - 1; i >= 0; i--) {
      const p = this.pylons[i];
      
      // Stand-near zone-control hack logic
      if (!p.friendly) {
        const dToPlayer = Math.hypot(this.px - p.x, this.py - p.y);
        if (dToPlayer < 110 && this.hp > 0 && this.state === 'playing') {
          p.hackProgress += dt;
          if (p.hackProgress >= 1.6) {
            p.friendly = true;
            p.hackProgress = 0;
            p.pulseTimer = 0.15; // pulse instantly on capture!
            p.hp = p.maxHp;
            this.addText(p.x, p.y - 24, '安全接管!', '#38f8d4', 18);
            this.ringBurst(p.x, p.y, '#38f8d4', 92);
            sfx.perfect();
            if (this.hapticsEnabled) { try { navigator.vibrate([15, 10]); } catch {} }
          }
        } else {
          p.hackProgress = Math.max(0, p.hackProgress - dt * 1.5);
        }
      }

      p.pulseTimer -= dt;
      if (p.pulseTimer <= 0) {
        p.pulseTimer = 2.4;
        const R = 180;
        if (p.friendly) {
          if (Math.hypot(this.px - p.x, this.py - p.y) < R) {
            if (p.kind === 'heal') {
              this.hp = Math.min(this.maxHp, this.hp + 8);
              this.addText(this.px, this.py - 28, '塔柱治疗 +8', '#34d399', 12);
            } else {
              this.overdrive = Math.min(1, this.overdrive + 0.12);
              this.shieldLayer = true;
              this.addText(this.px, this.py - 28, '塔柱护盾', '#60a5fa', 12);
            }
            this.ringBurst(p.x, p.y, p.kind === 'heal' ? '#34d399' : '#60a5fa', R * 0.5);
          }
          continue;
        }
        let activeCount = 0;
        for (const e of this.enemies) {
          if (e.spawnDelay > 0 || e.hp <= 0) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < R) {
            activeCount++;
            if (p.kind === 'heal') {
              e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.12);
            }
          }
        }
        if (activeCount) {
          this.ringBurst(p.x, p.y, p.kind === 'heal' ? '#34d399' : '#60a5fa', R * 0.5);
        }
      }
    }
  }

  private damagePylon(p: PropPylon, dmg: number) {
    if (p.friendly || p.hp <= 0) return;
    p.hp -= dmg;
    if (p.hp <= 0) {
      const idx = this.pylons.indexOf(p);
      if (idx >= 0) {
        this.pylons.splice(idx, 1);
        this.score += 60;
        this.gold += 15;
        this.ringBurst(p.x, p.y, '#38f8d4', 80);
        this.addText(p.x, p.y - 14, '塔柱摧毁 +15G', '#38f8d4', 16);
        sfx.boom(false, 0.7);
      }
    }
  }

  private updateInput() {
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    if (x || y) {
      const d = Math.hypot(x, y);
      x /= d; y /= d;
    } else if (this.touchMove.x || this.touchMove.y) {
      x = this.touchMove.x;
      y = this.touchMove.y;
    }
    this.moveVec = { x, y };
  }

  private updatePlayer(dt: number) {
    const s = this.stats;
    this.iframe = Math.max(0, this.iframe - dt);
    const maxCharges = this.relics.includes('ghost_boots') ? 2 : 1;
    if (this.dashCharges < maxCharges) {
      this.dashCd -= dt;
      if (this.dashCd <= 0) {
        this.dashCharges++;
        if (this.dashCharges < maxCharges) {
          this.dashCd = s.dashCdMax;
        }
      }
    } else {
      this.dashCd = 0;
    }
    this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    this.muzzle = Math.max(0, this.muzzle - dt * 5);
    this.recoil *= Math.pow(0.002, dt);
    this.perfectWindow = Math.max(0, this.perfectWindow - dt);
    this.overActive = Math.max(0, this.overActive - dt);
    this.swingProgress = Math.max(0, this.swingProgress - dt * (5.5 + s.fireRate * 0.5));
    this.overloadTime = Math.max(0, this.overloadTime - dt);
    this.relicBuffs.timeCrystal = Math.max(0, this.relicBuffs.timeCrystal - dt);
    this.relicBuffs.bloodRune = Math.max(0, this.relicBuffs.bloodRune - dt);
    if (this.meleeResetTimer > 0) {
      this.meleeResetTimer -= dt;
      if (this.meleeResetTimer <= 0) this.meleeStep = 0;
    }
    if (this.dashChainTimer > 0) {
      this.dashChainTimer -= dt;
      if (this.dashChainTimer <= 0) this.dashChainCount = 0;
    }
    // Nanite Shield relic upkeep
    if (this.relics.includes('nanite_shield') && !this.shieldLayer) {
      this.shieldTimer += dt;
      if (this.shieldTimer >= 12) {
        this.shieldLayer = true;
        this.shieldTimer = 0;
        this.addText(this.px, this.py - 32, '折光护盾就绪!', '#38f8d4', 18);
        sfx.perfect();
      }
    }
    if (this.cheat) this.overdrive = 1;
    // slow passive overdrive charge so it's always eventually available
    else this.overdrive = Math.min(1, this.overdrive + dt * 0.018 * (1 + s.overcharge * 0.3) * this.chargeMul());
    // hazard pulsing & damage
    if (this.hazard) {
      this.hazard.active += dt * 2.4;
      this.hazardTick -= dt;
      const d = Math.hypot(this.px - this.hazard.x, this.py - this.hazard.y);
      if (d < this.hazard.r + this.pr && this.dashTime <= 0) {
        if (this.hazardTick <= 0) {
          this.hazardTick = 0.24;
          this.hurtPlayer(7, (this.px - this.hazard.x)/ (d||1), (this.py - this.hazard.y)/(d||1), '危险区');
          if (this.state !== 'playing') return;
          if (this.hapticsEnabled) { try { navigator.vibrate(20); } catch {} }
          sfx.hazard();
        }
        // visual: push outward
        const push = 90 * dt;
        this.px += ((this.px - this.hazard.x)/(d||1)) * push;
        this.py += ((this.py - this.hazard.y)/(d||1)) * push;
      }
    }

    if (this.overRequested) {
      this.overRequested = false;
      this.fireOverdrive();
    }

    if (this.dashRequested) {
      this.dashRequested = false;
      this.dashBuffer = 0.16;
    }
    if (this.dashBuffer > 0 && this.dashCharges > 0) {
        this.dashBuffer = 0;
        this.dashCharges--;
        if (this.dashCd <= 0) this.dashCd = s.dashCdMax;
        if (this.cheat) this.dashCharges = maxCharges;
        const mv = this.moveVec;
        const dir = mv.x || mv.y ? mv : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
        const d = Math.hypot(dir.x, dir.y) || 1;
        this.dashDir = { x: dir.x / d, y: dir.y / d };
        this.dashTime = clamp(this.weapon.dashDist / MOVE.dashSpeed, 0.11, 0.22)
          * (this.relics.includes('dark_engine') ? 1.4 : 1);
        this.dashHits.clear();
        this.iframe = Math.max(this.iframe, 0.28);
        this.perfectWindow = 0.20 + s.perfect * 0.06 + (this.cheat ? 0.08 : 0);
        this.applyFeel(FEEL.dash);
        sfx.dash();
        if (this.hapticsEnabled) { try { navigator.vibrate(18); } catch {} }
        for (let i = 0; i < 12; i++) {
          this.addParticle(this.px, this.py, rand(-160, 160) - this.dashDir.x * 200, rand(-160, 160) - this.dashDir.y * 200, 0.35, rand(2, 4), '#7ef9e0', 'spark');
        }
        // 起步瞬间沿反方向甩一束方向性碎片，把"弹开"的推力画出来
        this.impactBurst(this.px, this.py, Math.atan2(-this.dashDir.y, -this.dashDir.x), 6, '#7ef9e0', 0.4);
    }

    // Sustained aggression has a small mechanical payoff, not only a score bonus.
    const comboFury = 1 + Math.min(this.combo, 25) * 0.012;
    // Laser trades mobility for sustained damage — this penalty IS the weapon's identity.
    const laserDrag = this.weapon.kind === 'laser'
      ? this.laserPhase === 'fire' ? (s.laserMoveRelief ? 0.68 : 0.45)
      : this.laserPhase === 'charge' ? 0.72
      : this.laserPhase === 'recover' ? 0.85
      : 1
      : 1;
    // Decay storm enchant speed buff
    this.stormSpeedBuff = Math.max(0, this.stormSpeedBuff - dt * 0.3);
    const stormMul = 1 + this.stormSpeedBuff;
    const crystalMul = this.relicBuffs.timeCrystal > 0 ? 1.4 : 1;
    let speed = s.speed * comboFury * this.coreSpeedMul() * laserDrag * stormMul * crystalMul;
    const wasDashing = this.dashTime > 0;
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      speed = MOVE.dashSpeed;
      this.pvx = this.dashDir.x * speed;
      this.pvy = this.dashDir.y * speed;
      // 残影略提亮，冲刺途中再补少量拖尾，让位移轨迹更"拉丝"
      this.afterimages.push({ x: this.px, y: this.py, life: 0.32, a: 0.68 });
      if (!this.reduceMotion && Math.random() < dt * 40) {
        this.addParticle(
          this.px, this.py,
          -this.dashDir.x * rand(60, 180) + rand(-40, 40),
          -this.dashDir.y * rand(60, 180) + rand(-40, 40),
          0.22, rand(1.5, 3), '#7ef9e0', 'impact',
        );
      }
      if ((this.levels.dash_deepen1 ?? 0) > 0 && Math.random() < dt * 18) {
        this.zones.push({
          x: this.px, y: this.py, r: 28, life: 0.8, maxLife: 0.8,
          dps: s.damage * 1.25, color: '#5eead4', slow: 0,
        });
      }
    } else {
      const target = { x: this.moveVec.x * speed, y: this.moveVec.y * speed };
      const accel = this.moveVec.x || this.moveVec.y ? MOVE.accelRate : MOVE.decelRate;
      this.pvx += (target.x - this.pvx) * Math.min(1, dt * accel);
      this.pvy += (target.y - this.pvy) * Math.min(1, dt * accel);
    }
    this.px += this.pvx * dt;
    this.py += this.pvy * dt;
    const pad = this.pr + 8;
    if (this.px < pad) { this.px = pad; this.pvx = 0; }
    if (this.px > this.W - pad) { this.px = this.W - pad; this.pvx = 0; }
    if (this.py < pad) { this.py = pad; this.pvy = 0; }
    if (this.py > this.H - pad) { this.py = this.H - pad; this.pvy = 0; }
    if (wasDashing && this.dashTime <= 0 && this.relics.includes('void_anchor') && this.zones.length < 36) {
      this.zones.push({
        x: this.px, y: this.py, r: 112, life: 1, maxLife: 1,
        dps: 0, color: '#6366f1', slow: 0, slowMul: 0.5,
      });
      this.ringBurst(this.px, this.py, '#6366f1', 112);
    }

    // Dash damage belongs to melee by default. Dark Engine adds its slow to every weapon.
    const canDashDamage = this.weapon.nativeDashDmg || s.dashstrike > 0;
    const darkDash = this.relics.includes('dark_engine');
    if (this.dashTime > 0 && (canDashDamage || darkDash)) {
      const dashDmg = (22 + s.damage * 0.9 + s.dashstrike * 18) * (this.cheat ? 3 : 1);
      const en = this.enemies.length;
      for (let i = 0; i < en; i++) {
        const e = this.enemies[i];
        if (e.dead || e.spawnDelay > 0 || this.dashHits.has(e.id)) continue;
        if (Math.hypot(e.x - this.px, e.y - this.py) < e.r + this.pr + 12) {
          this.dashHits.add(e.id);
          if (canDashDamage) this.damageEnemy(e, dashDmg, e.x, e.y, true, 0.7, false);
          if (darkDash) this.relicEnemyEffect(e).slow = Math.max(this.relicEnemyEffect(e).slow, 1);
          this.ringBurst(e.x, e.y, darkDash ? '#7c3aed' : '#7ef9e0', e.r * 1.4);
          this.shake = Math.max(this.shake, 8);
          if (canDashDamage && (this.levels.dash_deepen2 ?? 0) > 0 && this.dashChainCount < 3) {
            this.dashChainCount++;
            this.dashChainTimer = 1.4;
            this.dashCd = 0;
            this.addText(this.px, this.py - 28, `连环冲刺 ${this.dashChainCount}/3`, '#5eead4', 13);
          }
        }
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) this.afterimages.splice(i, 1);
    }

    // shooting (auto-aim)
    this.fireTimer -= dt;
    const attackRange = this.weapon.kind === 'melee'
      ? 112 * s.meleeReach
      : this.weapon.kind === 'shotgun'
        ? 440
        : 760;
    const target = this.nearestEnemy(this.px, this.py, attackRange);
    this.lockOnTargetId = target ? target.id : -1;
    if (target) {
      const ang = Math.atan2(target.y - this.py, target.x - this.px);
      let diff = ang - this.facing;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      // 偏差越大转得越快：远距离切目标不再"慢慢摇"，近距离微调仍然稳
      const snap = 16 + Math.abs(diff) * 5;
      this.facing += diff * Math.min(1, dt * snap);
    } else if (this.moveVec.x || this.moveVec.y) {
      this.facing = Math.atan2(this.moveVec.y, this.moveVec.x);
    }
    // Laser runs its own charge/fire/recover cycle, so it skips the generic shoot path.
    if (this.weapon.kind !== 'laser' && this.fireTimer <= 0) {
      // ══════════ 近战：只要扇形内有"任何可交互目标"就挥砍 ══════════
      // 敌人 / 敌弹 / 爆炸桶 / 敌方塔柱 都算，外加手动攻击键兜底。
      // 这样才能主动格挡狙击弹、主动引爆机关，而不是被动等敌人靠近。
      let shouldSwing = !!target;
      if (this.weapon.kind === 'melee' && !shouldSwing) {
        const reach = (82 + s.bulletR * 2.8) * s.meleeReach + 24;
        shouldSwing =
          this.manualAttack ||
          this.ebullets.some((b) => Math.hypot(b.x - this.px, b.y - this.py) < reach) ||
          this.barrels.some((b) => Math.hypot(b.x - this.px, b.y - this.py) < reach + b.r) ||
          this.pylons.some((p) => !p.friendly && Math.hypot(p.x - this.px, p.y - this.py) < reach + p.r);
      }
      if (shouldSwing) {
        this.fireTimer = 1 / (s.fireRate * comboFury * this.coreFireMul() * (this.cheat ? 3 : 1));
        this.shoot();
      }
    }
    this.manualAttack = false;

    // orbitals
    if (s.orbit > 0) {
      this.orbitAngle += dt * 2.6;
      const radius = 62;
      for (let i = 0; i < s.orbit; i++) {
        const a = this.orbitAngle + (i * TAU) / s.orbit;
        const ox = this.px + Math.cos(a) * radius;
        const oy = this.py + Math.sin(a) * radius;
        const en = this.enemies.length;
        for (let k = 0; k < en; k++) {
          const e = this.enemies[k];
          if (e.dead || e.spawnDelay > 0) continue;
          if (Math.hypot(e.x - ox, e.y - oy) < e.r + 9) {
            if (this.relics.includes('quantum_link')) {
              const effect = this.relicEnemyEffect(e);
              if (effect.orbitCd <= 0) {
                effect.orbitCd = 0.25;
                if (!effect.marked && Math.random() < 0.2) {
                  effect.marked = true;
                  this.addText(e.x, e.y - e.r - 10, '量子标记!', '#06b6d4', 14);
                  this.ringBurst(e.x, e.y, '#06b6d4', e.r * 1.8);
                }
              }
            }
            this.damageEnemy(e, s.damage * 0.55 * dt * 8, ox, oy, false, 0.2, false);
          }
        }
        if (Math.random() < dt * 12) {
          this.addParticle(ox, oy, rand(-20, 20), rand(-20, 20), 0.3, rand(1.5, 3), '#a3e635', 'spark');
        }
      }
    }

    // aura
    if (s.aura > 0) {
      this.auraTick -= dt;
      const radius = 78 + s.aura * 14;
      if (this.auraTick <= 0) {
        this.auraTick = 0.25;
        const near = this.grid.queryCircle(this.px, this.py, radius);
        const nn = near.length;
        for (let k = 0; k < nn; k++) {
          const e = near[k];
          if (e.dead || e.spawnDelay > 0) continue;
          if (Math.hypot(e.x - this.px, e.y - this.py) < radius + e.r) {
            this.damageEnemy(e, 3 + s.aura * 3.5, e.x, e.y, false, 0, false);
          }
        }
      }
    }

    if (this.hp <= 0) this.gameOver();
  }

  private shoot() {
    const s = this.stats;
    this.recordRelicAttack();
    const storming = this.stormTime > 0;
    const dmgMul = (this.cheat ? 2.2 : 1) * this.coreDamageMul();
    const w = this.weapon;

    if (w.kind === 'melee') {
      // ----------------------------------------
      // MELEE 3-STAGE BLADE COMBO
      // ----------------------------------------
      const step = this.meleeStep;
      this.meleeStep = (this.meleeStep + 1) % 3;
      this.meleeResetTimer = 1.3;
      this.swingProgress = 1.0;
      this.swingSide = step === 0 ? -1 : step === 1 ? 1 : 0; // 0 for full spin!
      this.swingStep = step;
      this.swingAngleOffset = 0;
      this.recoil = step === 2 ? 7 : 4;

      // Multi-strike: queue follow-up swings that land shortly after the main one.
      if (s.meleeExtraSwings > 0) {
        for (let k = 1; k <= s.meleeExtraSwings; k++) {
          const offsetAngle = s.meleeSpread ? (k * TAU) / (s.meleeExtraSwings + 1) : rand(-0.28, 0.28);
          this.pendingSwings.push({
            delay: k * 0.09,
            dmgMul: s.meleeExtraDmg,
            angleOffset: offsetAngle,
          });
        }
      }

      const isHeavy = step === 2;
      const slashRadius = (82 + s.bulletR * 2.8) * s.meleeReach * (isHeavy ? 1.35 : 1.0);
      const guardExtra = s.meleeGuard > 0 ? 2.4 * 0.6 + Math.max(0, s.meleeGuard - 1) * 0.45 : 0;
      const arcWidth = isHeavy ? TAU : 2.4 + guardExtra; // 360° on heavy step!

      if (isHeavy) {
        this.shake = Math.max(this.shake, 8);
        this.ringBurst(this.px, this.py, '#34d399', slashRadius);
        sfx.heavySlash();
        if (this.hapticsEnabled) { try { navigator.vibrate([10, 20]); } catch {} }
        if (s.meleeSpinWave) {
          this.explosionFriendly(this.px, this.py, slashRadius * 1.15, s.damage * 1.1 * dmgMul);
          this.ringBurst(this.px, this.py, '#86efac', slashRadius * 1.15);
        }
      } else {
        this.shake = Math.max(this.shake, 2.5);
        sfx.slash(step + 1);
      }

      // Hit enemies
      const en = this.enemies.length;
      for (let k = 0; k < en; k++) {
        const e = this.enemies[k];
        if (e.dead || e.spawnDelay > 0) continue;
        const dx = e.x - this.px;
        const dy = e.y - this.py;
        const d = Math.hypot(dx, dy);
        if (d < slashRadius + e.r) {
          let inArc = isHeavy;
          if (!inArc) {
            const enemyAng = Math.atan2(dy, dx);
            let diff = enemyAng - this.facing;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            if (Math.abs(diff) < arcWidth / 2) inArc = true;
          }
          if (inArc) {
            const crit = this.cheat || isHeavy || Math.random() < s.crit;
            let pathMul = 1;
            if ((this.levels.path_tempo ?? 0) > 0 && isHeavy) pathMul *= 1.4;
            if ((this.levels.tempo_deepen1 ?? 0) > 0 && this.combo >= 15) pathMul *= 1.5;
            if ((this.levels.vampire_deepen1 ?? 0) > 0 && this.hp / this.maxHp < 0.5) pathMul *= 1.4;
            const dmg = s.damage * (isHeavy ? 2.1 : 1.0) * pathMul * (crit ? 2.4 : 1) * dmgMul;
            // Sword swing defuses any bomber that hasn't blown yet — pushes them out & cancels fuse.
            if (e.kind === 'bomber' && e.fuse >= 0) {
              e.fuse = -1;
              const pa = Math.atan2(dy, dx) || 0;
              e.vx += Math.cos(pa) * 520;
              e.vy += Math.sin(pa) * 520;
              this.addText(e.x, e.y - 12, '拆弹!', '#38f8d4', 14);
            }
            this.damageEnemy(e, dmg, e.x, e.y, crit, isHeavy ? 2.5 : 1.5);
          }
        }
      }

      // Also hit Props (barrels / pylons)
      const bn = this.barrels.length;
      for (let k = 0; k < bn; k++) {
        const b = this.barrels[k];
        if (Math.hypot(b.x - this.px, b.y - this.py) < slashRadius + b.r) {
          this.damageBarrel(b, s.damage * 1.5);
        }
      }
      // 倒序：damagePylon 摧毁时会 splice 自身
      for (let k = this.pylons.length - 1; k >= 0; k--) {
        const pylon = this.pylons[k];
        if (!pylon.friendly && Math.hypot(pylon.x - this.px, pylon.y - this.py) < slashRadius + pylon.r) {
          this.damagePylon(pylon, s.damage * 1.35);
        }
      }

      // Deflect enemy bullets
      for (let i = this.ebullets.length - 1; i >= 0; i--) {
        const eb = this.ebullets[i];
        const dx = eb.x - this.px;
        const dy = eb.y - this.py;
        const d = Math.hypot(dx, dy);
        if (d < slashRadius + 18) {
          let inArc = isHeavy;
          if (!inArc) {
            const bAng = Math.atan2(dy, dx);
            let diff = bAng - this.facing;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            if (Math.abs(diff) < arcWidth / 2) inArc = true;
          }
          if (inArc) {
            const target = this.nearestEnemy(eb.x, eb.y, 600);
            const refAngle = target ? Math.atan2(target.y - eb.y, target.x - eb.x) : this.facing + rand(-0.2, 0.2);
            const split = (this.levels.guard_deepen2 ?? 0) > 0 ? 3 : 1;
            for (let r = 0; r < split; r++) {
              const a = refAngle + (r - (split - 1) / 2) * 0.18;
              this.spawnBullet(
                eb.x,
                eb.y,
                Math.cos(a) * s.bulletSpeed * 1.15,
                Math.sin(a) * s.bulletSpeed * 1.15,
                eb.r * 1.4,
                s.damage * 1.6 * (s.meleeGuard ? 1.8 : 1) * dmgMul,
                1,
                true,
                1.2,
                0,
              );
            }
            if ((this.levels.guard_deepen1 ?? 0) > 0) {
              this.timeScale = 0.72;
              this.timeScaleRecovery = 14;
              this.applyFeel({ hitStop: 0.02 });
            }
            this.addText(eb.x, eb.y - 12, '反弹!', '#a78bfa', 14);
            sfx.parry();
            this.removeEnemyBullet(i);
          }
        }
      }

      this.lastShotSnd = this.ambientT;
      // swing particles
      for (let i = 0; i < 5; i++) {
        const offsetAng = this.facing + (i / 4 - 0.5) * arcWidth;
        const px = this.px + Math.cos(offsetAng) * (slashRadius * 0.72);
        const py = this.py + Math.sin(offsetAng) * (slashRadius * 0.72);
        this.addParticle(px, py, Math.cos(offsetAng) * rand(40, 160), Math.sin(offsetAng) * rand(40, 160), 0.22, rand(1.5, 3.2), '#34d399', 'spark');
      }
      // Reload heal: heal after each swing
      if (this.stats.reloadHeal > 0) {
        this.hp = Math.min(this.maxHp, this.hp + this.stats.reloadHeal);
      }

    } else if (w.kind === 'shotgun') {
      // ----------------------------------------
      // KINETIC SHOTGUN BARRAGE
      // ----------------------------------------
      const n = s.shotgunPellets + (this.cheat ? 2 : 0) + (storming ? 4 : 0);
      const spread = s.shotgunSpread; // modifiable by choke
      for (let i = 0; i < n; i++) {
        const off = (i / (n - 1) - 0.5) * spread;
        const a = this.facing + off + rand(-0.035, 0.035);
        const crit = this.cheat || Math.random() < s.crit;
        this.spawnBullet(
          this.px + Math.cos(a) * 18,
          this.py + Math.sin(a) * 18,
          Math.cos(a) * s.bulletSpeed * 0.85, // slower but heavier pellets
          Math.sin(a) * s.bulletSpeed * 0.85,
          s.bulletR * (crit ? 1.45 : 1.15),
          s.damage * (crit ? 2.4 : 1) * dmgMul,
          s.pierce + (this.cheat ? 3 : 0) + (storming ? 99 : 0),
          crit,
          0.8, // shorter ranged pellets
          s.ricochet + (storming && this.tier >= 2 ? 1 : 0),
          0,
          i >= n - this.ench('barrage') * 3 ? '#ff2f8e' : undefined,
        );
      }
      if (s.shotgunSlug) {
        // One deliberate central projectile, distinct from pellet spread.
        this.spawnBullet(
          this.px + Math.cos(this.facing) * 20, this.py + Math.sin(this.facing) * 20,
          Math.cos(this.facing) * s.bulletSpeed * 1.25, Math.sin(this.facing) * s.bulletSpeed * 1.25,
          s.bulletR * 1.9, s.damage * 3.2 * s.shotgunSlugDmg * dmgMul,
          s.shotgunSlugPierce, true, 1.35, 0,
        );
      }
      // Double-barrel: a second, weaker volley fires a beat later.
      if (s.shotgunVolley) {
        for (let v = 0; v < n; v++) {
          const off = (v / Math.max(1, n - 1) - 0.5) * spread * 1.15;
          const a = this.facing + off + rand(-0.05, 0.05);
          this.spawnBullet(
            this.px + Math.cos(a) * 16, this.py + Math.sin(a) * 16,
            Math.cos(a) * s.bulletSpeed * 0.78, Math.sin(a) * s.bulletSpeed * 0.78,
            s.bulletR * 1.05, s.damage * 0.7 * dmgMul,
            s.pierce, false, 0.72, s.ricochet,
          );
        }
      }
      this.muzzle = 1;
      this.recoil = 8;
      // Reload heal: heal after each shot
      if (this.stats.reloadHeal > 0) {
        this.hp = Math.min(this.maxHp, this.hp + this.stats.reloadHeal);
      }
      // heavy kickback
      this.pvx -= Math.cos(this.facing) * 110;
      this.pvy -= Math.sin(this.facing) * 110;
      this.shake = Math.max(this.shake, 4.5);
      if (this.ambientT - this.lastShotSnd > 0.05) {
        sfx.shoot();
        this.lastShotSnd = this.ambientT;
      }
      for (let i = 0; i < 6; i++) {
        const a = this.facing + rand(-0.7, 0.7);
        this.addParticle(this.px + Math.cos(this.facing) * 20, this.py + Math.sin(this.facing) * 20, Math.cos(a) * rand(120, 320), Math.sin(a) * rand(120, 320), 0.22, rand(1.6, 3.6), '#fb923c', 'spark');
      }

    } else {
      // ----------------------------------------
      // NEON RIFLE REPEATER (STANDARD)
      // ----------------------------------------
      const n = s.multishot + (this.cheat ? 2 : 0) + (storming ? 3 : 0);
      const spread = n === 1 ? 0 : Math.min(0.1 + n * 0.055, 0.5);
      this.rifleShotCounter++;
      const cadenceCrit = (this.levels.rate_deepen2 ?? 0) > 0 && this.rifleShotCounter % 3 === 0;
      for (let i = 0; i < n; i++) {
        const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread * 2;
        const a = this.facing + off + rand(-0.022, 0.022);
        const crit = this.cheat || cadenceCrit || Math.random() < s.crit;
        this.spawnBullet(
          this.px + Math.cos(a) * 18,
          this.py + Math.sin(a) * 18,
          Math.cos(a) * s.bulletSpeed,
          Math.sin(a) * s.bulletSpeed,
          s.bulletR * (crit ? 1.35 : 1),
          s.damage * (crit ? 2.4 : 1) * dmgMul,
          s.pierce + (this.cheat ? 3 : 0) + (storming ? 99 : 0),
          crit,
          1.5,
          s.ricochet + (storming && this.tier >= 2 ? 1 : 0),
          s.homing > 0 ? s.homingFuel : 0,
          i >= n - this.ench('barrage') ? '#ff2f8e' : undefined,
        );
      }
      this.muzzle = 1;
      this.recoil = 3.5;
      // Reload heal: heal after each shot
      if (this.stats.reloadHeal > 0) {
        this.hp = Math.min(this.maxHp, this.hp + this.stats.reloadHeal);
      }
      this.px -= Math.cos(this.facing) * 1.2;
      this.py -= Math.sin(this.facing) * 1.2;
      this.shake = Math.max(this.shake, 1.4);
      if (this.ambientT - this.lastShotSnd > 0.05) {
        sfx.shoot();
        this.lastShotSnd = this.ambientT;
      }
      for (let i = 0; i < 3; i++) {
        const a = this.facing + rand(-0.5, 0.5);
        this.addParticle(this.px + Math.cos(this.facing) * 20, this.py + Math.sin(this.facing) * 20, Math.cos(a) * rand(60, 200), Math.sin(a) * rand(60, 200), 0.18, rand(1.5, 3.4), '#c9fff4', 'spark');
      }
    }
  }

  private fireOverdrive() {
    if (this.state !== 'playing') return;
    if (this.overdrive < 1 && !this.cheat) return;
    if (!this.cheat) this.overdrive = 0;
    const c = this.core;
    this.overActive = 0.6;
    // Short punchy freeze — no long slow-mo drag.
    this.iframe = Math.max(this.iframe, 0.7);
    this.applyFeel(FEEL.overdrive);
    sfx.boom(true);
    sfx.upgrade();
    this.addText(this.px, this.py - 44, `${c.name}${this.tier > 1 ? ` T${this.tier}` : ''}!`, c.color, 34);
    if (this.hapticsEnabled) { try { navigator.vibrate([15, 25, 35]); } catch {} }
    // Overload Core relic: instantly refresh dash and gain 4s overload buff
    if (this.relics.includes('overload_core')) {
      this.dashCd = 0;
      this.overloadTime = 4.0;
      this.addText(this.px, this.py - 64, '超载谐振! 伤害+50%', '#c084fc', 22);
    }

    switch (c.id) {
      case 'singularity': this.castSingularity(); break;
      case 'phaseblade': this.castPhaseBlade(); break;
      case 'bulletstorm': this.castBulletStorm(); break;
      case 'bloodpact': this.castBloodPact(); break;
      case 'chronofield': this.castChronoField(); break;
    }
  }

  /* ---------- CORE: 奇点湮灭 ---------- */
  private castSingularity() {
    const count = this.tier >= 3 ? 2 : 1;
    const r = (150 + this.tier * 30) * (this.tier >= 3 ? 1.6 : 1);
    const spots: Vec[] = [];
    // find densest enemy clusters, fall back to player front
    const live = this.enemies.filter((e) => !e.dead && e.spawnDelay <= 0);
    for (let n = 0; n < count; n++) {
      let best: Vec | null = null;
      let bestScore = -1;
      for (const e of live) {
        if (spots.some((s) => Math.hypot(s.x - e.x, s.y - e.y) < r)) continue;
        let sc = 0;
        for (const o of live) if (Math.hypot(o.x - e.x, o.y - e.y) < r) sc++;
        if (sc > bestScore) { bestScore = sc; best = { x: e.x, y: e.y }; }
      }
      spots.push(best ?? { x: this.px + Math.cos(this.facing) * 170, y: this.py + Math.sin(this.facing) * 170 });
    }
    for (const s of spots) {
      this.singularities.push({ x: clamp(s.x, 60, this.W - 60), y: clamp(s.y, 60, this.H - 60), t: 0, life: 1.2, r });
      this.ringBurst(s.x, s.y, '#c084fc', r);
    }
  }

  /* ---------- CORE: 相位裂斩 ---------- */
  private castPhaseBlade() {
    const targets = (this.tier >= 2 ? 8 : 5) + Math.floor(this.stats.dashstrike * 0.5);
    const dmg = this.stats.damage * (3.2 + this.tier * 1.1) + 40;
    const live = this.enemies.filter((e) => !e.dead && e.spawnDelay <= 0);
    live.sort((a, b) => Math.hypot(a.x - this.px, a.y - this.py) - Math.hypot(b.x - this.px, b.y - this.py));
    const hitList = live.slice(0, targets);
    let cx = this.px;
    let cy = this.py;
    for (const e of hitList) {
      // trail between blink points
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        this.addParticle(cx + (e.x - cx) * t, cy + (e.y - cy) * t, rand(-40, 40), rand(-40, 40), 0.28, rand(2, 4), '#5eead4', 'spark');
      }
      cx = e.x; cy = e.y;
      const execute = this.tier >= 3 && e.hp / e.maxHp < 0.35;
      this.damageEnemy(e, execute ? e.hp + 999 : dmg, e.x, e.y, true, 0.3, false);
      this.ringBurst(e.x, e.y, '#5eead4', e.r * 2);
      if (this.tier >= 2) {
        this.zones.push({ x: e.x, y: e.y, r: 52, life: 3, maxLife: 3, dps: this.stats.damage * 1.6, color: '#5eead4', slow: 0 });
      }
    }
    if (hitList.length) {
      this.px = clamp(cx, 30, this.W - 30);
      this.py = clamp(cy, 30, this.H - 30);
      this.dashCd = 0;
    }
    this.iframe = Math.max(this.iframe, 0.85);
  }

  /* ---------- CORE: 弹幕风暴 ---------- */
  private castBulletStorm() {
    this.stormTime = this.tier >= 2 ? 8 : 5;
    this.addText(this.W / 2, this.H * 0.3, '弹幕风暴!', '#38f8d4', 24);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(120, 380), Math.sin(a) * rand(120, 380), 0.5, rand(2, 5), '#38f8d4', 'spark');
    }
  }

  /* ---------- CORE: 血契领域 ---------- */
  private castBloodPact() {
    const cost = Math.floor(this.hp * 0.15);
    if (!this.cheat) this.hp = Math.max(1, this.hp - cost);
    this.bloodTime = 6;
    this.addText(this.W / 2, this.H * 0.3, `献祭 ${cost}`, '#e11d48', 22);
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(80, 300), Math.sin(a) * rand(80, 300), 0.6, rand(2, 6), '#e11d48', 'spark');
    }
  }

  /* ---------- CORE: 超频时域 ---------- */
  private castChronoField() {
    this.chronoTime = this.tier >= 2 ? 6 : 4;
    this.chronoDamageTaken = 0;
    for (const e of this.enemies) e.slow = Math.max(e.slow, this.chronoTime);
    for (let r = 0; r < 3; r++) this.ringBurst(this.px, this.py, '#8b5cf6', 160 + r * 120);
    this.addText(this.W / 2, this.H * 0.3, '时域展开!', '#8b5cf6', 24);
  }

  /** per-frame core upkeep */
  private updateCore(dt: number) {
    const c = this.core;
    this.spiralAngle += dt * 5;

    // --- singularities ---
    for (let i = this.singularities.length - 1; i >= 0; i--) {
      const s = this.singularities[i];
      s.t += dt;
      const pullR = s.r;
      for (const e of this.enemies) {
        if (e.dead || e.spawnDelay > 0) continue;
        const dx = s.x - e.x;
        const dy = s.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < pullR) {
          const f = (1 - d / pullR) * 1400 * dt;
          e.vx += (dx / d) * f;
          e.vy += (dy / d) * f;
          e.slow = Math.max(e.slow, 0.4);
        }
      }
      if (Math.random() < dt * 40) {
        const a = Math.random() * TAU;
        const rr = pullR * rand(0.5, 1);
        this.addParticle(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr, -Math.cos(a) * 260, -Math.sin(a) * 260, 0.35, rand(1.5, 3.4), '#c084fc', 'spark');
      }
      if (s.t >= s.life) {
        const dmg = this.stats.damage * (5 + this.tier * 2) + 90;
        const blastR = pullR * (this.tier >= 3 ? 1.1 : 0.85);
        this.explosionFriendly(s.x, s.y, blastR, dmg);
        this.ringBurst(s.x, s.y, '#ffffff', blastR);
        this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 20) : this.shake;
        this.applyFeel({ hitStop: 0.05, priority: true });
        sfx.boom(true);
        if (this.tier >= 2) {
          this.zones.push({ x: s.x, y: s.y, r: blastR * 0.7, life: 4, maxLife: 4, dps: this.stats.damage * 2.2, color: '#c084fc', slow: 0.2 });
        }
        this.singularities.splice(i, 1);
      }
    }

    // --- damage zones (rifts / burn / blood) ---
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.life <= 0) { this.zones.splice(i, 1); continue; }
      const zn = this.enemies.length;
      for (let k = 0; k < zn; k++) {
        const e = this.enemies[k];
        if (e.dead || e.spawnDelay > 0) continue;
        if (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) {
          if (z.dps > 0) this.damageEnemy(e, z.dps * dt, e.x, e.y, false, 0, false);
          if (z.slow > 0) e.slow = Math.max(e.slow, z.slow);
          if (z.slowMul !== undefined) {
            this.relicEnemyEffect(e).slow = Math.max(this.relicEnemyEffect(e).slow, dt * 2.5);
          }
        }
      }
      if (Math.random() < dt * 14) {
        const a = Math.random() * TAU;
        this.addParticle(z.x + Math.cos(a) * z.r * rand(0, 1), z.y + Math.sin(a) * z.r * rand(0, 1), rand(-20, 20), rand(-40, -10), 0.5, rand(1.5, 3), z.color, 'smoke');
      }
    }

    // --- bullet storm ---
    if (this.stormTime > 0) {
      this.stormTime -= dt;
      if (this.tier >= 3) {
        // rotating barrage ring
        if (Math.random() < dt * 18) {
          const a = this.spiralAngle;
          this.spawnBullet(
            this.px + Math.cos(a) * 40, this.py + Math.sin(a) * 40,
            Math.cos(a) * this.stats.bulletSpeed * 0.9,
            Math.sin(a) * this.stats.bulletSpeed * 0.9,
            this.stats.bulletR, this.stats.damage * 0.8,
            2, false, 1.1, 1,
          );
        }
      }
      if (Math.random() < dt * 20) {
        const a = Math.random() * TAU;
        this.addParticle(this.px + Math.cos(a) * 30, this.py + Math.sin(a) * 30, Math.cos(a) * 90, Math.sin(a) * 90, 0.3, rand(1.5, 3), '#38f8d4', 'spark');
      }
    }

    // --- blood field ---
    if (this.bloodTime > 0) {
      this.bloodTime -= dt;
      const r = 118 * (this.tier >= 2 ? 1.4 : 1);
      const dps = this.stats.damage * (3.2 + this.tier * 0.9);
      const bn = this.enemies.length;
      for (let k = 0; k < bn; k++) {
        const e = this.enemies[k];
        if (e.dead || e.spawnDelay > 0) continue;
        if (Math.hypot(e.x - this.px, e.y - this.py) < r + e.r) {
          this.damageEnemy(e, dps * dt, e.x, e.y, false, 0, false);
          if (this.tier >= 2) e.slow = Math.max(e.slow, 0.35);
        }
      }
      if (Math.random() < dt * 26) {
        const a = Math.random() * TAU;
        this.addParticle(this.px + Math.cos(a) * r, this.py + Math.sin(a) * r, -Math.cos(a) * 60, -Math.sin(a) * 60, 0.5, rand(2, 4), '#e11d48', 'spark');
      }
    }

    // --- chrono field ---
    if (this.chronoTime > 0) {
      this.chronoTime -= dt;
      for (const e of this.enemies) e.slow = Math.max(e.slow, 0.2);
      if (this.chronoTime <= 0 && this.tier >= 3 && this.chronoDamageTaken > 0) {
        const heal = this.chronoDamageTaken * 0.6;
        this.hp = Math.min(this.maxHp, this.hp + heal);
        this.addText(this.px, this.py - 40, `时空回溯 +${Math.round(heal)}`, '#8b5cf6', 22);
        this.chronoDamageTaken = 0;
        sfx.heart();
      }
      if (Math.random() < dt * 12) {
        this.addParticle(rand(0, this.W), rand(0, this.H), 0, rand(-30, -10), 0.6, rand(1, 2.5), '#8b5cf6', 'smoke');
      }
    }

    // passive: singularity implode chance on kill handled in killEnemy
    void c;
  }

  /** multiplier applied to fire rate from core states */
  private coreFireMul(): number {
    let m = 1;
    if (this.core.id === 'bulletstorm') m *= 1.12;
    if (this.stormTime > 0) m *= 3;
    if (this.chronoTime > 0) m *= 1.5;
    if (this.relics.includes('blood_crystal') && this.hp / this.maxHp < 0.3) m *= 1.6;
    return m;
  }

  private coreSpeedMul(): number {
    let m = 1;
    if (this.core.id === 'chronofield') m *= 1.08;
    if (this.chronoTime > 0) m *= 1.5;
    return m;
  }

  private coreDamageMul(): number {
    let m = 1;
    if (this.core.id === 'bloodpact' && this.hp / this.maxHp < 0.4) m *= 1.2;
    if (this.overloadTime > 0) m *= 1.5;
    return m;
  }

  private nearestEnemy(x: number, y: number, maxD: number): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxD * maxD;
    for (const e of this.enemies) {
      if (e.dead || e.spawnDelay > 0) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  private updateWave(dt: number) {
    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const q = this.spawnQueue[i];
      q.delay -= dt;
      if (q.delay <= 0) {
        this.spawnEnemy(q.kind);
        this.spawnQueue.splice(i, 1);
      }
    }
    if (this.enemies.length === 0 && this.spawnQueue.length === 0) {
      this.waveClearTimer += dt;
      if (this.waveClearTimer > 0.45) {
        this.score += 50 + this.wave * 25;
        this.settleChallenge();
        // ══════════ 15 波通关：打穿深渊之心，一局有始有终 ══════════
        if (this.wave >= FINAL_WAVE && !this.endless && !this.victoryAwarded) {
          this.victoryAwarded = true;
          this.score += 2000;
          this.flash = 0.85;
          this.shake = this.shakeEnabled && !this.reduceMotion ? 20 : 0;
          sfx.upgrade();
          sfx.streak();
          this.setState('victory');
          return;
        }
        this.addText(this.W / 2, this.H * 0.42, '区域清除!', '#7ef9e0', 34);
        sfx.waveComplete();
        // ══════════ 元素附魔：第 2 波起每 3 波触发附魔选择 ══════════
        if (this.wave >= 2 && this.wave % 3 === 2) {
          this.offerEnchant();
        } else {
          this.offerUpgrades();
        }
      }
    }
  }

  private settleChallenge() {
    if (this.challengeSettled) return;
    this.challengeSettled = true;
    const success = this.cheat || (
      this.challenge === 'nohit'
        ? !this.waveHit
        : this.challenge === 'speed'
          ? this.elapsed - this.waveStartTime <= this.challengeTarget
          : this.bestWaveCombo >= this.challengeTarget
    );
    if (!success) {
      this.addText(this.W / 2, this.H * 0.31, '挑战未完成', '#94a3b8', 18);
      return;
    }
    const bonus = 120 + this.wave * 55;
    const goldBonus = 12 + this.wave * 3 + (this.hazard ? 8 : 0);
    this.score += bonus;
    this.gold += goldBonus;
    this.overdrive = Math.min(1, this.overdrive + 0.28);
    this.hp = Math.min(this.maxHp, this.hp + 10);
    this.addText(this.W / 2, this.H * 0.31, `挑战完成 +${bonus} / 金币+${goldBonus}`, '#ffd166', 24);
    sfx.streak();
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(80, 280), Math.sin(a) * rand(80, 280), 0.5, rand(2, 4), '#ffd166', 'spark');
    }
  }

  private offerRelic() {
    const unowned = RELICS.filter((r) => !this.relics.includes(r.id));
    if (unowned.length === 0) {
      this.offerUpgrades();
      return;
    }
    const pool = [...unowned];
    const offers: Relic[] = [];
    while (offers.length < 3 && pool.length) {
      const idx = (Math.random() * pool.length) | 0;
      offers.push(pool[idx]);
      pool.splice(idx, 1);
    }
    this.relicOffers = offers;
    this.cb.onRelicOffers(offers);
    this.setState('relicselect');
    sfx.relic();
  }

  applyRelic(id: string) {
    if (!this.relics.includes(id)) {
      this.relics.push(id);
      this.hudCollectionsDirty = true;
      const r = RELIC_MAP[id];
      if (r) {
        this.addText(this.W / 2, this.H * 0.35, `获得遗物 · ${r.name}`, r.color, 28);
        if (id === 'overload_core') {
          this.stats.overcharge += 2;
        }
      }
    }
    this.relicGrantedWaves.add(this.wave);
    this.offerUpgrades();
  }

  /** A draft must never present a mod that cannot alter the equipped weapon. */
  private isUpgradeLegal(u: Upgrade) {
    // Infinite scaling is a fallback only, never a normal early-game draft item.
    if (u.id === 'veteran') return false;
    if ((this.levels[u.id] ?? 0) >= u.max) return false;
    if (u.weapons && !u.weapons.includes(this.weapon.kind)) return false;
    if (u.requires && !u.requires.every((id) => (this.levels[id] ?? 0) > 0)) return false;
    return canUnlock(u.id, this.unlockedTalents, this.weapon.kind);
  }

  /**
   * 波间奖励入口。遗物波仍走遗物三选一，其余情况一律发天赋点并打开星盘。
   * 星盘界面同时承载黑市商店，所以这里照旧刷新一次商品。
   */
  private offerUpgrades() {
    if (this.wave > 0 && this.wave % 5 === 0 && !this.relicGrantedWaves.has(this.wave)) {
      this.offerRelic();
      return;
    }
    this.relicOffers = [];
    this.draftOffers = [];
    // 首领波多给 1 点，作为硬仗的额外回报
    const gainedTalentPoints = this.waveMode === 'boss' ? 2 : 1;
    this.talentPoints += gainedTalentPoints;
    if (this.relics.includes('resonance_loop')) {
      for (let i = 0; i < gainedTalentPoints; i++) this.strengthenRandomOwnedUpgrade();
    }
    this.hud.talentPoints = this.talentPoints;
    // Sync enchant icons to HUD
    this.hud.enchantIcons = Object.entries(this.enchants)
      .filter(([_, lvl]) => lvl > 0)
      .map(([id]) => ENCHANT_MAP[id]?.icon ?? '?');
    this.shopOffers = this.makeShopOffers();
    // 空升级数组 + 商店数据：UI 只消费商店部分，抽卡面板已被星盘取代
    this.cb.onUpgrades([], this.shopOffers);
    // 打开星盘 = 本波"升级"了：一声上扬音把奖励时刻标出来
    sfx.levelUp();
    this.setState('talent');
    this.cb.onTalent?.();
  }

  /** 重抽只刷新黑市商品，天赋点不受影响 */
  rerollUpgrades() {
    if (this.state !== 'talent') return;
    const cost = this.getRerollCost();
    if (this.gold < cost) {
      this.addText(this.W / 2, this.H * 0.34, '金币不足', '#ff5f7e', 18);
      sfx.hurt();
      return;
    }
    this.gold -= cost;
    // 幸运骰核：免费重抽只在每波第一次生效，消费后置位
    if (cost === 0) this.freeRerollUsed = true;
    if (this.rerolls > 0) this.rerolls--;
    this.rerollCount++;
    sfx.click();
    this.shopOffers = this.makeShopOffers();
    this.cb.onUpgrades([], this.shopOffers);
  }

  private getRerollCost() {
    // 幸运骰核：本波第一次重抽免费
    if (this.relics.includes('lucky_die') && !this.freeRerollUsed) return 0;
    return Math.max(5, Math.round(22 + this.wave * 5 + this.rerollCount * 18 - this.rerolls * 12));
  }

  private makeShopOffers(): ShopOffer[] {
    const offers: ShopOffer[] = [];
    const base = 18 + this.wave * 4;
    const statPool: ShopOffer[] = [
      { id: 'stat:damage', title: '输出校准', desc: '本局伤害 +8%', cost: base + 10, icon: '⚔', color: '#ff8a3d', kind: 'stat', preview: `伤害 ${Math.round(this.stats.damage)} → ${Math.round(this.stats.damage * 1.08)}` },
      { id: 'stat:fire', title: '攻击调校', desc: '攻击频率 +9%', cost: base + 8, icon: '⏩', color: '#38f8d4', kind: 'stat', preview: `射速 ${this.stats.fireRate.toFixed(1)} → ${(this.stats.fireRate * 1.09).toFixed(1)}` },
      { id: 'stat:speed', title: '推进调优', desc: '移动速度 +7%', cost: base + 6, icon: '💨', color: '#facc15', kind: 'stat', preview: `移速 ${Math.round(this.stats.speed)} → ${Math.round(this.stats.speed * 1.07)}` },
      { id: 'stat:maxhp', title: '护甲扩容', desc: '生命上限 +14 并回复', cost: base + 8, icon: '❤', color: '#ff5f7e', kind: 'stat', preview: `生命上限 ${Math.round(this.maxHp)} → ${Math.round(this.maxHp) + 14}` },
    ];
    offers.push(pick(statPool));

    const skillPool = UPGRADES.filter((u) => this.isUpgradeLegal(u) && u.id !== 'veteran');
    if (skillPool.length) {
      const skill = pick(skillPool);
      offers.push({
        id: `skill:${skill.id}`,
        title: skill.name,
        desc: `安装改装：${skill.desc}`,
        cost: Math.round(base + (skill.rarity === 'epic' ? 44 : skill.rarity === 'rare' ? 28 : 18)),
        icon: skill.icon,
        color: skill.color,
        kind: 'skill',
      });
    }

    const statusPool: ShopOffer[] = [
      { id: 'status:heal', title: '急救注射', desc: '立即回复 45 生命', cost: Math.max(12, base - 2), icon: '💊', color: '#4ade80', kind: 'status' },
      { id: 'status:ult', title: '超载电池', desc: '超载充能 +45%', cost: base + 16, icon: '⚡', color: '#7ef9e0', kind: 'status' },
      { id: 'status:reroll', title: '黑市情报', desc: '重抽涨价计数 -2（最低 -2）；单次费用最低 5 金币', cost: base + 4, icon: '📋', color: '#c084fc', kind: 'status' },
    ];
    offers.push(pick(statusPool));

    if (this.wave >= 3) {
      offers.push({
        id: 'risk:blood',
        title: '深渊契约',
        desc: '损失 18 生命（至少保留 1），随机安装有效改装（优先史诗），核心技充能 +30%',
        cost: Math.round(base * 0.55),
        icon: '☠',
        color: '#ff2e63',
        kind: 'risk',
      });
    }
    return offers.slice(0, 4);
  }

  buyShop(id: string) {
    if (this.state !== 'talent') return;
    const offer = this.shopOffers.find((o) => o.id === id);
    if (!offer || offer.sold) return;
    if (offer.id.startsWith('skill:')) {
      const upgrade = UPGRADES.find(u => u.id === offer.id.slice(6));
      if (!upgrade || !this.isUpgradeLegal(upgrade)) return;
    }
    if (this.gold < offer.cost) {
      this.addText(this.W / 2, this.H * 0.34, '金币不足', '#ff5f7e', 18);
      sfx.hurt();
      return;
    }
    this.gold -= offer.cost;
    offer.sold = true;
    if (offer.id === 'stat:damage') this.stats.damage *= 1.08;
    else if (offer.id === 'stat:fire') this.stats.fireRate *= 1.09;
    else if (offer.id === 'stat:speed') this.stats.speed *= 1.07;
    else if (offer.id === 'stat:maxhp') { this.maxHp += 14; this.hp = Math.min(this.maxHp, this.hp + 24); }
    else if (offer.id === 'status:heal') this.hp = Math.min(this.maxHp, this.hp + 45);
    else if (offer.id === 'status:ult') this.overdrive = Math.min(1, this.overdrive + 0.45);
    else if (offer.id === 'status:reroll') this.rerollCount = Math.max(-2, this.rerollCount - 2);
    else if (offer.id.startsWith('skill:')) this.applyUpgradeEffect(offer.id.slice(6));
    else if (offer.id === 'risk:blood') {
      this.hp = Math.max(1, this.hp - 18);
      const epic = UPGRADES.filter((u) => u.rarity === 'epic' && this.isUpgradeLegal(u));
      const anyAvailable = UPGRADES.filter((u) => this.isUpgradeLegal(u));
      const reward = epic.length ? pick(epic) : anyAvailable.length ? pick(anyAvailable) : null;
      if (reward) this.applyUpgradeEffect(reward.id);
      else this.stats.damage *= 1.18;
      this.overdrive = Math.min(1, this.overdrive + 0.3);
    }
    this.flash = Math.max(this.flash, 0.25);
    sfx.upgrade();
    this.cb.onUpgrades([], this.shopOffers);
  }

  applyUpgrade(id: string) {
    if (this.state !== 'upgrade') return;
    if (!this.draftOffers.some((u) => u.id === id)) return;
    this.applyUpgradeEffect(id);
    this.hp = Math.min(this.maxHp, this.hp + 8);
    this.flash = 0.4;
    sfx.upgrade();
    this.checkSynergies();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(60, 320), Math.sin(a) * rand(60, 320), 0.6, rand(2, 5), '#7ef9e0', 'spark');
    }
    this.setState('playing');
    this.nextWave();
  }

  /**
   * 伤害类乘法加成的递减包装：返回打过折的实际乘数并累加层数。
   * 第 n 次拿伤害加成时，超出 1 的部分只剩 0.85^n，堆叠越多边际越薄。
   */
  private dmgBoost(mul: number): number {
    const v = 1 + (mul - 1) * Math.pow(DMG_STACK_DECAY, this.dmgStacks);
    this.dmgStacks++;
    return v;
  }

  /** 攻速类乘法加成的递减包装，同 dmgBoost，衰减系数同为 0.85^n */
  private rateBoost(mul: number): number {
    const v = 1 + (mul - 1) * Math.pow(RATE_STACK_DECAY, this.rateStacks);
    this.rateStacks++;
    return v;
  }

  private applyUpgradeEffect(id: string) {
    const upg = UPGRADES.find((u) => u.id === id);
    // 星盘新增的 t_ 节点不在 UPGRADES 里，只走下面的 switch，不参与抽卡层级/共鸣判定
    if (!upg && !TALENT_MAP[id]) return;
    if (upg && (this.levels[id] ?? 0) >= upg.max) return;
    const s = this.stats;
    const talentNode = TALENT_MAP[id];
    if (talentNode && (this.unlockedTalents.has(id) || !supportsWeapon(talentNode, this.weapon.kind))) return;
    if (upg?.weapons && !upg.weapons.includes(this.weapon.kind)) return;
    this.levels[id] = (this.levels[id] ?? 0) + 1;
    this.hudCollectionsDirty = true;
    // Core resonance is tag-driven. The same core can resonate with a valid
    // melee / shotgun / rifle build without surfacing dead choices.
    if (upg && upg.tags.some((tag) => this.core.effectTypes.includes(tag))) {
      this.resonance++;
      const nt = coreTier(this.resonance);
      if (nt !== this.tier) {
        this.tier = nt;
        this.addText(this.W / 2, this.H * 0.3, `核心进阶 T${nt} · ${this.core.name}`, this.core.color, 30);
        this.flash = Math.max(this.flash, 0.35);
        this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 18) : this.shake;
        sfx.streak();
        for (let i = 0; i < 60; i++) {
          const a = Math.random() * TAU;
          this.addParticle(this.px, this.py, Math.cos(a) * rand(120, 460), Math.sin(a) * rand(120, 460), 0.8, rand(2, 6), i % 3 ? this.core.color : '#ffffff', i % 4 === 0 ? 'shard' : 'spark');
        }
      } else {
        this.addText(this.px, this.py - 50, `共鸣 +1 (${this.resonance})`, this.core.color, 18);
      }
      // Resonant picks always add a small, visible baseline payoff.
      s.damage *= this.dmgBoost(1.05);
    }
    // Synced core×weapon: this weapon's own path mods hit 8% harder.
    if (this.synergy === 'synced' && upg?.weapons?.includes(this.weapon.kind)) {
      s.damage *= this.dmgBoost(1.08);
    }
    switch (id) {
      // ---- 天赋星盘填充节点 ----
      // 小额加成不走 dmgStacks/rateStacks 递减：数值本身很小，且已经用天赋点买过一次单，不再重复收税
      case 't_origin': this.maxHp += 5; this.hp = Math.min(this.maxHp, this.hp + 5); break;
      case 't_hp1': this.maxHp += 8; this.hp = Math.min(this.maxHp, this.hp + 8); break;
      case 't_speed1': s.speed *= 1.03; break;
      case 't_crit1': s.crit += 0.03; break;
      case 't_sustain1': s.lifesteal += 0.02; break;

      // ---- 星盘终节点（keystone）：大额加成照旧走递减 ----
      case 't_key_blade': s.meleeExtraSwings += 1; s.fireRate *= this.rateBoost(1.15); break;
      case 't_key_shot': s.shotgunPellets += 3; s.shotgunSpread *= 0.85; break;
      case 't_key_rifle': s.pierce += 2; s.damage *= this.dmgBoost(1.20); break;
      case 't_key_laser': s.laserBeams += 1; s.laserDuration *= 1.30; break;
      case 't_key_universal':
        s.orbit += 1; s.aura += 1;
        this.maxHp += 20; this.hp = Math.min(this.maxHp, this.hp + 20); break;
      case 't_key_glass':
        s.damage *= this.dmgBoost(1.35);
        this.maxHp = Math.max(30, this.maxHp - 20);
        this.hp = Math.min(this.hp, this.maxHp); break;

      // ---- Universal ----
      case 'hp': this.maxHp += 30; this.hp = Math.min(this.maxHp, this.hp + 30); break;
      case 'speed': {
        // 递减收益：+12% → +10% → +8%...，移速堆满仍有收益但不再线性起飞
        const spLvl = this.levels[id] ?? 1;
        s.speed *= 1 + Math.max(0.05, 0.12 - (spLvl - 1) * 0.02);
        break;
      }
      case 'perfect': s.perfect += 1; break;
      case 'orbit': s.orbit += 1; break;
      case 'overcharge': s.overcharge += 1; break;
      case 'timewarp': s.timewarp = 1; break;
      case 'aura': s.aura += 1; break;

      // ---- Blade root paths (unlock the mechanic + baseline boost) ----
      case 'path_tempo': s.fireRate *= this.rateBoost(1.25); s.meleeSpinWave = 1; break;
      case 'tempo_deepen1': s.fireRate *= this.rateBoost(1.20); s.bladeSustain += 0.02; break;
      case 'tempo_deepen2': s.meleeReach *= 1.35; s.meleeSpinWave = 1; break;

      case 'path_guard': s.meleeGuard = 1; break;
      case 'guard_deepen1': s.meleeGuard = 2; s.perfect += 1; break;
      case 'guard_deepen2': s.meleeGuard = 3; break;

      case 'path_vampire': s.bladeSustain += 0.10; break;
      case 'vampire_deepen1': s.bladeSustain += 0.06; break;
      case 'vampire_deepen2': s.bladeSustain += 0.04; break;

      // ---- Blade multi-strike path ----
      case 'path_multistrike': s.meleeExtraSwings += 1; break;
      case 'strike_deepen1': s.meleeExtraSwings += 1; s.meleeExtraDmg = 0.85; break;
      case 'strike_deepen2': s.meleeExtraSwings += 1; s.meleeSpread = 1; break;

      case 'path_dash': s.dashstrike += 2; s.dashCdMax *= 0.70; break;
      case 'dash_deepen1': s.dashstrike += 1; s.meleeReach *= 1.1; break;
      case 'dash_deepen2': s.dashstrike += 1; s.dashCdMax *= 0.80; break;

      // ---- Shotgun root paths ----
      case 'path_barrage': s.shotgunPellets += 3; s.shotgunSpread *= 0.85; break;
      case 'barrage_deepen1': s.chain = 1; s.chainPower += 0; break;
      case 'barrage_deepen2': s.shotgunBreach = 1; s.damage *= this.dmgBoost(1.10); break;

      case 'path_pointblank': s.shotgunPointBlank = 1; break;
      case 'pointblank_deepen1': s.shotgunBreach = 1; break;
      case 'pointblank_deepen2': s.lifestealBurst += 0.15; break;

      // ---- Shotgun pump path ----
      case 'path_pump': s.fireRate *= this.rateBoost(1.35); break;
      case 'pump_deepen1': s.shotgunVolley = 1; break;
      case 'pump_deepen2': s.fireRate *= this.rateBoost(1.30); s.speed *= 1.15; break;

      // ---- Laser paths ----
      case 'path_prism': s.laserBeams += 1; s.laserBeamDmg *= 0.75; break;
      case 'prism_deepen1': s.laserBeams += 1; break;
      case 'prism_deepen2': s.laserBeams += 2; s.laserBeamDmg = 0.95; break;

      case 'path_sustain': s.laserDuration *= 1.8; break;
      case 'sustain_deepen1': s.laserDuration *= 1.6; s.laserMoveRelief = 1; break;
      case 'sustain_deepen2': s.laserRecycle = 1; break;

      case 'path_focus': s.laserFocus = 1; break;
      case 'focus_deepen1': s.laserFocusCap = 2.2; break;
      case 'focus_deepen2': s.laserDetonate = 1; break;

      case 'path_tick': s.laserTickRate *= 1.7; break;
      case 'tick_deepen1': s.laserTickRate *= 1.5; s.laserTickCrit = 0.12; break;
      case 'tick_deepen2': s.laserPierce = 1; break;

      case 'path_slug': s.shotgunSlug = 1; break;
      case 'slug_deepen1': s.shotgunSlugPierce = 99; s.shotgunSlugDmg *= 1.5; break;
      case 'slug_deepen2': s.shotgunBreach = 1; s.damage *= this.dmgBoost(1.08); break;

      // ---- Rifle root paths ----
      case 'path_guided': s.homing = 1; s.damage *= 0.88; break;
      case 'guided_deepen1': s.rifleSeeker = 1; break;
      case 'guided_deepen2': s.homingFuel = 0.72; s.homingTurn = 1.4; s.damage *= this.dmgBoost(1.14); break;

      case 'path_chain': s.chain = 1; s.chainPower += 1; break;
      case 'chain_deepen1': s.chainPower += 2; break;
      case 'chain_deepen2': s.chainPower += 1; s.frost += 1; break;

      case 'path_ricochet': s.ricochet = 2; s.damage *= this.dmgBoost(1.15); break;
      case 'ricochet_deepen1': s.pierce += 2; break;
      case 'ricochet_deepen2': s.ricochet = 4; s.damage *= this.dmgBoost(1.10); break;

      case 'path_rate': s.fireRate *= this.rateBoost(1.30); s.bulletSpeed *= 1.20; break;
      case 'rate_deepen1': s.fireRate *= this.rateBoost(1.20); break;
      case 'rate_deepen2': s.crit += 0.15; break;

      // ---- Fallback ----
      case 'veteran': {
        // 递减收益：第 1 张 +12% 伤害，之后每张衰减 15%，防止后期无脑堆叠割草
        const vLvl = this.levels[id] ?? 1;
        const f = Math.pow(0.85, vLvl - 1);
        s.damage *= 1 + 0.12 * f;
        s.fireRate *= 1 + 0.06 * f;
        s.speed *= 1 + 0.04 * f;
        // 自带 0.85^n 递减，不再叠加全局递减，但仍占用层数预算
        this.dmgStacks++;
        this.rateStacks++;
        this.maxHp += 8;
        this.hp = Math.min(this.maxHp, this.hp + 16);
        break;
      }
    }
    if (talentNode) {
      this.unlockedTalents.add(id);
      for (const offer of this.shopOffers) if (offer.id === `skill:${id}`) offer.sold = true;
      this.cb.onTalent?.();
      if (this.state === 'talent') this.cb.onUpgrades([], this.shopOffers);
    }
    this.checkSynergies();
  }

  private checkSynergies() {
    const has = (id: string) => (this.levels[id] ?? 0) > 0;
    // Blade × Blade: complete a path
    if (has('path_tempo') && has('tempo_deepen1') && has('tempo_deepen2')) this.activateSynergy('连斩宗师', '#5eead4', () => {
      this.stats.fireRate *= 1.15;
      this.stats.damage *= 1.10;
    });
    if (has('path_vampire') && has('vampire_deepen1') && has('vampire_deepen2')) this.activateSynergy('血月降临', '#e11d48', () => {
      this.stats.bladeSustain += 0.08;
      this.stats.damage *= 1.15;
    });
    // Rifle × Rifle
    if (has('path_guided') && has('path_chain')) this.activateSynergy('雷霆追踪', '#67e8f9', () => {
      this.stats.chainPower += 1;
      this.stats.damage *= 1.10;
    });
    if (has('path_ricochet') && has('path_rate')) this.activateSynergy('风暴弹幕', '#93c5fd', () => {
      this.stats.fireRate *= 1.15;
      this.stats.ricochet = Math.max(this.stats.ricochet, 2);
    });
    // Shotgun × Shotgun
    if (has('path_barrage') && has('path_pointblank')) this.activateSynergy('近距屠戮', '#fb923c', () => {
      this.stats.shotgunPointBlank += 1;
      this.stats.damage *= 1.15;
    });
    // Universal
    if (has('orbit') && has('aura')) this.activateSynergy('棱镜风暴', '#a3e635', () => {
      this.stats.aura += 1;
      this.stats.orbit += 1;
      this.maxHp += 12;
      this.hp = Math.min(this.maxHp, this.hp + 18);
    });
  }

  private activateSynergy(name: string, color: string, apply: () => void) {
    if (this.activeSynergies.has(name)) return;
    this.activeSynergies.add(name);
    this.hudCollectionsDirty = true;
    apply();
    this.addText(this.W / 2, this.H * 0.26, `羁绊激活 · ${name}`, color, 28);
    this.flash = Math.max(this.flash, 0.5);
    this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 15) : this.shake;
    sfx.streak();
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(100, 420), Math.sin(a) * rand(100, 420), rand(0.35, 0.9), rand(2, 5), i % 3 ? color : '#ffffff', i % 5 === 0 ? 'shard' : 'spark');
    }
  }

  /* ------------------------------ enemies ------------------------------ */

  private updateEnemies(dt: number) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) continue;
      const relicEffect = this.relicEnemyEffects.get(e.id);
      if (relicEffect) {
        relicEffect.slow = Math.max(0, relicEffect.slow - dt);
        relicEffect.orbitCd = Math.max(0, relicEffect.orbitCd - dt);
        if (!relicEffect.marked && relicEffect.slow <= 0 && relicEffect.orbitCd <= 0) this.relicEnemyEffects.delete(e.id);
      }
      e.slow = Math.max(0, e.slow - dt);
      e.invuln = Math.max(0, e.invuln - dt);
      e.mutTimer -= dt;
      e.enchantCd = Math.max(0, e.enchantCd - dt);

      // Hard CC (freeze / timeStop) completely halts physics & AI logic
      if (e.freeze > 0 || e.timeStop > 0) {
        e.freeze -= dt;
        e.timeStop -= dt;
        // Brake hard to simulate frozen inertia
        e.vx *= Math.pow(0.001, dt);
        e.vy *= Math.pow(0.001, dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.freeze > 0 && Math.random() < dt * 10) {
          this.addParticle(e.x, e.y, 0, rand(-40, -10), 0.3, 1.5, '#7dd3fc', 'spark');
        }
        continue; // Skip AI, wobble, targeting, and shooting!
      }

      e.wobble += dt * 6;

      // Phase mutation: brief invulnerability window on a cycle — must time your hits.
      if (e.mutation.includes('phase') && e.mutTimer <= 0) {
        e.mutTimer = 1.6;
        e.invuln = 0.24;
        this.addParticle(e.x, e.y, rand(-30, 30), rand(-30, 30), 0.25, 2, '#c084fc', 'spark');
      }

      if (e.spawnDelay > 0) {
        e.spawnDelay -= dt;
        continue;
      }

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      let moveDx = dx;
      let moveDy = dy;
      if (e.kind === 'runner' || (e.kind === 'charger' && e.stage === 1)) {
        const playerToEnemy = Math.atan2(e.y - this.py, e.x - this.px);
        const targetAngle = playerToEnemy + e.flankSide * e.flankAngle;
        const targetX = this.px + Math.cos(targetAngle) * e.flankRange;
        const targetY = this.py + Math.sin(targetAngle) * e.flankRange;
        moveDx = targetX - e.x;
        moveDy = targetY - e.y;
      } else if (e.kind === 'sniper' || e.kind === 'bomber') {
        if (dist < 250) e.rangeHold = true;
        else if (dist > 350) e.rangeHold = false;
        if (e.rangeHold) moveDx = moveDy = 0;
      }
      const moveDist = Math.hypot(moveDx, moveDy);
      const moveNx = moveDist > 0.001 ? moveDx / moveDist : 0;
      const moveNy = moveDist > 0.001 ? moveDy / moveDist : 0;
      const slowMul = relicEffect?.slow && relicEffect.slow > 0
        ? 0.5
        : e.slow > 0 ? 1 - 0.25 * this.stats.frost : 1;
      let ax = 0;
      let ay = 0;
      // 冲刺类敌人的速度上限覆盖（0 = 不覆盖，走常规 speed×狂暴 计算）
      let dashCap = 0;

      // Hazard is not only negative: enemies inside are overcharged and slowly break down.
      if (this.hazard && Math.hypot(e.x - this.hazard.x, e.y - this.hazard.y) < this.hazard.r + e.r) {
        e.slow = Math.max(e.slow, 0.3);
        e.hp -= dt * (2.2 + this.wave * 0.35);
        if (Math.random() < dt * 6) this.addParticle(e.x, e.y, rand(-40,40), rand(-40,40), 0.25, rand(1.5,3), '#ffd166', 'spark');
        if (e.hp <= 0 && !e.dead) {
          e.dead = true;
          this.killEnemy(e, true);
          continue;
        }
      }

      switch (e.kind) {
        case 'grunt':
          ax = nx; ay = ny;
          break;
        case 'runner': {
          const perp = Math.sin(e.wobble * 0.9) * 0.25;
          ax = moveNx + -moveNy * perp;
          ay = moveNy + moveNx * perp;
          break;
        }
        case 'shooter': {
          const ideal = 250;
          const push = dist > ideal + 40 ? 1 : dist < ideal - 40 ? -1 : 0;
          ax = nx * push + -ny * 0.4;
          ay = ny * push + nx * 0.4;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist < 520) {
            e.fireTimer = rand(1.5, 2.4);
            this.enemyShot(e, Math.atan2(dy, dx), 240, 8, 6);
          }
          break;
        }
        case 'tank':
          ax = moveNx; ay = moveNy;
          break;
        case 'splitter':
          ax = moveNx + -moveNy * Math.sin(e.wobble * 0.7) * 0.3;
          ay = moveNy + moveNx * Math.sin(e.wobble * 0.7) * 0.3;
          break;
        case 'shielder': {
          // advances slowly, shield always faces the player
          e.angle = Math.atan2(dy, dx);
          ax = nx * 0.85; ay = ny * 0.85;
          break;
        }
        case 'sniper': {
          // keeps distance, charges a telegraphed beam
          ax = moveNx;
          ay = moveNy;
          e.fuse -= dt;
          if (e.fuse > 0 && e.fuse < 0.9) e.phase = Math.atan2(dy, dx); // lock aim late
          if (e.fuse <= 0) {
            e.fuse = rand(2.4, 3.4);
            const a = e.phase;
            this.spawnEnemyBullet(
              e.x + Math.cos(a) * (e.r + 6),
              e.y + Math.sin(a) * (e.r + 6),
              Math.cos(a) * 640, Math.sin(a) * 640,
              6, e.damage, 3, '#f472b6', 'sniper',
            );
            this.shake = this.shakeEnabled && !this.reduceMotion ? Math.max(this.shake, 4) : this.shake;
            sfx.hazard();
          }
          break;
        }
        case 'healer': {
          // hangs back, pulses healing to allies
          const ideal = 260;
          const push = dist > ideal ? 0.7 : -0.9;
          ax = nx * push + -ny * 0.55;
          ay = ny * push + nx * 0.55;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.fireTimer = 1.6;
            const R = 190;
            let healed = 0;
            for (const o of this.enemies) {
              if (o === e || o.dead || o.spawnDelay > 0 || o.hp >= o.maxHp) continue;
              if (Math.hypot(o.x - e.x, o.y - e.y) < R) {
                o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.14);
                healed++;
                const steps = 5;
                for (let k = 0; k <= steps; k++) {
                  const t = k / steps;
                  this.addParticle(e.x + (o.x - e.x) * t, e.y + (o.y - e.y) * t, 0, -30, 0.3, 2, '#34d399', 'spark');
                }
              }
            }
            if (healed) this.ringBurst(e.x, e.y, '#34d399', R * 0.55);
          }
          break;
        }
        case 'charger': {
          // 状态机：1 追踪 → 2 蓄力锁向 → 3 直线冲刺 → 4 硬直 → 冷却回到 1
          if (e.stage === 1) {
            ax = moveNx; ay = moveNy;
            e.fireTimer -= dt;
            if (e.fireTimer <= 0 && dist < 340) {
              e.stage = 2;
              e.fuse = 0.8;
              e.phase = Math.atan2(dy, dx); // 蓄力瞬间锁定朝向
              this.telegraphs.push({
                id: this.propId++, kind: 'line', x: e.x, y: e.y,
                angle: e.phase, length: 420, width: 26, radius: 0,
                life: 0.8, maxLife: 0.8, color: '#fbbf24',
              });
              sfx.hazard();
            }
          } else if (e.stage === 2) {
            // 蓄力：近乎停住，给玩家侧移窗口
            dashCap = e.speed * 0.08;
            e.fuse -= dt;
            if (e.fuse <= 0) { e.stage = 3; e.fuse = 0.55; }
          } else if (e.stage === 3) {
            // 冲刺：固定 430，不吃狂暴/狂怒倍率，保证预警线可信
            dashCap = 430;
            ax = Math.cos(e.phase); ay = Math.sin(e.phase);
            e.fuse -= dt;
            if (e.fuse <= 0) { e.stage = 4; e.fuse = 1; }
          } else {
            // 硬直：惩罚窗口，速度大减
            dashCap = e.speed * 0.25;
            e.fuse -= dt;
            if (e.fuse <= 0) { e.stage = 1; e.fireTimer = 2.5; }
          }
          break;
        }
        case 'nest': {
          // 低速游走远离玩家，周期孵化杂兵
          const drift = Math.sin(e.wobble * 0.5) * 0.4;
          ax = -nx * 0.8 + -ny * drift;
          ay = -ny * 0.8 + nx * drift;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.fireTimer = 3.5;
            // 同屏子体上限 6：孵化时实时统计，避免死亡回调簿记出错
            let brood = 0;
            for (const o of this.enemies) {
              if (!o.dead && o.parentId === e.id) brood++;
            }
            const hatch = Math.min(2, 6 - brood);
            for (let k = 0; k < hatch; k++) {
              const a = Math.random() * TAU;
              const broodHp = e.maxHp * (8 / 55); // ≈ 8 * hpScale，精英巢子体随之增强
              this.enemies.push({
                id: this.enemyId++, kind: 'grunt', parentId: e.id,
                x: e.x + Math.cos(a) * (e.r + 4), y: e.y + Math.sin(a) * (e.r + 4),
                vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
                r: 8, hp: broodHp, maxHp: broodHp,
                speed: 150, damage: 5, score: 4,
                color: '#22d3ee', flash: 0, hitScale: 1, impactAt: -Infinity, slow: 0, spawnDelay: 0.2,
                fireTimer: 2, fuse: -1, wobble: rand(0, TAU), angle: 0, phase: 0, elite: false,
                stage: 1, mutation: [], shieldHp: 0, invuln: 0, mutTimer: 1, enchantCd: 0,
                freeze: 0, timeStop: 0, flankSide: Math.random() < 0.5 ? -1 : 1,
                flankAngle: rand(Math.PI / 3, Math.PI / 2), flankRange: rand(80, 120), rangeHold: false,
              });
            }
            if (hatch > 0) {
              this.ringBurst(e.x, e.y, '#22d3ee', e.r * 1.4);
              this.addText(e.x, e.y - e.r - 8, '孵化!', '#22d3ee', 14);
            }
          }
          break;
        }
        case 'bomber': {
          ax = moveNx * 1.15; ay = moveNy * 1.15;
          // Melee weapons get a longer telegraph window so they can react.
          const meleeArmed = this.weapon.kind === 'melee';
          const armRange = meleeArmed ? 88 : 62;
          const fuseDur = meleeArmed ? 1.2 : 0.75;
          if (e.fuse < 0 && dist < armRange) e.fuse = fuseDur;
          if (e.fuse >= 0) {
            e.fuse -= dt;
            ax *= 0.3; ay *= 0.3;
            if (e.fuse <= 0 && !e.dead) {
              e.dead = true;
              const explDmg = this.weapon.kind === 'melee' ? e.damage * 0.7 : e.damage;
              this.explosion(e.x, e.y, 96, explDmg, '#ff5ea8', 'bomber');
              this.killEnemy(e, false);
              continue;
            }
          }
          break;
        }
        case 'boss': {
          e.phase += dt;
          const hpRatio = e.hp / e.maxHp;
          if (e.stage === 1 && hpRatio <= 0.6) {
            e.stage = 2;
            this.addText(this.W / 2, this.H * 0.28, '首领二阶段 · 增援抵达', '#ff8fa3', 25);
            this.flash = Math.max(this.flash, 0.25);
            sfx.boss();
            for (let a = 0; a < 2; a++) this.spawnEnemy(a ? 'shielder' : 'runner');
            this.ringBurst(e.x, e.y, '#ff2e63', 180);
          }
          // ══════════ 终局首领第四阶段：仅 15 波终极首领（非无尽） ══════════
          // 门控复用 e.fuse（boss 原本不用 fuse，恒为 -1）：进入后 fuse 转为 6s 扫射循环
          // 且永不回到负值，天然"只进一次"，也不干扰既有 stage===2 的 30% 检查。
          const isFinal = this.wave >= FINAL_WAVE && !this.endless;
          if (isFinal && e.fuse < 0 && hpRatio < 0.4) {
            this.addText(this.W / 2, this.H * 0.28, '深渊之心 · 终焉守卫', '#22d3ee', 27);
            this.flash = Math.max(this.flash, 0.3);
            sfx.boss();
            for (let a = 0; a < 2; a++) this.spawnEnemy('shielder');
            this.ringBurst(e.x, e.y, '#22d3ee', 200);
            e.fuse = 2; // 2s 后开始第一轮扇形扫射
          }
          if (isFinal && e.fuse >= 0) {
            e.fuse -= dt;
            if (e.fuse <= 0) {
              e.fuse = 6;
              const bx = e.x;
              const by = e.y;
              const aim = Math.atan2(this.py - by, this.px - bx); // 锁定玩家当时位置
              const half = (70 * Math.PI) / 360; // 70° 扇形的半角
              this.telegraphs.push({
                id: this.propId++, kind: 'sector', x: bx, y: by,
                angle: aim, length: 420, width: half * 2, radius: 420,
                life: 1.1, maxLife: 1.1, color: '#ff2e63',
                onFire: () => {
                  this.ringBurst(bx, by, '#ff2e63', 130);
                  sfx.boom(true, 0.8);
                  const pdx = this.px - bx;
                  const pdy = this.py - by;
                  const pd = Math.hypot(pdx, pdy) || 1;
                  let dAng = Math.abs(Math.atan2(pdy, pdx) - aim) % TAU;
                  if (dAng > Math.PI) dAng = TAU - dAng;
                  if (pd < 420 + this.pr && dAng < half) {
                    this.hurtPlayer(30, pdx / pd, pdy / pd, `boss: ${this.hud.bossName || '深渊领主'}`);
                  }
                },
              });
            }
          }
          if (e.stage === 2 && hpRatio <= 0.3) {
            e.stage = 3;
            this.addText(this.W / 2, this.H * 0.28, '首领三阶段 · 深渊狂暴', '#ffd166', 27);
            this.flash = Math.max(this.flash, 0.35);
            sfx.boss();
            for (let a = 0; a < 3; a++) this.spawnEnemy(a === 0 ? 'healer' : 'runner');
            this.telegraphs.push({
              id: this.propId++, kind: 'circle', x: e.x, y: e.y,
              angle: 0, length: 0, width: 0, radius: 210,
              life: 1.15, maxLife: 1.15, color: '#ff2e63',
              onFire: () => {
                this.ringBurst(e.x, e.y, '#ff2e63', 230);
                for (let s = 0; s < 20; s++) this.enemyShot(e, (s / 20) * TAU, 245, 9, 7);
                sfx.boom(true, 0.8);
              },
            });
          }
          const ideal = 210;
          const push = dist > ideal ? 1 : -0.6;
          ax = nx * push + -ny * 0.5;
          ay = ny * push + nx * 0.5;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            const mode = Math.floor(e.phase / 3.2) % 3;
            if (mode === 0) {
              e.fireTimer = e.stage >= 3 ? 1.5 : e.stage === 2 ? 1.9 : 2.4;
              // Telegraph 1: Charge Line Attack
              const chargeAngle = Math.atan2(dy, dx);
              this.telegraphs.push({
                id: this.propId++,
                kind: 'line',
                x: e.x,
                y: e.y,
                angle: chargeAngle,
                length: 380,
                width: 32,
                radius: 0,
                life: 0.6,
                maxLife: 0.6,
                color: '#ff2e63',
                onFire: () => {
                  e.vx = Math.cos(chargeAngle) * 720;
                  e.vy = Math.sin(chargeAngle) * 720;
                  this.ringBurst(e.x, e.y, '#ff2e63', 90);
                  sfx.boom(true, 0.8);
                },
              });
            } else if (mode === 1) {
              e.fireTimer = e.stage >= 3 ? 1.25 : e.stage === 2 ? 1.6 : 2.0;
              // Telegraph 2: Sector Laser Sweep
              const sweepAngle = Math.atan2(dy, dx);
              this.telegraphs.push({
                id: this.propId++,
                kind: 'sector',
                x: e.x,
                y: e.y,
                angle: sweepAngle,
                length: 280,
                width: 1.6, // radians
                radius: 280,
                life: 0.75,
                maxLife: 0.75,
                color: '#f472b6',
                onFire: () => {
                  const count = 16;
                  for (let s = 0; s < count; s++) {
                    const a = (s / count) * TAU + e.phase;
                    this.enemyShot(e, a, 220, 8, 7);
                  }
                  this.shake = Math.max(this.shake, 8);
                  sfx.hazard();
                },
              });
            } else {
              e.fireTimer = 1.2;
              for (let s = -1; s <= 1; s++) {
                this.enemyShot(e, Math.atan2(dy, dx) + s * 0.22, 320, 9, 8);
              }
            }
          }
          break;
        }
      }

      // 蜂群单位只对最近 5 个同类施加局部互斥，避免同点堆叠与全量两两扫描。
      const isSwarmUnit = e.kind === 'splitter' || e.parentId !== undefined || (this.waveMode === 'swarm' && e.kind === 'grunt');
      if (isSwarmUnit) {
        const peers = this.grid.queryCircle(e.x, e.y, 30)
          .filter((o) => o !== e && !o.dead && o.spawnDelay <= 0 && o.kind === e.kind)
          .map((o) => ({ o, d: Math.hypot(e.x - o.x, e.y - o.y) }))
          .filter(({ d }) => d > 0 && d < 30)
          .sort((a, b) => a.d - b.d)
          .slice(0, 5);
        for (const { o, d } of peers) {
          const repel = ((30 - d) / 30) * 0.9;
          ax += ((e.x - o.x) / d) * repel;
          ay += ((e.y - o.y) / d) * repel;
        }
      }

      // ══════════ 狂暴计时：波次超时，全场敌人逐步狂暴 ══════════
      // 第 20 秒起敌人加速 25%，第 35 秒 +50%，第 55 秒 +80%。
      // 逼迫玩家高效清场，杜绝"龟缩输出"式的割草节奏。
      let enrageMul = 1;
      const waveAge = this.elapsed - this.waveStartTime;
      if (waveAge > 20) enrageMul = 1.25;
      if (waveAge > 35) enrageMul = 1.5;
      if (waveAge > 55) enrageMul = 1.8;
      if (enrageMul > 1 && !this.waveEnrageAnnounced) {
        this.waveEnrageAnnounced = true;
        this.addText(this.W / 2, this.H * 0.2, '敌人狂暴化!', '#ff5f7e', 26);
        sfx.hazard();
      }

      // Frenzy mutation: low HP turns the enemy into a kamikaze rush — kill it fast.
      const frenzyMul = e.mutation.includes('frenzy') && e.hp / e.maxHp < 0.3 ? 1.7 : 1;
      const pressureMul = e.kind === 'tank' || e.mutation.includes('guardian') ? 0.6 : 1;
      const effSpeed = dashCap > 0 ? dashCap : e.speed * enrageMul * frenzyMul * pressureMul;
      const acc = effSpeed * slowMul * 8;
      e.vx += ax * acc * dt;
      e.vy += ay * acc * dt;
      const sp = Math.hypot(e.vx, e.vy);
      const maxSp = effSpeed * slowMul * (e.kind === 'bomber' && e.fuse >= 0 ? 0.35 : 1);
      if (sp > maxSp) { e.vx = (e.vx / sp) * maxSp; e.vy = (e.vy / sp) * maxSp; }
      e.vx *= Math.pow(0.28, dt);
      e.vy *= Math.pow(0.28, dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.angle = Math.atan2(e.vy, e.vx);

      // soft separation
      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        if (o.spawnDelay > 0 || o.dead) continue;
        const ddx = o.x - e.x;
        const ddy = o.y - e.y;
        const min = e.r + o.r;
        if (Math.abs(ddx) >= min || Math.abs(ddy) >= min) continue;
        const dd = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dd > 0 && dd < min) {
          const p = ((min - dd) / dd) * 0.5;
          e.x -= ddx * p; e.y -= ddy * p;
          o.x += ddx * p; o.y += ddy * p;
        }
      }

      e.x = clamp(e.x, e.r, this.W - e.r);
      e.y = clamp(e.y, e.r, this.H - e.r);

      // contact damage
      if (dist < e.r + this.pr) {
        if (this.dashTime > 0 && this.relics.includes('ghost_boots')) {
          // Ghost boots completely ignore contact damage while dashing
        } else {
          this.hurtPlayer(e.damage, nx, ny, e.kind === 'boss' ? (this.hud.bossName || '深渊领主') : (ENEMY_NAMES[e.kind] ?? e.kind));
          if (this.state !== 'playing') return;
        }
      }
    }
  }

  private enemyShot(e: Enemy, angle: number, speed: number, dmg: number, r: number) {
    this.spawnEnemyBullet(
      e.x + Math.cos(angle) * (e.r + 4),
      e.y + Math.sin(angle) * (e.r + 4),
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      r,
      dmg,
      5,
      e.color,
      e.kind === 'boss' ? `boss: ${this.hud.bossName || '深渊领主'}` : e.kind,
    );
  }

  private damageEnemy(e: Enemy, dmg: number, hx: number, hy: number, crit: boolean, knock: number, procEnchant = true) {
    if (e.dead) return;
    // Guardian mutation aura: nearby enemies take far less damage — focus it down first.
    if (e.mutation.length && !e.mutation.includes('guardian')) {
      for (const g of this.enemies) {
        if (g === e || g.dead || !g.mutation.includes('guardian') || g.spawnDelay > 0) continue;
        if (Math.hypot(g.x - e.x, g.y - e.y) < 170 + g.r) {
          dmg *= 0.65;
          this.addParticle(hx, hy, rand(-30, 30), rand(-30, 30), 0.2, 1.6, '#ffd166', 'spark');
          break;
        }
      }
    }
    // Phase mutation: during the brief invulnerability window, ignore all damage.
    if (e.invuln > 0) {
      this.addText(hx, hy - 10, '闪避', '#c084fc', 12);
      this.addParticle(hx, hy, rand(-50, 50), rand(-50, 50), 0.2, 2, '#c084fc', 'spark');
      return;
    }
    // Shield mutation: the first few hits are mostly absorbed.
    if (e.shieldHp > 0) {
      e.shieldHp--;
      e.flash = 1;
      this.addText(hx, hy - 12, `护盾 ${e.shieldHp}`, '#60a5fa', 12);
      this.ringBurst(hx, hy, '#60a5fa', 26);
      if (e.shieldHp <= 0) {
        this.addText(hx, hy - 24, '破盾!', '#bfdbfe', 16);
        this.shake = Math.max(this.shake, 6);
      }
      return;
    }
    // Hostile shield pylons reduce damage until destroyed or captured by a barrel blast.
    for (const p of this.pylons) {
      if (!p.friendly && p.kind === 'shield' && Math.hypot(e.x - p.x, e.y - p.y) < 180) {
        dmg *= 0.62;
        this.addParticle(e.x, e.y, rand(-40, 40), rand(-40, 40), 0.18, 2, '#60a5fa', 'spark');
        break;
      }
    }
    // Blood crystal relic: increase damage by 60% if HP is below 30%
    if (this.relics.includes('blood_crystal') && this.hp / this.maxHp < 0.3) {
      dmg *= 1.6;
    }
    if (this.relicBuffs.bloodRune > 0) dmg *= 1.25;
    if (this.relicEnemyEffects.get(e.id)?.marked) dmg *= 1.3;
    // Executioner Axe relic: Elite and Boss enemies take 100% more execution damage
    if (this.relics.includes('executioner_axe') && (e.elite || e.kind === 'boss') && e.hp / e.maxHp < 0.18 && this.stats.execution > 0) {
      dmg *= 2;
    }
    // Shotgun Point-blank Crit: close-range gets massive damage & force crit
    if (this.weapon.kind === 'shotgun') {
      const d = Math.hypot(e.x - this.px, e.y - this.py);
      const pbRadius = this.stats.shotgunPointBlank > 0 ? 80 : 65;
      if (d < pbRadius) {
        dmg *= this.stats.shotgunPointBlank > 0 ? 1.8 : 1.5;
        crit = true;
        this.shake = Math.max(this.shake, 6);
        if (this.stats.shotgunBreach) {
          this.ringBurst(e.x, e.y, '#f59e0b', 48 + this.stats.shotgunPointBlank * 12);
          for (const other of this.enemies) {
            if (other === e || other.dead || other.spawnDelay > 0) continue;
            const od = Math.hypot(other.x - e.x, other.y - e.y);
            if (od < 70) {
              const a = Math.atan2(other.y - e.y, other.x - e.x);
              other.vx += Math.cos(a) * 260;
              other.vy += Math.sin(a) * 260;
            }
          }
        }
      }
    }
    // execution protocol: bonus vs low HP
    if (e.hp / e.maxHp < 0.18 && this.stats.execution > 0) {
      dmg *= 1 + 0.7 * this.stats.execution;
      if (Math.random() < 0.45) {
        this.addText(hx, hy - 14, '处决!', '#ff3b82', 18);
        sfx.execute();
      }
    }
    // 伤害软上限：超过阈值的部分仅生效 25%，防止中后期一发清屏
    dmg = softcap(dmg, 80 + this.wave * 12, 0.25);
    if (e.kind === 'boss') dmg = softcap(dmg, e.maxHp * 0.06, 0.15);
    e.hp -= dmg;
    const impact = this.ambientT - e.impactAt >= 0.12;
    if (impact) {
      e.impactAt = this.ambientT;
      e.flash = 1;
      e.hitScale = this.reduceMotion ? 1 : crit ? 1.16 : 1.08;
    }
    this.lastHitAngle = Math.atan2(e.y - this.py, e.x - this.px);
    if (this.stats.frost > 0) e.slow = 1.2;
    if (knock > 0) {
      const a = Math.atan2(e.y - this.py, e.x - this.px);
      e.vx += Math.cos(a) * knock * 320;
      e.vy += Math.sin(a) * knock * 320;
    }
    // ---- 吸血汇总：单次命中的总回血受上限约束，避免高频武器无限续航 ----
    let heal = 0;
    // General lifesteal
    if (this.stats.lifesteal > 0) {
      heal += dmg * this.stats.lifesteal;
    }
    // Blade sustain: melee lifesteal
    if (this.weapon.kind === 'melee' && this.stats.bladeSustain > 0) {
      const lowHpMul = (this.levels.vampire_deepen1 ?? 0) > 0 && this.hp / this.maxHp < 0.5 ? 2 : 1;
      heal += dmg * this.stats.bladeSustain * lowHpMul;
    }
    // Shotgun burst lifesteal: crit only
    if (this.weapon.kind === 'shotgun' && crit && this.stats.lifestealBurst > 0) {
      heal += dmg * this.stats.lifestealBurst;
    }
    if (heal > 0) {
      // 单次命中回血不超过最大生命的 5%
      const healCap = this.maxHp * 0.05;
      heal = Math.min(heal, healCap);
      if (this.relics.includes('gravity_lens')) {
        const shieldGain = heal * 0.2;
        this.relicShield = Math.min(30, this.relicShield + shieldGain);
        heal *= 0.8;
      }
      this.hp = Math.min(this.maxHp, this.hp + heal);
    }
    // Slow shell: shotgun slows enemies
    if (this.weapon.kind === 'shotgun' && this.stats.slowShell > 0) {
      e.slow = Math.max(e.slow, 1.0);
    }
    if (this.ambientT - this.lastHitSnd > 0.045) {
      sfx.hit(crit);
      this.lastHitSnd = this.ambientT;
    }
    // ══════════ 元素附魔：命中触发跨武器通用效果 ══════════
    if (procEnchant) this.onHitEnchant(e, hx, hy, dmg);
    if (crit) {
      this.addText(hx, hy - 8, `${Math.round(dmg)}!`, '#ffe066', 20);
      this.applyFeel(FEEL.crit);
      if (impact) this.shockwave(hx, hy, '#ffe066', 22 + e.r * 0.5);
    } else {
      this.applyFeel(FEEL.hit);
      if (dmg > 3) this.addText(hx, hy - 6, `${Math.round(dmg)}`, '#ffffff', 13);
    }
    // 方向性火花：沿"玩家 → 命中点"张开锥形，让子弹来向可读
    const impactAngle = Math.atan2(hy - this.py, hx - this.px);
    if (impact) this.impactBurst(hx, hy, impactAngle, crit ? 5 : 3, crit ? '#ffe066' : e.color);
    for (let i = 0; i < (impact ? crit ? 4 : 2 : 0); i++) {
      const a = Math.random() * TAU;
      this.addParticle(hx, hy, Math.cos(a) * rand(40, 220), Math.sin(a) * rand(40, 220), 0.3, rand(1.5, 3.5), crit ? '#ffe066' : e.color, 'spark');
    }
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      this.killEnemy(e, true);
    }
  }

  private announce(text: string, color: string) {
    this.addText(this.W / 2, this.H * 0.24, text, color, 36);
    this.shake = Math.max(this.shake, 7);
    sfx.streak();
  }

  /** 击杀处理。调用前须置 e.dead = true；实体在本帧 update 末尾统一压缩移除 */
  private killEnemy(e: Enemy, reward: boolean) {
    this.relicEnemyEffects.delete(e.id);
    if (reward && this.relics.includes('blood_rune') && Math.random() < 0.15) {
      this.relicBuffs.bloodRune = 5;
      this.addText(e.x, e.y - e.r - 22, '嗜血符文 · 伤害+25%', '#ef4444', 16);
      this.ringBurst(e.x, e.y, '#ef4444', e.r * 2);
    }
    // Killing a bomber while its fuse is lit — safely defused. Big fireworks, no self-hurt.
    if (e.kind === 'bomber' && e.fuse >= 0 && reward) {
      this.addText(e.x, e.y - e.r - 8, '拆弹!', '#38f8d4', 20);
      this.ringBurst(e.x, e.y, '#38f8d4', 48);
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * TAU;
        this.addParticle(e.x, e.y, Math.cos(a) * rand(60, 220), Math.sin(a) * rand(60, 220), 0.35, rand(1.5, 3), '#38f8d4', 'spark');
      }
      sfx.perfect();
    }
    this.kills++;
    this.combo++;
    this.bestWaveCombo = Math.max(this.bestWaveCombo, this.combo);
    this.comboTimer = 3.2;
    const mult = 1 + Math.min(this.combo, 30) * 0.08;
    if (reward) this.score += e.score * mult * this.curseScoreMul;
    // splitter bursts into two minions
    if (e.kind === 'splitter' && reward) {
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * TAU;
        this.enemies.push({
          id: this.enemyId++, kind: 'grunt',
          x: e.x + Math.cos(a) * 18, y: e.y + Math.sin(a) * 18,
          vx: Math.cos(a) * 180, vy: Math.sin(a) * 180,
          r: 11, hp: e.maxHp * 0.32, maxHp: e.maxHp * 0.32,
          speed: 150, damage: e.damage * 0.6, score: Math.round(e.score * 0.3),
          color: '#a3e635', flash: 0, hitScale: 1, impactAt: -Infinity, slow: 0, spawnDelay: 0.12,
          fireTimer: 2, fuse: -1, wobble: rand(0, TAU), angle: 0, phase: 0, elite: false,
          stage: 1,
          mutation: [], shieldHp: 0, invuln: 0, mutTimer: 1, enchantCd: 0,
          freeze: 0, timeStop: 0, flankSide: Math.random() < 0.5 ? -1 : 1,
          flankAngle: rand(Math.PI / 3, Math.PI / 2), flankRange: rand(80, 120), rangeHold: false,
        });
      }
      this.addText(e.x, e.y - e.r - 8, '裂变!', '#a3e635', 16);
    }
    // singularity core passive: chance to implode on kill
    if (this.core.id === 'singularity' && reward && Math.random() < 0.18) {
      this.explosionFriendly(e.x, e.y, 66, this.stats.damage * 1.4);
    }
    // charge overdrive on kill
    const isBossKill = e.kind === 'boss';
    this.overdrive = Math.min(1, this.overdrive + (isBossKill ? 0.5 : e.elite ? 0.14 : 0.05) * (1 + this.stats.overcharge * 0.3) * this.chargeMul());
    // Nature enchant: bonus heal on kill
    if (this.ench('nature') > 0 && reward) {
      const heal = 8 * this.ench('nature');
      const beforeHeal = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + heal);
      if (this.hp > beforeHeal) {
        const leafCount = this.reduceMotion ? 2 : 5;
        for (let i = 0; i < leafCount; i++) {
          this.addParticle(this.px + rand(-14, 14), this.py + rand(-8, 8), rand(-28, 28), -80, 0.42, rand(1.8, 3), '#4ade80', 'spark');
        }
      }
      if (Math.random() < 0.3) this.addText(e.x, e.y - e.r - 18, `+${heal}`, '#4ade80', 14);
    }
    if ((this.levels.vampire_deepen2 ?? 0) > 0 && reward) {
      const heal = this.maxHp * 0.08;
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.addText(e.x, e.y - e.r - 22, `血月 +${Math.round(heal)}`, '#e11d48', 13);
    }
    sfx.kill(this.combo);
    if (this.combo === 5) this.announce('五连斩!', '#ffd166');
    else if (this.combo === 10) this.announce('十连斩!!', '#ff9f45');
    else if (this.combo === 15) this.announce('大杀特杀!!!', '#ff7b29');
    else if (this.combo === 25) this.announce('无人能挡!!!!', '#ff5ea8');
    else if (this.combo === 40) this.announce('神 挡 杀 神', '#ff2e63');

    const isBoss = e.kind === 'boss';
    // 体积仍决定震屏上限，FEEL.kill 只兜住小怪的下限
    this.applyFeel(FEEL.kill);
    if (this.shakeEnabled && !this.reduceMotion) this.shake = Math.max(this.shake, e.r * 0.35);
    if (isBoss) {
      this.applyFeel(FEEL.bossKill);
      this.shockwave(e.x, e.y, '#ffd166', e.r * 3.2);
      this.addText(e.x, e.y - 20, '首领击破!', '#ffd166', 32);
      sfx.boom(true);
      this.rerolls = Math.min(4, this.rerolls + 1);
    }
    if (this.stats.rifleSeeker && reward && Math.random() < 0.32) {
      this.spawnSeekerBurst(e.x, e.y, e.kind === 'boss' ? 4 : e.elite ? 2 : 1);
    }
    // timewarp: hard time-stop nearby enemies on kill
    if (this.stats.timewarp > 0 && reward) {
      const radius = 120 + this.stats.timewarp * 40;
      let caught = false;
      for (const nearby of this.enemies) {
        if (nearby.dead || nearby.spawnDelay > 0 || nearby.hp <= 0) continue;
        if (Math.hypot(nearby.x - e.x, nearby.y - e.y) < radius + nearby.r) {
          nearby.timeStop = Math.max(nearby.timeStop, 0.45);
          caught = true;
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * TAU;
            this.addParticle(nearby.x, nearby.y, Math.cos(a) * rand(20, 80), Math.sin(a) * rand(20, 80), 0.35, rand(1.5, 3), '#8b5cf6', 'spark');
          }
        }
      }
      if (caught) {
        this.addText(e.x, e.y - e.r - 12, '时隙锁定!', '#8b5cf6', 16);
        this.ringBurst(e.x, e.y, '#8b5cf6', radius);
      }
    }
    // vampiric: extra healing at high combo
    if (this.stats.vampiric > 0 && this.combo >= 10 && this.stats.lifesteal === 0) {
      const heal = this.stats.damage * 0.02 * this.stats.vampiric;
      this.hp = Math.min(this.maxHp, this.hp + heal);
    }
    const count = isBoss ? 70 : Math.min(28, 8 + e.r);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(60, isBoss ? 520 : 300);
      this.addParticle(e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.35, 0.9), rand(2, isBoss ? 7 : 4.5), i % 3 === 0 ? '#ffffff' : e.color, i % 4 === 0 ? 'shard' : 'spark');
    }
    this.ringBurst(e.x, e.y, e.color, e.r * (isBoss ? 3 : 1.6));

    // Burn mutation: death leaves a scorching zone — forces the player to reposition.
    if (e.mutation.includes('burn') && reward) {
      const r = 58 + e.r * 1.5;
      this.burnTrails.push({ x: e.x, y: e.y, r, life: 2.6, maxLife: 2.6, dps: 9 + this.wave * 0.4 });
      this.addText(e.x, e.y - e.r - 10, '焚躯!', '#fb923c', 15);
      this.ringBurst(e.x, e.y, '#fb923c', r);
    }

    if (this.stats.explode > 0 && reward) {
      this.explosionFriendly(e.x, e.y, 70 + this.stats.explode * 22, this.stats.damage * (0.7 + this.stats.explode * 0.35));
    }
    if (e.elite) {
      this.addText(e.x, e.y - e.r - 10, '精英击破!', '#ffd166', 22);
      this.applyFeel(FEEL.eliteKill);
      this.ringBurst(e.x, e.y, '#ffd166', e.r * 2.4);
      this.shockwave(e.x, e.y, '#ffd166', e.r * 2.6);
    }
    if (reward) {
      let goldDrop = Math.max(1, Math.round(e.score * 0.22 * (e.elite ? 2 : 1) * (isBoss ? 4 : 1)));
      if (this.relics.includes('gold_magnet')) {
        goldDrop *= 2;
      }
      if (this.hazard && Math.hypot(e.x - this.hazard.x, e.y - this.hazard.y) < this.hazard.r + e.r) {
        const riskBonus = Math.round(goldDrop * 1.35 + 4);
        goldDrop += riskBonus;
        this.overdrive = Math.min(1, this.overdrive + 0.05);
        this.addText(e.x, e.y - e.r - 20, `禁区猎杀 +${riskBonus}G`, '#ffd166', 16);
      }
      goldDrop = Math.round(goldDrop * this.curseGoldMul);
      this.gold += goldDrop;
      const gems = (isBoss ? 10 : e.kind === 'tank' ? 3 : 1) * (e.elite ? 3 : 1);
      for (let i = 0; i < gems; i++) {
        this.pickups.push({
          x: e.x, y: e.y,
          vx: rand(-120, 120), vy: rand(-120, 120),
          kind: 'gem', life: 14, value: Math.round(e.score * 0.5 * mult),
        });
      }
      if (Math.random() < (isBoss ? 1 : e.elite ? 0.35 : 0.055)) {
        this.pickups.push({ x: e.x, y: e.y, vx: rand(-60, 60), vy: rand(-60, 60), kind: 'heart', life: 16, value: 22 });
      }
    }
  }

  private spawnSeekerBurst(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const target = this.nearestEnemy(x, y, 700);
      const a = target ? Math.atan2(target.y - y, target.x - x) + rand(-0.2, 0.2) : (i / count) * TAU;
      this.spawnBullet(
        x, y,
        Math.cos(a) * this.stats.bulletSpeed * 0.85,
        Math.sin(a) * this.stats.bulletSpeed * 0.85,
        Math.max(3.5, this.stats.bulletR * 0.78),
        this.stats.damage * 0.55,
        0,
        false,
        1.15,
        0,
      );
    }
  }

  private damageBarrel(b: PropBarrel, dmg: number) {
    if (b.armed || b.hp <= 0) return;
    b.hp -= dmg;
    b.flash = 1;
    if (b.hp <= 0) {
      b.armed = true;
      b.fuse = 0.42;
      b.hp = 0;
      this.addText(b.x, b.y - 20, '过载!', '#facc15', 16);
      this.ringBurst(b.x, b.y, '#facc15', 38);
    }
  }

  private detonateBarrel(b: PropBarrel) {
    const idx = this.barrels.indexOf(b);
    if (idx < 0) return;
    this.barrels.splice(idx, 1);
    const radius = 126 + (this.relics.includes('chain_reactor') ? 76 : 0);
    this.shake = Math.max(this.shake, 12);
    this.flash = Math.max(this.flash, 0.3);
    sfx.boom(true);
    this.ringBurst(b.x, b.y, '#fb923c', radius);
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const sp = rand(80, 430);
      this.addParticle(b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.8), rand(2, 6), i % 3 === 0 ? '#fff1c1' : '#fb923c', 'spark');
    }
    // Main payoff: huge enemy damage.
    this.explosionFriendly(b.x, b.y, radius, this.stats.damage * 4.2 + 70);
    // Chain interaction: a blast captures enemy pylons instead of merely deleting them.
    for (const p of this.pylons) {
      if (!p.friendly && Math.hypot(p.x - b.x, p.y - b.y) < radius + p.r) {
        p.friendly = true;
        p.pulseTimer = 0.15;
        p.hp = p.maxHp;
        this.addText(p.x, p.y - 24, '塔柱夺取!', '#38f8d4', 16);
        this.ringBurst(p.x, p.y, '#38f8d4', 92);
      }
    }
    // Player only takes light concussive damage inside the inner core.
    const pd = Math.hypot(this.px - b.x, this.py - b.y);
    if (pd < 46 + this.pr && this.dashTime <= 0) {
      const a = Math.atan2(this.py - b.y, this.px - b.x);
      this.hurtPlayer(10, -Math.cos(a), -Math.sin(a), '爆炸桶');
    }
    // Nearby barrels are armed quickly, not instant-hit: chain remains readable.
    for (const other of this.barrels) {
      if (!other.armed && Math.hypot(other.x - b.x, other.y - b.y) < radius + other.r) {
        other.armed = true;
        other.hp = 0;
        other.fuse = 0.14;
      }
    }
    this.addText(b.x, b.y - 20, '引爆!', '#fb923c', 22);
  }

  private explosion(x: number, y: number, radius: number, dmg: number, color: string, source = '爆炸') {
    this.shake = Math.max(this.shake, 12);
    this.flash = Math.max(this.flash, 0.3);
    sfx.boom(radius > 90);
    this.ringBurst(x, y, color, radius);
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const sp = rand(80, 430);
      this.addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.8), rand(2, 6), i % 3 === 0 ? '#fff1c1' : color, 'spark');
    }
    if (Math.hypot(this.px - x, this.py - y) < radius + this.pr) {
      const a = Math.atan2(this.py - y, this.px - x);
      this.hurtPlayer(dmg, -Math.cos(a), -Math.sin(a), source);
    }
  }

  private explosionFriendly(x: number, y: number, radius: number, dmg: number) {
    this.ringBurst(x, y, '#ff9f45', radius);
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * TAU;
      this.addParticle(x, y, Math.cos(a) * rand(80, 340), Math.sin(a) * rand(80, 340), 0.45, rand(2, 5), '#ffb15e', 'spark');
    }
    const en = this.enemies.length;
    for (let i = 0; i < en; i++) {
      const e = this.enemies[i];
      if (e.dead || e.spawnDelay > 0) continue;
      if (Math.hypot(e.x - x, e.y - y) < radius + e.r) this.damageEnemy(e, dmg, e.x, e.y, false, 0.25, false);
    }
  }

  private hurtPlayer(dmg: number, nx: number, ny: number, source = '未知') {
    // Damage reduction from weapon-specific armor
    if (this.weapon.kind === 'melee' && this.stats.bladeArmor > 0) {
      dmg *= (1 - this.stats.bladeArmor);
    }
    if (this.weapon.kind === 'shotgun' && this.stats.closeArmor > 0) {
      // Check if any enemy is close
      let closeEnemy = false;
      for (const e of this.enemies) {
        if (e.dead || e.spawnDelay > 0) continue;
        if (Math.hypot(e.x - this.px, e.y - this.py) < 100) {
          closeEnemy = true;
          break;
        }
      }
      if (closeEnemy) dmg *= (1 - this.stats.closeArmor);
    }
    if (this.weapon.kind === 'rifle' && this.stats.rangeArmor > 0) {
      // Check if all enemies are far
      let allFar = true;
      for (const e of this.enemies) {
        if (e.dead || e.spawnDelay > 0) continue;
        if (Math.hypot(e.x - this.px, e.y - this.py) < 200) {
          allFar = false;
          break;
        }
      }
      if (allFar) dmg *= (1 - this.stats.rangeArmor);
    }

    if (this.shieldLayer) {
      this.shieldLayer = false;
      this.shieldTimer = 0;
      this.iframe = 0.65;
      this.addText(this.px, this.py - 30, '护盾抵挡!', '#38f8d4', 22);
      this.ringBurst(this.px, this.py, '#38f8d4', 110);
      sfx.perfect();
      if (this.hapticsEnabled) { try { navigator.vibrate([10, 15]); } catch {} }
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * TAU;
        this.addParticle(this.px, this.py, Math.cos(a) * rand(100, 300), Math.sin(a) * rand(100, 300), 0.45, rand(2, 4.5), '#38f8d4', 'spark');
      }
      return;
    }
    if (this.iframe > 0) {
      // perfect parry check: was inside perfect window while dashing
      if (this.dashTime > 0.06 && this.perfectWindow > 0) {
        this.perfectWindow = 0;
        // Parry chain: consecutive parries within 4s escalate the payout.
        this.parryChain = Math.min(5, this.parryChain + 1);
        this.parryChainTimer = 4;
        const chainMul = 1 + (this.parryChain - 1) * 0.5;
        const gain = (0.45 + this.stats.perfect * 0.15) * chainMul;
        const goldGain = Math.round((5 + this.wave) * chainMul);
        this.overdrive = Math.min(1, this.overdrive + gain);
        this.gold += goldGain;
        // Snappy hit-stop instead of a long slow-mo drag.
        this.timeScale = 0.5;
        this.timeScaleRecovery = 11;
        this.applyFeel(FEEL.parry);
        this.iframe = Math.max(this.iframe, 0.45);
        this.dashCd = 0; // reward: instantly re-dash to keep the flow going
        if (this.relics.includes('time_crystal')) this.relicBuffs.timeCrystal = 2;
        this.combo++;
        this.bestWaveCombo = Math.max(this.bestWaveCombo, this.combo);
        const label = this.parryChain > 1 ? `完美闪避 x${this.parryChain}!` : '完美闪避!';
        this.addText(this.px, this.py - 34, `${label} ULT+${Math.round(gain * 100)}% +${goldGain}G`, '#a78bfa', this.parryChain > 1 ? 27 : 24);
        // Parry shockwave scales with the chain — turns defense into offense.
        const pushR = 90 + this.parryChain * 26;
        this.ringBurst(this.px, this.py, '#a78bfa', pushR);
        const pn = this.enemies.length;
        for (let k = 0; k < pn; k++) {
          const e = this.enemies[k];
          if (e.dead || e.spawnDelay > 0) continue;
          const d = Math.hypot(e.x - this.px, e.y - this.py);
          if (d < pushR + e.r) {
            e.slow = Math.max(e.slow, 0.6);
            const a = Math.atan2(e.y - this.py, e.x - this.px);
            e.vx += Math.cos(a) * 300;
            e.vy += Math.sin(a) * 300;
            if (this.parryChain >= 2) this.damageEnemy(e, this.stats.damage * 0.6 * chainMul, e.x, e.y, false, 0, false);
          }
        }
        sfx.parry();
        if (this.hapticsEnabled) { try { navigator.vibrate(this.parryChain > 1 ? [12, 18, 24] : [10, 16]); } catch {} }
        for (let i = 0; i < 18 + this.parryChain * 4; i++) {
          const a = Math.random() * TAU;
          this.addParticle(this.px, this.py, Math.cos(a) * rand(140, 380), Math.sin(a) * rand(140, 380), 0.42, rand(2, 5), i % 4 === 0 ? '#ffffff' : '#a78bfa', 'spark');
        }
        this.applyFeel(FEEL.parry);
        // 连段越长震得越重，保持原来的递增手感
        if (this.shakeEnabled && !this.reduceMotion) this.shake = Math.max(this.shake, 7 + this.parryChain);
        this.shockwave(this.px, this.py, '#a78bfa', 70);
        return;
      }
      return;
    }
    if (this.cheat) {
      // god mode: absorb hit, tiny feedback, no HP loss
      this.iframe = 0.3;
      this.flash = Math.max(this.flash, 0.2);
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * TAU;
        this.addParticle(this.px, this.py, Math.cos(a) * rand(60, 200), Math.sin(a) * rand(60, 200), 0.3, rand(1.5, 3), '#ffd166', 'spark');
      }
      return;
    }
    if (this.relicShield > 0) {
      const absorbed = Math.min(this.relicShield, dmg);
      this.relicShield -= absorbed;
      dmg -= absorbed;
      this.addText(this.px, this.py - 30, `护盾 -${Math.round(absorbed)}`, '#14b8a6', 17);
      this.ringBurst(this.px, this.py, '#14b8a6', 68);
      if (dmg <= 0) {
        this.iframe = 0.2;
        return;
      }
    }
    this.waveHit = true;
    // thorns retaliation
    if (this.stats.thorns > 0) {
      const shots = 6 + this.stats.thorns * 3;
      for (let i = 0; i < shots; i++) {
        const a = (i / shots) * TAU;
        this.spawnBullet(
          this.px + Math.cos(a) * 20,
          this.py + Math.sin(a) * 20,
          Math.cos(a) * 520,
          Math.sin(a) * 520,
          this.stats.bulletR,
          this.stats.damage * 0.8,
          0,
          false,
          0.9,
          0,
        );
      }
    }
    this.lastDamageSource = source;
    this.hp -= dmg;
    // 棱镜残片：实际扣血成功才反弹（被护盾/无敌帧/作弊挡下的不算），0.5s 节流
    if (this.relics.includes('mirror_shard') && this.elapsed >= this.mirrorReadyAt) {
      let nearest: Enemy | null = null;
      let best = 360;
      for (const en of this.enemies) {
        if (en.dead || en.spawnDelay > 0) continue;
        const d = Math.hypot(en.x - this.px, en.y - this.py);
        if (d < best) { best = d; nearest = en; }
      }
      if (nearest) {
        this.mirrorReadyAt = this.elapsed + 0.5;
        this.damageEnemy(nearest, dmg * 1.5, nearest.x, nearest.y, false, 0, false);
        this.addText(nearest.x, nearest.y - nearest.r - 10, '反噬!', '#93c5fd', 16);
        this.ringBurst(this.px, this.py, '#93c5fd', 70);
      }
    }
    if (this.chronoTime > 0) this.chronoDamageTaken += dmg;
    this.iframe = 0.85;
    this.combo = 0;
    this.comboTimer = 0;
    this.pvx = -nx * 340;
    this.pvy = -ny * 340;
    this.applyFeel(FEEL.hurt);
    sfx.hurt();
    this.addText(this.px, this.py - 26, `-${Math.round(dmg)}`, '#ff5f7e', 22);
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(80, 320), Math.sin(a) * rand(80, 320), 0.5, rand(2, 5), '#ff5f7e', 'spark');
    }
    if (this.hp <= 0 && this.bloodImmune()) {
      this.hp = 1;
      this.addText(this.px, this.py - 46, '血契不灭!', '#e11d48', 24);
      this.flash = Math.max(this.flash, 0.5);
    }
    if (this.hp <= 0) this.gameOver();
  }

  private gameOver() {
    if (this.state === 'dying' || this.state === 'gameover') return;
    this.hp = 0;
    this.applyFeel(FEEL.death);
    this.deathTimer = this.reduceMotion ? 0.28 : 0.72;
    this.commitMeta();
    this.deathResult = this.getRunStats();
    this.keys.clear();
    this.moveVec = { x: 0, y: 0 };
    this.touchMove = { x: 0, y: 0 };
    this.joyId = null;
    this.joyActive = false;
    this.dashRequested = false;
    this.overRequested = false;
    sfx.stopBgm();
    sfx.gameover();
    sfx.boom(true);
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * TAU;
      this.addParticle(this.px, this.py, Math.cos(a) * rand(60, 520), Math.sin(a) * rand(60, 520), rand(0.5, 1.2), rand(2, 6), i % 2 ? '#7ef9e0' : '#ff5f7e', 'shard');
    }
    this.setState('dying');
    // Persist score immediately so instant restart never loses the run.
    this.cb.onGameOver(this.deathResult);
  }

  /* ------------------------------ projectiles ------------------------------ */

  /** 从对象池取玩家子弹，reset 全部字段后入场 */
  private spawnBullet(
    x: number, y: number, vx: number, vy: number,
    r: number, dmg: number, pierce: number, crit: boolean,
    life: number, bounce: number, fuel = 0, trailColor?: string,
  ) {
    const b = this.bulletPool.acquire();
    const relicBounce = this.relics.includes('prism_heart') ? 1 : 0;
    resetBullet(b, x, y, vx, vy, r, dmg, pierce, crit, life, Math.max(bounce, relicBounce), fuel);
    b.trailColor = trailColor;
    this.bullets.push(b);
  }

  /** 从对象池取敌方子弹，reset 全部字段后入场 */
  private spawnEnemyBullet(
    x: number, y: number, vx: number, vy: number,
    r: number, dmg: number, life: number, color: string, source = '敌方弹幕',
  ) {
    const b = this.ebulletPool.acquire();
    resetEnemyBullet(b, x, y, vx, vy, r, dmg, life, color);
    b.source = source;
    this.ebullets.push(b);
  }

  /** swap-and-pop 删除子弹并归还对象池（渲染按类型分层，顺序无关） */
  private removeBullet(i: number) {
    const arr = this.bullets;
    const b = arr[i];
    arr[i] = arr[arr.length - 1];
    arr.pop();
    this.bulletPool.release(b);
  }

  private removeEnemyBullet(i: number) {
    const arr = this.ebullets;
    const b = arr[i];
    arr[i] = arr[arr.length - 1];
    arr.pop();
    this.ebulletPool.release(b);
  }

  private updateBullets(dt: number) {
    const homing = this.stats.homing;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      // ══════════ 制导：有燃料、有转向上限、穿透后失效 ══════════
      // 追踪不再是「一发子弹自己找遍全场」，而是一段有限的弹道修正。
      // 燃料耗尽 / 已经打穿过敌人 → 转为直线飞行，穿透流不再一键扫荡。
      if (homing > 0 && b.fuel !== undefined && b.fuel > 0 && b.hit.size === 0) {
        b.fuel -= dt;
        const tgt = this.nearestUnhit(b);
        if (tgt) {
          const sp = Math.hypot(b.vx, b.vy) || 1;
          const desired = Math.atan2(tgt.y - b.y, tgt.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          // 转向速率砍到原来约 1/3，只能柔性修正，无法急转追尾
          const turn = diff * Math.min(1, dt * 2.6 * this.stats.homingTurn);
          const na = cur + turn;
          b.vx = Math.cos(na) * sp;
          b.vy = Math.sin(na) * sp;
          if (Math.random() < dt * 12) {
            this.addParticle(b.x, b.y, rand(-20, 20), rand(-20, 20), 0.18, 1.4, '#f0abfc', 'spark');
          }
        }
      }
      // 定长环形缓冲写入轨迹（替代 push+shift 的每帧分配）
      const tp = b.trail[b.trailHead];
      tp.x = b.x;
      tp.y = b.y;
      b.trailHead = (b.trailHead + 1) % TRAIL_LEN;
      if (b.trailLen < TRAIL_LEN) b.trailLen++;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // wall bounce (ricochet)
      if (b.bounce > 0) {
        let bounced = false;
        if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); bounced = true; }
        else if (b.x > this.W - 8) { b.x = this.W - 8; b.vx = -Math.abs(b.vx); bounced = true; }
        if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); bounced = true; }
        else if (b.y > this.H - 8) { b.y = this.H - 8; b.vy = -Math.abs(b.vy); bounced = true; }
        if (bounced) {
          b.bounce--;
          b.hit.clear();
          b.life = Math.max(b.life, 0.6);
          for (let p = 0; p < 4; p++) this.addParticle(b.x, b.y, rand(-120, 120), rand(-120, 120), 0.2, rand(1.2, 2.6), '#93c5fd', 'spark');
        }
      }
      if (b.life <= 0 || b.x < -20 || b.x > this.W + 20 || b.y < -20 || b.y > this.H + 20) {
        if (b.x < 0 || b.x > this.W || b.y < 0 || b.y > this.H) {
          for (let p = 0; p < 3; p++) {
            this.addParticle(clamp(b.x, 0, this.W), clamp(b.y, 0, this.H), rand(-90, 90), rand(-90, 90), 0.2, rand(1, 2.5), '#7ef9e0', 'spark');
          }
        }
        this.removeBullet(i);
        continue;
      }
      let consumed = false;
      // bullets hit barrels（damageBarrel 只点燃引信，不删除桶，可正序遍历）
      const nBar = this.barrels.length;
      for (let k = 0; k < nBar; k++) {
        const bar = this.barrels[k];
        if (Math.hypot(bar.x - b.x, bar.y - b.y) < bar.r + b.r) {
          this.damageBarrel(bar, b.dmg);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.removeBullet(i);
        continue;
      }

      // bullets hit pylons（damagePylon 可能 splice 自身，倒序遍历）
      for (let k = this.pylons.length - 1; k >= 0; k--) {
        const pyl = this.pylons[k];
        if (pyl.friendly) continue;
        if (Math.hypot(pyl.x - b.x, pyl.y - b.y) < pyl.r + b.r) {
          this.damagePylon(pyl, b.dmg);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.removeBullet(i);
        continue;
      }

      // 子弹→敌人碰撞：经空间网格取候选，避免全量扫描
      const cand = this.grid.queryCircle(b.x, b.y, b.r);
      for (let k = 0; k < cand.length; k++) {
        const e = cand[k];
        if (e.dead || e.spawnDelay > 0 || b.hit.has(e.id)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          // Shielder: blocks shots hitting its front arc — flank or dash it.
          if (e.kind === 'shielder') {
            const toBullet = Math.atan2(b.y - e.y, b.x - e.x);
            let diff = toBullet - e.angle;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            if (Math.abs(diff) < 1.15) {
              for (let p = 0; p < 5; p++) {
                this.addParticle(b.x, b.y, rand(-140, 140), rand(-140, 140), 0.22, rand(1.4, 3), '#93c5fd', 'spark');
              }
              this.addText(b.x, b.y - 10, '格挡', '#93c5fd', 12);
              consumed = true;
              break;
            }
          }
          b.hit.add(e.id);
          if (this.weapon.kind === 'rifle' && (this.levels.rate_deepen1 ?? 0) > 0) {
            if (this.rifleFocusId === e.id) this.rifleFocusHits = Math.min(8, this.rifleFocusHits + 1);
            else { this.rifleFocusId = e.id; this.rifleFocusHits = 1; }
            b.dmg *= 1 + this.rifleFocusHits * 0.10;
          }
          this.damageEnemy(e, b.dmg, b.x, b.y, b.crit, 0.12);
          if (
            this.weapon.kind === 'shotgun' &&
            !this.splashLock &&
            ((this.levels.barrage_deepen2 ?? 0) > 0 || (this.levels.slug_deepen2 ?? 0) > 0)
          ) {
            this.splashLock = true;
            const rr = (this.levels.slug_deepen2 ?? 0) > 0 ? 62 : 42;
            this.ringBurst(e.x, e.y, '#fb923c', rr);
            const nEn = this.enemies.length;
            for (let m = 0; m < nEn; m++) {
              const other = this.enemies[m];
              if (other === e || other.dead || other.spawnDelay > 0) continue;
              if (Math.hypot(other.x - e.x, other.y - e.y) < rr + other.r) {
                this.damageEnemy(other, b.dmg * 0.34, other.x, other.y, false, 0.08, false);
              }
            }
            this.splashLock = false;
          }
          if (this.stats.chain > 0) this.chainLightning(e, b.dmg * (0.58 + this.stats.chainPower * 0.08), 1 + this.stats.chainPower);
          if (b.pierce <= 0) {
            consumed = true;
            break;
          }
          b.pierce--;
          b.dmg *= 0.85;
        }
      }
      if (consumed) this.removeBullet(i);
    }
  }

  private nearestUnhit(b: Bullet): Enemy | null {
    let best: Enemy | null = null;
    let bd = 520 * 520;
    for (const e of this.enemies) {
      if (e.dead || e.spawnDelay > 0 || b.hit.has(e.id)) continue;
      const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  private chainLightning(from: Enemy, dmg: number, jumps: number) {
    let src = from;
    const used = new Set<number>([from.id]);
    for (let j = 0; j < jumps; j++) {
      let target: Enemy | null = null;
      let bd = 200 * 200;
      for (const e of this.enemies) {
        if (e.dead || e.spawnDelay > 0 || used.has(e.id)) continue;
        const d = (e.x - src.x) ** 2 + (e.y - src.y) ** 2;
        if (d < bd) { bd = d; target = e; }
      }
      if (!target) break;
      used.add(target.id);
      // 短命折线在 over 层绘制；reduceMotion 下退化为稳定直线。
      if (this.lightningArcs.length >= 24) this.lightningArcs.shift();
      this.lightningArcs.push({ x1: src.x, y1: src.y, x2: target.x, y2: target.y, life: 0.14 });
      const steps = this.reduceMotion ? 2 : 6;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = src.x + (target.x - src.x) * t + (this.reduceMotion ? 0 : rand(-8, 8));
        const y = src.y + (target.y - src.y) * t + (this.reduceMotion ? 0 : rand(-8, 8));
        this.addParticle(x, y, rand(-30, 30), rand(-30, 30), 0.16, rand(1.4, 2.6), '#fde047', 'spark');
      }
      this.damageEnemy(target, dmg, target.x, target.y, false, 0.05, false);
      dmg *= 0.8;
      src = target;
    }
  }

  private updateEnemyBullets(dt: number) {
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < -30 || b.x > this.W + 30 || b.y < -30 || b.y > this.H + 30) {
        this.removeEnemyBullet(i);
        continue;
      }
      if (Math.random() < dt * 20) {
        this.addParticle(b.x, b.y, rand(-16, 16), rand(-16, 16), 0.25, rand(1, 2.4), b.color, 'smoke');
      }
      if (Math.hypot(b.x - this.px, b.y - this.py) < b.r + this.pr) {
        if (this.dashTime > 0 && this.relics.includes('ghost_boots')) {
          // ghost_boots ignores bullet collision while dashing
        } else {
          const d = Math.hypot(b.vx, b.vy) || 1;
          this.hurtPlayer(b.dmg, -b.vx / d, -b.vy / d, b.source ?? '敌方弹幕');
          this.removeEnemyBullet(i);
          if (this.state !== 'playing') return;
          continue;
        }
      }
      // Enemy bullets hit explosive barrels
      let hitBarrel = false;
      const nBar = this.barrels.length;
      for (let k = 0; k < nBar; k++) {
        const bar = this.barrels[k];
        if (!bar.armed && Math.hypot(bar.x - b.x, bar.y - b.y) < bar.r + b.r) {
          this.damageBarrel(bar, 15); // trigger fuse immediately!
          hitBarrel = true;
          break;
        }
      }
      if (hitBarrel) this.removeEnemyBullet(i);
    }
  }

  private updatePickups(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      const dx = this.px - p.x;
      const dy = this.py - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const magRadius = this.stats.magnet * (this.relics.includes('gold_magnet') ? 3.2 : 1.0);
      if (d < magRadius) {
        const pullFactor = this.relics.includes('gold_magnet') ? 2.5 : 1.0;
        const pull = (1500 * pullFactor) / Math.max(d, 24);
        p.vx += (dx / d) * pull * dt * 12;
        p.vy += (dy / d) * pull * dt * 12;
      }
      p.vx *= Math.pow(0.2, dt);
      p.vy *= Math.pow(0.2, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (d < this.pr + 12) {
        if (p.kind === 'gem') {
          this.score += p.value;
          const g = Math.max(1, Math.round(p.value * 0.12));
          this.gold += g;
          if (this.ambientT - this.lastGemSnd > 0.05) {
            sfx.gem();
            this.lastGemSnd = this.ambientT;
          }
        } else {
          this.hp = Math.min(this.maxHp, this.hp + p.value);
          this.addText(this.px, this.py - 30, `+${p.value} HP`, '#4ade80', 18);
          sfx.heart();
        }
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * TAU;
          this.addParticle(p.x, p.y, Math.cos(a) * rand(30, 140), Math.sin(a) * rand(30, 140), 0.3, rand(1.5, 3), p.kind === 'gem' ? '#ffd166' : '#4ade80', 'spark');
        }
        this.pickups.splice(i, 1);
        continue;
      }
      if (p.life <= 0) this.pickups.splice(i, 1);
    }
  }

  /* ------------------------------ particles ------------------------------ */

  private addParticle(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, kind: Particle['kind']) {
    if (this.particles.length >= this.particleCap) return;
    const p = this.particlePool.acquire();
    const drag = kind === 'smoke' ? 0.5 : kind === 'impact' ? 0.012 : 0.06;
    resetParticle(p, x, y, vx, vy, life, size, color, kind, drag, Math.random() * TAU, rand(-12, 12));
    this.particles.push(p);
  }

  private ringBurst(x: number, y: number, color: string, size: number) {
    // 环形冲击波以前绕过上限：波次爆量时它是压垮帧时的最后一根稻草
    if (this.particles.length >= this.particleCap) return;
    const p = this.particlePool.acquire();
    resetParticle(p, x, y, 0, 0, 0.42, size, color, 'ring', 0, 0, 0);
    this.particles.push(p);
  }

  /**
   * 冲击波：原地扩散的粗描边环，用来给暴击/爆点一个"推开空气"的读感。
   * 与 ringBurst 的区别是描边随扩散变粗、alpha 二次衰减，且走 additive 的 over 层。
   */
  private shockwave(x: number, y: number, color: string, size: number) {
    if (this.reduceMotion) return;
    if (this.particles.length >= this.particleCap) return;
    const p = this.particlePool.acquire();
    resetParticle(p, x, y, 0, 0, 0.3, size, color, 'shockwave', 0, 0, 0);
    this.particles.push(p);
  }

  /**
   * 方向性火花群：沿 angle 张开一个锥形，让"子弹从哪来"看得出来。
   * @param angle  主方向（弧度），一般取玩家 → 命中点
   * @param spread 锥形半角
   */
  private impactBurst(x: number, y: number, angle: number, count: number, color: string, spread = 0.55) {
    if (this.reduceMotion) return;
    for (let i = 0; i < count; i++) {
      const a = angle + rand(-spread, spread);
      const sp = rand(180, 460);
      this.addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.14, 0.26), rand(2, 4), color, 'impact');
    }
  }

  private addText(x: number, y: number, text: string, color: string, size: number) {
    // 按文本宽度估算后 clamp 到屏内，靠边命中的伤害数字 / 公告不会被裁掉半边
    const half = size * text.length * 0.3;
    x = Math.max(half, Math.min(this.W - half, x));
    if (this.texts.length > 60) {
      const old = this.texts.shift();
      if (old) this.floatPool.release(old);
    }
    const t = this.floatPool.acquire();
    resetFloatText(t, x, y, text, color, size);
    this.texts.push(t);
  }

  /** swap-and-pop：粒子渲染按类型分层，顺序无关 */
  private removeParticle(i: number) {
    const arr = this.particles;
    this.particlePool.release(arr[i]);
    arr[i] = arr[arr.length - 1];
    arr.pop();
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.removeParticle(i); continue; }
      if (p.kind !== 'ring' && p.kind !== 'shockwave') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const f = Math.pow(p.drag, dt);
        p.vx *= f;
        p.vy *= f;
        p.rot += p.spin * dt;
      }
    }
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      // 伤害数字走重力抛物线；大字公告 gravity 为 0，沿用原来的阻尼上浮
      if (t.gravity > 0) t.vy += t.gravity * dt;
      else t.vy *= Math.pow(0.1, dt);
      if (t.life <= 0) {
        this.floatPool.release(t);
        this.texts[i] = this.texts[this.texts.length - 1];
        this.texts.pop();
      }
    }
  }

  /* ------------------------------ glow sprites ------------------------------ */

  private hexA(hex: string, a: number): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  private glow(color: string, radius: number): HTMLCanvasElement {
    return this.radialSprite(color, radius, 0, GLOW_STOPS, color);
  }

  /**
   * 径向渐变精灵缓存。key = id + 量化半径，命中即 drawImage，
   * 免掉每帧 createRadialGradient + addColorStop 的构建开销。
   *
   * 精灵内部按 SPRITE_SS 倍超采样，屏上仍按调用方给的半径绘制，
   * 所以半径量化到 4px 只影响精灵分辨率，不改变画面尺寸。
   *
   * @param id     颜色/用途标识，参与 key
   * @param radius 屏上半径（内部量化到 4px 步长）
   * @param inner  渐变内圈占外圈的比例，对应 createRadialGradient 的 r0/r1
   * @param stops  渐变色标；含 %C% 占位符时用 hexColor 展开成 rgba
   */
  private radialSprite(
    id: string,
    radius: number,
    inner: number,
    stops: readonly [number, string][],
    hexColor?: string,
  ): HTMLCanvasElement {
    const r = Math.max(4, Math.round(radius / 4) * 4);
    const key = id + '|' + r;
    const hit = this.glowCache.get(key);
    if (hit) {
      // LRU：命中的项移到 Map 尾部，淘汰时从头部（最旧）删
      this.glowCache.delete(key);
      this.glowCache.set(key, hit);
      return hit;
    }
    const ss = this.gfxTier === 'low' ? SPRITE_SS_LOW : SPRITE_SS_HIGH;
    const s = r * ss;
    const c = document.createElement('canvas');
    c.width = c.height = s * 2;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(s, s, s * inner, s, s, s);
    for (const [at, col] of stops) {
      grad.addColorStop(at, hexColor ? col.replace('%C%', this.rgbTriplet(hexColor)) : col);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, s * 2, s * 2);
    this.glowCache.set(key, c);
    if (this.glowCache.size > GLOW_CACHE_MAX) {
      const oldest = this.glowCache.keys().next().value;
      if (oldest !== undefined) this.glowCache.delete(oldest);
    }
    return c;
  }

  /** '#7ef9e0' → '126,249,224'，用于拼 rgba() 色标 */
  private rgbTriplet(hex: string): string {
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }

  /**
   * 边缘发光条带精灵：1px 宽 × 32px 高的线性渐变，靠边最亮、向内归零。
   * 竞技场四条边各 drawImage 一次并拉伸，替掉逐帧 shadowBlur 描边。
   * 缓存进 glowCache（复用同一套 LRU），key 与径向精灵不冲突。
   */
  private edgeGlow(hexColor: string): HTMLCanvasElement {
    const key = `edge:${hexColor}|4`;
    const hit = this.glowCache.get(key);
    if (hit) {
      this.glowCache.delete(key);
      this.glowCache.set(key, hit);
      return hit;
    }
    const rgb = this.rgbTriplet(hexColor);
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, `rgba(${rgb},1)`);
    grad.addColorStop(0.35, `rgba(${rgb},0.32)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1, 32);
    this.glowCache.set(key, c);
    if (this.glowCache.size > GLOW_CACHE_MAX) {
      const oldest = this.glowCache.keys().next().value;
      if (oldest !== undefined) this.glowCache.delete(oldest);
    }
    return c;
  }

  /**
   * 环形光晕精灵：中心透明、在 peak 比例处最亮、边缘归零，
   * 用来替掉描边 + shadowBlur 的光环（shadowBlur 是 canvas2d 最贵的一档操作）。
   * 屏上按外圈半径绘制，配合 globalAlpha 表达每帧脉动。
   */
  private ringGlow(hexColor: string, outerR: number, peak: number): HTMLCanvasElement {
    const rgb = this.rgbTriplet(hexColor);
    const p = Math.round(peak * 20) / 20;
    return this.radialSprite(`ring:${hexColor}:${p}`, outerR, 0, [
      [0, `rgba(${rgb},0)`],
      [Math.max(0.02, p - 0.16), `rgba(${rgb},0)`],
      [p, `rgba(${rgb},1)`],
      [Math.min(0.999, p + 0.16), `rgba(${rgb},0.12)`],
      [1, `rgba(${rgb},0)`],
    ]);
  }

  /* ------------------------------ render ------------------------------ */

  private render(dt: number) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (!this.bgGradient) this.rebuildGradients();
    ctx.fillStyle = this.bgGradient!;
    ctx.fillRect(0, 0, W, H);

    if (!this.shakeEnabled || this.reduceMotion) {
      this.shake *= Math.pow(0.0001, 0.016);
    }
    if (this.shakeEnabled && !this.reduceMotion) {
      // 方向性震屏：70% 沿最近一次命中方向 + 30% 随机抖动，震动本身就在"推"敌人
      const dx = Math.cos(this.lastHitAngle), dy = Math.sin(this.lastHitAngle);
      this.shakeX = (dx * 0.7 + rand(-1, 1) * 0.3) * this.shake;
      this.shakeY = (dy * 0.7 + rand(-1, 1) * 0.3) * this.shake;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    if (this.reduceMotion) { this.shakeX *= 0.3; this.shakeY *= 0.3; }
    ctx.save();
    ctx.translate(this.shakeX, this.shakeY);

    this.drawBackground(ctx, dt);
    if (this.hazard) this.drawHazard(ctx);
    if (this.state !== 'menu') {
      this.drawCoreFx(ctx);
      this.drawBurnTrails(ctx);
    }

    if (this.state !== 'menu') {
      this.drawTelegraphs(ctx);
      this.drawProps(ctx);
      this.drawPickups(ctx);
      this.drawParticles(ctx, 'under');
      this.drawEnemies(ctx);
      this.drawEnemyBullets(ctx);
      this.drawPlayer(ctx);
      this.drawLaser(ctx);
      this.drawBullets(ctx);
      this.drawParticles(ctx, 'over');
      this.drawLightningArcs(ctx);
      this.drawTexts(ctx);
      this.drawHudCanvas(ctx);
    } else {
      this.drawDemo(ctx);
      this.drawParticles(ctx, 'over');
    }

    ctx.restore();

    if (this.joyActive) this.drawJoystick(ctx);

    if (this.flash > 0.01 && !this.reduceMotion) {
      // 上限压到 0.35：Boss 战连续触发时不会把整屏洗白到看不清弹幕
      ctx.fillStyle = `rgba(255,255,255,${Math.min(this.flash, 0.35) * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }
    const vKey = Math.round(this.vignette * 100);
    if (!this.vignetteGradient || vKey !== this.vignetteKey) {
      const v = vKey / 100;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(${v > 0.4 ? '60,0,20' : '0,0,0'},${0.55 + v * 0.3})`);
      this.vignetteGradient = vg;
      this.vignetteKey = vKey;
    }
    ctx.fillStyle = this.vignetteGradient;
    ctx.fillRect(0, 0, W, H);
    if (this.vignette > 0.02) {
      const pulse = 0.12 + Math.sin(this.elapsed * 6) * 0.06;
      ctx.fillStyle = `rgba(255,0,60,${this.vignette * pulse})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawBackground(ctx: CanvasRenderingContext2D, dt: number) {
    const W = this.W;
    const H = this.H;
    // far stars
    for (const s of this.starsFar) {
      const y = (s.y + this.bgOffset * s.s * 0.008) % H;
      ctx.fillStyle = `rgba(157,213,206,${s.a * 0.5})`;
      ctx.fillRect(s.x, y, s.r, s.r);
    }
    // near stars
    for (const s of this.stars) {
      const y = (s.y + this.bgOffset * s.s * 0.02) % H;
      ctx.fillStyle = `rgba(185,222,216,${s.a * 0.42 * (0.65 + 0.35 * Math.sin(this.ambientT * 2 + s.x))})`;
      ctx.fillRect(s.x, y, s.r, s.r);
    }
    // Keep the simulation backdrop quiet; motion and brightness belong to combat.
    for (const sh of this.shapes) {
      sh.rot += sh.spin * dt;
      sh.y += sh.vy * dt;
      if (sh.y > H + sh.r) {
        sh.y = -sh.r;
        sh.x = Math.random() * W;
      }
    }

    // grid
    const cell = 64;
    const off = (this.bgOffset * 0.35) % cell;
    const calm = this.reduceMotion;
    let gridTint = '92,240,194';
    let gridAccent = '126,249,224';
    let gridAlphaMul = 1;
    if (this.waveMode === 'swarm') { gridTint = '74,222,128'; gridAccent = '134,239,172'; gridAlphaMul = 1.3; }
    else if (this.waveMode === 'rush') { gridTint = '248,113,113'; gridAccent = '254,202,202'; gridAlphaMul = 1.15; }
    else if (this.waveMode === 'arsenal') { gridTint = '251,146,60'; gridAccent = '253,186,116'; gridAlphaMul = 1.2; }
    else if (this.waveMode === 'elite') { gridTint = '250,204,21'; gridAccent = '254,240,138'; gridAlphaMul = 1.22; }
    // 网格呼吸：静止画面也有"这块地板通着电"的感觉；reduceMotion 保持恒定亮度。
    const gridA = (calm ? 0.045 : 0.03 + Math.sin(this.ambientT * 0.9) * 0.02) * gridAlphaMul;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${gridTint},${gridA.toFixed(4)})`;
    ctx.beginPath();
    for (let x = -off; x < W + cell; x += cell) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = -off; y < H + cell; y += cell) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    if (!calm) {
      // 交叉点微高亮：一次 fill 收掉全部小方块，避免上百次 fillRect
      ctx.fillStyle = `rgba(${gridAccent},${(gridA * 2.4).toFixed(4)})`;
      ctx.beginPath();
      for (let x = -off; x < W + cell; x += cell) {
        for (let y = -off; y < H + cell; y += cell) {
          ctx.rect(x - 1, y - 1, 2, 2);
        }
      }
      ctx.fill();

      // 水平扫描线：向下滚动的两条淡亮带，只在 high 档开（低档最先砍全屏后处理）
      if (this.scanlinesEnabled) {
        for (let i = 0; i < 2; i++) {
          const y = ((this.ambientT * 120 + i * H * 0.5) % (H + 40)) - 20;
          ctx.fillStyle = `rgba(${gridAccent},${i ? 0.03 : 0.06})`;
          ctx.fillRect(0, y, W, i ? 1 : 2);
        }
      }
    }

    // arena border：双线 + 外侧发光条带
    const pulse = calm ? 0.14 : 0.14 + Math.sin(this.ambientT * 1.2) * 0.025;
    if (!calm) {
      // 四条边各一次 drawImage，光源来自缓存精灵而不是逐帧 shadowBlur
      const strip = this.edgeGlow('#5cf0c2');
      const band = 20 * this.glowScale;
      ctx.globalAlpha = pulse * 1.6;
      ctx.drawImage(strip, 0, 0, 1, 32, 0, 0, W, band);
      ctx.save();
      ctx.translate(0, H);
      ctx.scale(1, -1);
      ctx.drawImage(strip, 0, 0, 1, 32, 0, 0, W, band);
      ctx.restore();
      ctx.save();
      ctx.translate(0, H);
      ctx.rotate(-Math.PI / 2);
      ctx.drawImage(strip, 0, 0, 1, 32, 0, 0, H, band);
      ctx.restore();
      ctx.save();
      ctx.translate(W, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(strip, 0, 0, 1, 32, 0, 0, H, band);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(92,240,194,${pulse})`;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    if (!calm) {
      // 内侧第二条更淡的线，把边框做成"灯管 + 反射"两层
      ctx.strokeStyle = `rgba(199,125,255,${(pulse * 0.55).toFixed(4)})`;
      ctx.strokeRect(10, 10, W - 20, H - 20);
    }
  }

  private drawLaser(ctx: CanvasRenderingContext2D) {
    if (this.weapon.kind !== 'laser' || this.laserPhase === 'idle' || this.hp <= 0) return;
    const s = this.stats;
    const range = this.weapon.range;

    // Charge tell — a thin aiming line so the player can pre-aim with their body.
    if (this.laserPhase === 'charge') {
      const p = 1 - Math.max(0, this.laserTimer) / 0.34;
      ctx.save();
      ctx.strokeStyle = `rgba(167,139,250,${0.25 + p * 0.4})`;
      ctx.lineWidth = 1 + p * 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(this.px, this.py);
      ctx.lineTo(this.px + Math.cos(this.laserAngle) * range, this.py + Math.sin(this.laserAngle) * range);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(196,181,253,${0.4 + p * 0.5})`;
      ctx.beginPath();
      ctx.arc(this.px, this.py, 8 + p * 12, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (this.laserPhase !== 'fire') return;

    const beams = s.laserBeams;
    const spread = beams > 1 ? 0.16 + beams * 0.05 : 0;
    const flicker = 0.86 + Math.sin(this.ambientT * 40) * 0.14;

    ctx.save();
    ctx.lineCap = 'round';
    for (let bi = 0; bi < beams; bi++) {
      const a = this.laserAngle + (beams === 1 ? 0 : (bi / (beams - 1) - 0.5) * spread * 2);
      const ex = this.px + Math.cos(a) * range;
      const ey = this.py + Math.sin(a) * range;

      // Outer glow
      ctx.strokeStyle = `rgba(167,139,250,${0.22 * flicker})`;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(this.px, this.py);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      // Mid beam
      ctx.strokeStyle = `rgba(196,181,253,${0.6 * flicker})`;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(this.px, this.py);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      // White hot core
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * flicker})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(this.px, this.py);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    // Muzzle bloom
    const g = ctx.createRadialGradient(this.px, this.py, 0, this.px, this.py, 34);
    g.addColorStop(0, `rgba(255,255,255,${0.6 * flicker})`);
    g.addColorStop(1, 'rgba(167,139,250,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(this.px, this.py, 34, 0, TAU);
    ctx.fill();

    // Focus stack readout — makes the ramp legible.
    if (s.laserFocus && this.laserFocusStack > 0.02) {
      const pct = this.laserFocusStack / s.laserFocusCap;
      ctx.fillStyle = `rgba(240,171,252,${0.75})`;
      ctx.font = '900 12px "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`灼烧 +${Math.round(this.laserFocusStack * 100)}%`, this.px, this.py - 46);
      ctx.strokeStyle = 'rgba(240,171,252,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.px, this.py, 28, -Math.PI / 2, -Math.PI / 2 + pct * TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBurnTrails(ctx: CanvasRenderingContext2D) {
    for (const b of this.burnTrails) {
      const t = b.life / b.maxLife;
      const pulse = 0.55 + Math.sin(this.ambientT * 11) * 0.2;
      const g = ctx.createRadialGradient(b.x, b.y, b.r * 0.2, b.x, b.y, b.r);
      g.addColorStop(0, `rgba(251,146,60,${0.22 * t * pulse})`);
      g.addColorStop(0.6, `rgba(249,115,22,${0.13 * t * pulse})`);
      g.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(251,146,60,${0.5 * t * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.stroke();
    }
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D) {
    for (const t of this.telegraphs) {
      const p = t.life / t.maxLife;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      if (t.kind === 'line') {
        ctx.fillStyle = `rgba(255,46,99,${0.18 + (1 - p) * 0.25})`;
        ctx.fillRect(0, -t.width / 2, t.length, t.width);
        ctx.strokeStyle = `rgba(255,46,99,${0.6 + (1 - p) * 0.35})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(0, -t.width / 2, t.length, t.width);
      } else if (t.kind === 'sector') {
        ctx.fillStyle = `rgba(244,114,182,${0.15 + (1 - p) * 0.25})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, t.radius, -t.width / 2, t.width / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = `rgba(244,114,182,${0.7 + (1 - p) * 0.3})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawProps(ctx: CanvasRenderingContext2D) {
    // Barrels
    for (const b of this.barrels) {
      ctx.save();
      ctx.translate(b.x, b.y);
      const armedPulse = b.armed ? 0.45 + Math.sin(this.ambientT * 32) * 0.45 : 0;
      // 缓存的 glow 精灵替代 shadowBlur：同样的外扩暖光，省掉每帧模糊
      const bgr = b.r + (b.armed ? 26 : 14) * this.glowScale;
      ctx.drawImage(this.glow(b.armed ? '#facc15' : '#fb923c', bgr), -bgr, -bgr, bgr * 2, bgr * 2);
      ctx.fillStyle = b.flash || (b.armed && armedPulse > 0.65) ? '#ffffff' : (b.armed ? '#facc15' : '#fb923c');
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.font = '900 12px "Rajdhani"';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', 0, 1);
      if (b.armed) {
        ctx.strokeStyle = `rgba(250,204,21,${0.7 + armedPulse * 0.25})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 9 + armedPulse * 4, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Pylons
    for (const p of this.pylons) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const col = p.kind === 'heal' ? '#34d399' : '#60a5fa';
      const pgr = p.r + 14 * this.glowScale;
      ctx.drawImage(this.glow(col, pgr), -pgr, -pgr, pgr * 2, pgr * 2);
      ctx.fillStyle = p.friendly ? '#ffffff' : col;
      this.poly(ctx, p.r, 6);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px "Rajdhani"';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.kind === 'heal' ? '✚' : '🛡️', 0, 1);
      ctx.strokeStyle = p.friendly ? '#7ef9e0' : 'rgba(255,80,110,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 8, 0, TAU);
      ctx.stroke();

      // Render hacking progress circular ring
      if (!p.friendly && p.hackProgress > 0) {
        const pct = p.hackProgress / 1.6;
        ctx.strokeStyle = '#38f8d4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 14, -Math.PI / 2, -Math.PI / 2 + pct * TAU);
        ctx.stroke();

        ctx.fillStyle = 'rgba(56, 248, 212, 0.1)';
        ctx.beginPath();
        ctx.arc(0, 0, 110, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 248, 212, 0.15)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 110, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    ctx.shadowBlur = 0;
  }

  private drawCoreFx(ctx: CanvasRenderingContext2D) {
    // lingering zones
    for (const z of this.zones) {
      const t = z.life / z.maxLife;
      const g = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
      g.addColorStop(0, this.hexA(z.color, 0.22 * t));
      g.addColorStop(1, this.hexA(z.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = this.hexA(z.color, 0.5 * t);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.stroke();
      if (z.color === '#a855f7') {
        const spin = this.reduceMotion ? 0.4 : this.ambientT * 3.2;
        ctx.strokeStyle = this.hexA('#a855f7', 0.8 * t);
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 2; i++) {
          const start = spin + i * Math.PI;
          ctx.beginPath();
          ctx.arc(z.x, z.y, z.r * (0.46 + i * 0.16), start, start + Math.PI * 0.72);
          ctx.stroke();
        }
      }
    }
    // black holes
    for (const s of this.singularities) {
      const p = s.t / s.life;
      const core = 10 + p * 26;
      const g = ctx.createRadialGradient(s.x, s.y, core * 0.4, s.x, s.y, s.r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.25, `rgba(192,132,252,${0.5 - p * 0.15})`);
      g.addColorStop(1, 'rgba(192,132,252,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#05050f';
      ctx.beginPath();
      ctx.arc(s.x, s.y, core, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + p * 0.5})`;
      ctx.lineWidth = 2 + p * 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, core + 4 + p * 8, 0, TAU);
      ctx.stroke();
    }
    // blood field
    if (this.bloodTime > 0) {
      const r = 118 * (this.tier >= 2 ? 1.4 : 1);
      const pulse = 0.5 + Math.sin(this.ambientT * 9) * 0.2;
      const g = ctx.createRadialGradient(this.px, this.py, r * 0.35, this.px, this.py, r);
      g.addColorStop(0, 'rgba(225,29,72,0)');
      g.addColorStop(1, `rgba(225,29,72,${0.3 * pulse})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.px, this.py, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,120,150,${0.6 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.px, this.py, r, 0, TAU);
      ctx.stroke();
    }
    // chrono field tint
    if (this.chronoTime > 0) {
      ctx.fillStyle = `rgba(139,92,246,${0.06 + Math.sin(this.ambientT * 5) * 0.02})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }
    // sniper aim lines
    for (const e of this.enemies) {
      if (e.dead || e.kind !== 'sniper' || e.spawnDelay > 0) continue;
      if (e.fuse > 0 && e.fuse < 0.9) {
        const a = e.phase;
        const alpha = 0.25 + (1 - e.fuse / 0.9) * 0.55;
        ctx.strokeStyle = `rgba(244,114,182,${alpha})`;
        ctx.lineWidth = e.fuse < 0.25 ? 3 : 1.5;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(a) * 900, e.y + Math.sin(a) * 900);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  private drawHazard(ctx: CanvasRenderingContext2D) {
    const h = this.hazard;
    if (!h) return;
    const pulse = 0.5 + Math.sin(h.active * 2) * 0.18;
    // outer glow
    const grad = ctx.createRadialGradient(h.x, h.y, h.r * 0.55, h.x, h.y, h.r * 1.35);
    grad.addColorStop(0, `rgba(255,80,110,${0.08 * pulse})`);
    grad.addColorStop(0.6, `rgba(255,80,110,${0.14 * pulse})`);
    grad.addColorStop(1, 'rgba(255,80,110,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r * 1.35, 0, TAU);
    ctx.fill();
    // inner core
    ctx.fillStyle = `rgba(255,80,110,${0.12 * pulse})`;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.r, 0, TAU);
    ctx.fill();
    // rotating dashed ring
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.active * 0.7);
    ctx.strokeStyle = `rgba(255,209,102,${0.65 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -h.active * 24;
    ctx.beginPath();
    ctx.arc(0, 0, h.r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // warning tick marks
    ctx.strokeStyle = `rgba(255,255,255,${0.18 * pulse})`;
    ctx.lineWidth = 1;
    for (let i=0;i<12;i++){
      const a = (i/12)*TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*(h.r-10), Math.sin(a)*(h.r-10));
      ctx.lineTo(Math.cos(a)*(h.r+6), Math.sin(a)*(h.r+6));
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = `rgba(255,255,255,${0.55 * pulse})`;
    ctx.font = `700 11px "Rajdhani", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('危险禁区', h.x, h.y - h.r - 14);
  }

  private drawDemo(ctx: CanvasRenderingContext2D) {
    for (const d of this.demo) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = 0.55;
      ctx.shadowColor = d.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = d.color;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      if (d.sides === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, d.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
      } else {
        this.poly(ctx, d.r, d.sides);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  private drawPlayer(ctx: CanvasRenderingContext2D) {
    if (this.hp <= 0) return;
    const s = this.stats;

    // overdrive shockwave
    if (this.overActive > 0) {
      const p = 1 - this.overActive / 0.6;
      const r = p * Math.max(this.W, this.H) * 0.8;
      ctx.strokeStyle = `rgba(126,249,224,${(1 - p) * 0.8})`;
      ctx.lineWidth = 16 * (1 - p) + 2;
      ctx.beginPath();
      ctx.arc(this.px, this.py, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.5})`;
      ctx.lineWidth = 6 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(this.px, this.py, r * 0.82, 0, TAU);
      ctx.stroke();
    }

    // under-glow —— 纯装饰的大半径填充，低档减半
    const ur = 66 * this.glowScale;
    const ug = this.cheat
      ? this.radialSprite('ug:cheat', ur, 0, UNDERGLOW_CHEAT_STOPS)
      : this.radialSprite('ug', ur, 0, UNDERGLOW_STOPS);
    ctx.drawImage(ug, this.px - ur, this.py - ur, ur * 2, ur * 2);

    // aura —— 半径就是 aura 的判定范围，不受画质系数影响
    if (s.aura > 0) {
      const radius = 78 + s.aura * 14;
      const a = 0.16 + Math.sin(this.elapsed * 5) * 0.05;
      const sprite = this.radialSprite('aura', radius, 0.4, AURA_STOPS);
      ctx.globalAlpha = a;
      ctx.drawImage(sprite, this.px - radius, this.py - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
    }

    // afterimages
    for (const a of this.afterimages) {
      ctx.globalAlpha = (a.life / 0.32) * a.a;
      ctx.fillStyle = '#7ef9e0';
      ctx.beginPath();
      ctx.arc(a.x, a.y, this.pr * 0.85, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const blink = this.iframe > 0 && Math.floor(this.elapsed * 22) % 2 === 0;
    ctx.save();
    ctx.translate(this.px, this.py);
    ctx.rotate(this.facing);
    ctx.shadowColor = '#7ef9e0';
    ctx.shadowBlur = 22;
    ctx.fillStyle = blink ? '#ffffff' : '#0f2f38';
    ctx.strokeStyle = blink ? '#ffffff' : '#7ef9e0';
    ctx.lineWidth = 3;
    // 推进器尾焰：引擎座后方两条随机长度的短线，每帧闪烁，先画让机体压在上面
    const pr = this.pr;
    if (!blink) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(126,249,224,0.6)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-pr * 0.85, -pr * 0.22);
      ctx.lineTo(-pr * 0.85 - rand(4, 8), -pr * 0.22);
      ctx.moveTo(-pr * 0.85, pr * 0.22);
      ctx.lineTo(-pr * 0.85 - rand(4, 8), pr * 0.22);
      ctx.stroke();
      ctx.shadowBlur = 22;
      ctx.strokeStyle = '#7ef9e0';
      ctx.lineWidth = 3;
    }
    // 机体：尖头 → 外翼 → 腰缩 → 引擎座 → 腰缩 → 外翼，六点路径比三角箭头多一个"机身"的轮廓
    ctx.beginPath();
    ctx.moveTo(pr + 8 - this.recoil, 0);
    ctx.lineTo(-pr * 0.7, -pr * 0.95);
    ctx.lineTo(-pr * 0.4, -pr * 0.4);
    ctx.lineTo(-pr * 0.85, 0);
    ctx.lineTo(-pr * 0.4, pr * 0.4);
    ctx.lineTo(-pr * 0.7, pr * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#e6fffb';
    ctx.beginPath();
    ctx.arc(-1, 0, 5 + Math.sin(this.elapsed * 8) * 0.6, 0, TAU);
    ctx.fill();
    if (this.muzzle > 0) {
      ctx.globalAlpha = this.muzzle;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(this.pr + 14, 0, 12 * this.muzzle, 6 * this.muzzle, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.shadowBlur = 0;

    // orbitals
    if (s.orbit > 0) {
      for (let i = 0; i < s.orbit; i++) {
        const a = this.orbitAngle + (i * TAU) / s.orbit;
        const ox = this.px + Math.cos(a) * 62;
        const oy = this.py + Math.sin(a) * 62;
        const c = this.glow('#a3e635', 14);
        ctx.drawImage(c, ox - 14, oy - 14, 28, 28);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(a * 3);
        ctx.fillStyle = '#d9f99d';
        ctx.fillRect(-7, -2.5, 14, 5);
        ctx.restore();
      }
    }

    if (this.weapon.kind === 'melee') this.drawMeleeWeapon(ctx);

    // Nanite Shield forcefield bubble
    if (this.shieldLayer) {
      ctx.save();
      const pulse = 0.8 + Math.sin(this.elapsed * 6) * 0.15;
      // 环形光晕精灵代替 shadowBlur，脉动用 globalAlpha 表达
      const sr = this.pr + 31;
      ctx.globalAlpha = 0.10 * pulse;
      ctx.drawImage(this.ringGlow('#38f8d4', sr, (this.pr + 16) / sr), this.px - sr, this.py - sr, sr * 2, sr * 2);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(56, 248, 212, ${0.45 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.px, this.py, this.pr + 16, 0, TAU);
      ctx.stroke();
      // Draw small hex lines inside the bubble for high-tech aesthetic
      ctx.strokeStyle = `rgba(56, 248, 212, ${0.15 * pulse})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(this.px + Math.cos(a) * (this.pr + 6), this.py + Math.sin(a) * (this.pr + 6));
        ctx.lineTo(this.px + Math.cos(a) * (this.pr + 16), this.py + Math.sin(a) * (this.pr + 16));
        ctx.stroke();
      }
      ctx.restore();
    }

    // perfect window aura
    if (this.perfectWindow > 0) {
      const p = this.perfectWindow / (0.20 + this.stats.perfect * 0.06 + (this.cheat ? 0.08 : 0));
      const ringR = this.pr + 14 + (1 - p) * 8;
      const wr = ringR + 18;
      ctx.globalAlpha = 0.12 * p;
      ctx.drawImage(this.ringGlow('#a78bfa', wr, ringR / wr), this.px - wr, this.py - wr, wr * 2, wr * 2);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(167,139,250,${0.55 * p})`;
      ctx.lineWidth = 2 + p * 3;
      ctx.beginPath();
      ctx.arc(this.px, this.py, ringR, 0, TAU);
      ctx.stroke();
    }
    // dash ready ring
    if (this.dashCd <= 0) {
      ctx.strokeStyle = `rgba(126,249,224,${0.25 + Math.sin(this.elapsed * 6) * 0.12})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.px, this.py, this.pr + 8, 0, TAU);
      ctx.stroke();
    }
  }

  /**
   * Draw a readable weapon and its motion, not the collision sector.  The broad
   * translucent shape is intentionally avoided: danger sectors belong to
   * enemies, while the player blade is communicated by silhouette and edge.
   */
  private drawMeleeWeapon(ctx: CanvasRenderingContext2D) {
    const s = this.stats;
    const recovering = this.swingProgress > 0;
    const life = clamp(this.swingProgress, 0, 1);
    const travel = recovering ? 1 - life : 0;
    const heavy = recovering && this.swingStep === 2;
    const radius = (82 + s.bulletR * 2.8) * s.meleeReach * (heavy ? 1.2 : 1);
    const baseFacing = this.facing + this.swingAngleOffset;
    const sweep = !recovering
      ? 0.14
      : heavy
        ? -Math.PI * 0.72 + travel * TAU * 1.08
        : this.swingSide * (-1.08 + travel * 2.16);
    const bladeAngle = baseFacing + sweep;
    const hand = this.pr + 4;
    const bladeLength = clamp(radius * 0.7, 54, 104);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Directional after-image: a narrow ribbon with a bright cutting edge.
    if (recovering) {
      ctx.save();
      ctx.translate(this.px, this.py);
      ctx.rotate(baseFacing);
      const arcSpan = heavy ? Math.min(TAU * 0.92, 0.45 + travel * TAU) : 0.64 + travel * 1.5;
      const centre = heavy ? sweep - arcSpan * 0.36 : sweep - this.swingSide * arcSpan * 0.52;
      const start = centre - arcSpan / 2;
      const end = centre + arcSpan / 2;
      const fade = Math.pow(life, 0.72);

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(92,240,194,${0.12 * fade})`;
      ctx.lineWidth = 24 * fade + 3;
      ctx.shadowColor = '#5cf0c2';
      ctx.shadowBlur = 18 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.76, start, end);
      ctx.stroke();

      ctx.strokeStyle = `rgba(206,255,238,${0.76 * fade})`;
      ctx.lineWidth = 2.2 + 3.4 * fade;
      ctx.shadowBlur = 8 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.79, start, end);
      ctx.stroke();

      // A second offset edge makes the slash read as a blade trail, not a wire arc.
      ctx.strokeStyle = `rgba(43,177,163,${0.42 * fade})`;
      ctx.lineWidth = 1.4 + 2 * fade;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.67, start + 0.08, end - 0.08);
      ctx.stroke();
      ctx.restore();
    }

    // The sword remains visible between attacks, giving the weapon a silhouette.
    ctx.translate(this.px, this.py);
    ctx.rotate(bladeAngle);
    ctx.globalCompositeOperation = 'source-over';

    // Compact grip and asymmetric guard.
    ctx.fillStyle = '#081a21';
    ctx.strokeStyle = '#87a9ac';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(hand - 7, -3.4, 15, 6.8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c6a968';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hand + 5, -9);
    ctx.lineTo(hand + 10, 0);
    ctx.lineTo(hand + 5, 9);
    ctx.stroke();

    // Tapered plasma blade with a physical spine and a white cutting edge.
    const root = hand + 9;
    const tip = root + bladeLength;
    const bladeGradient = ctx.createLinearGradient(root, 0, tip, 0);
    bladeGradient.addColorStop(0, '#164f53');
    bladeGradient.addColorStop(0.48, '#31b8a6');
    bladeGradient.addColorStop(1, '#d8fff2');
    ctx.shadowColor = '#5cf0c2';
    ctx.shadowBlur = recovering ? 18 : 9;
    ctx.fillStyle = bladeGradient;
    ctx.beginPath();
    ctx.moveTo(root, -5.5);
    ctx.lineTo(tip - 13, -3.2);
    ctx.lineTo(tip, 0);
    ctx.lineTo(tip - 13, 3.2);
    ctx.lineTo(root, 5.5);
    ctx.lineTo(root + 8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#e8fff7';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(root + 5, -3.4);
    ctx.lineTo(tip - 10, -1.8);
    ctx.lineTo(tip, 0);
    ctx.stroke();
    ctx.restore();
  }

  private drawEnemies(ctx: CanvasRenderingContext2D) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.spawnDelay > 0) {
        const p = 1 - e.spawnDelay / (e.kind === 'boss' ? 1.1 : 0.55);
        ctx.strokeStyle = `rgba(255,80,110,${0.35 + p * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (1.8 - p * 0.8), 0, TAU);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,80,110,${p * 0.25})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * p, 0, TAU);
        ctx.fill();
        continue;
      }
      const flash = e.flash > 0.25 && !this.reduceMotion;
      const wob = 1 + Math.sin(e.wobble) * 0.05;
      // Neon target lock-on reticle
      if (e.id === this.lockOnTargetId) {
        // 光环走缓存精灵（旋转无关），虚线环与卡角保持锐利
        const lr = e.r + 23;
        ctx.globalAlpha = 0.16;
        ctx.drawImage(this.ringGlow('#38f8d4', lr, (e.r + 13) / lr), e.x - lr, e.y - lr, lr * 2, lr * 2);
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(this.ambientT * 2.8);
        ctx.strokeStyle = '#38f8d4';
        ctx.lineWidth = 1.8;
        // Rotating dashed reticle ring
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 13, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        // Four tiny corner bracket markings
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU + Math.PI / 4;
          const r0 = e.r + 8;
          const r1 = e.r + 14;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.stroke();
        }
        ctx.restore();
        ctx.shadowBlur = 0;
      }

      // elite golden aura ring
      if (e.elite) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(this.ambientT * 1.6);
        ctx.strokeStyle = `rgba(255,209,102,${0.55 + Math.sin(this.ambientT * 6) * 0.25})`;
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          const rr = e.r + 8 + (k % 2 ? 5 : 0);
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        ctx.shadowBlur = 0;
      }
      ctx.save();
      ctx.translate(e.x, e.y);
      const isFrozen = e.freeze > 0;
      const isStopped = e.timeStop > 0;
      
      ctx.shadowBlur = 0;
      
      const fill = isFrozen ? '#bae6fd' : isStopped ? '#c4b5fd' : e.color;
      ctx.fillStyle = fill;
      ctx.strokeStyle = flash ? '#ffffff' : isFrozen ? '#38bdf8' : isStopped ? '#a78bfa' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = isFrozen ? 3 : 2;
      
      if (isStopped) ctx.globalAlpha = 0.6;

      // 受击 squash/stretch：命中瞬间横向拉伸、纵向压扁，几帧内回弹；Boss 体积大，幅度压到 40%
      const hs = e.kind === 'boss' ? 1 + (e.hitScale - 1) * 0.4 : e.hitScale;
      ctx.scale(hs, 2 - hs);

      if (this.gfxTier === 'low') this.drawEnemyShapeLow(ctx, e, flash, fill, wob);
      else this.drawEnemyShape(ctx, e, flash, fill, wob);
      ctx.restore();
      ctx.shadowBlur = 0;

      if (e.hp < e.maxHp) {
        const w = e.r * 2.2;
        const bh = e.kind === 'boss' ? 6 : 3;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w, bh);
        ctx.fillStyle = e.kind === 'boss' ? '#ff2e63' : '#ff8fa3';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w * clamp(e.hp / e.maxHp, 0, 1), bh);
      }
      if (e.slow > 0) {
        ctx.strokeStyle = 'rgba(125,211,252,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 5, 0, TAU);
        ctx.stroke();
      }

      // ══════════ 变异词缀可视化 ══════════
      if (e.mutation.length > 0) {
        ctx.font = '900 11px "Rajdhani", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labels: Record<string, [string, string]> = {
          shield: ['盾', '#60a5fa'],
          phase: ['幻', '#c084fc'],
          burn: ['燃', '#fb923c'],
          frenzy: ['狂', '#f87171'],
          guardian: ['护', '#ffd166'],
        };
        let badgeIdx = 0;
        for (const m of e.mutation) {
          const [ch, color] = labels[m] ?? ['?', '#ffffff'];
          const bx = e.x + (badgeIdx - (e.mutation.length - 1) / 2) * 16;
          const by = e.y - e.r - 20;
          ctx.fillStyle = 'rgba(5,5,15,0.75)';
          ctx.beginPath();
          ctx.roundRect(bx - 7, by - 7, 14, 14, 4);
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.fillText(ch, bx, by + 1);
          badgeIdx++;
        }
        // Guardian aura radius visualization
        if (e.mutation.includes('guardian')) {
          ctx.strokeStyle = `rgba(255,209,102,${0.12 + Math.sin(this.ambientT * 3) * 0.05})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 170, 0, TAU);
          ctx.stroke();
        }
      }
      if (e.hp / e.maxHp < 0.18 && this.stats.execution > 0 && e.hp > 0) {
        const pulse = 0.5 + Math.sin(this.elapsed * 8) * 0.5;
        ctx.strokeStyle = `rgba(255,59,130,${0.35 + pulse * 0.4})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 7 + pulse * 3, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,59,130,${0.7 + pulse * 0.3})`;
        ctx.font = `700 10px "Rajdhani"`;
        ctx.textAlign = 'center';
        ctx.fillText('×', e.x, e.y - e.r - 22);
      }
      ctx.globalAlpha = 1;
    }
  }

  private poly(ctx: CanvasRenderingContext2D, r: number, sides: number) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  /**
   * 高/中画质的敌人剪影。调用时 ctx 已 translate 到敌人中心并设好 fill/stroke/shadow。
   * 每种敌人一个独立轮廓 + 一个内部细节，靠形状而非颗色就能分清。
   */
  private drawEnemyShape(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean, fill: string, wob: number) {
    const r = e.r;
    if (e.kind === 'grunt') {
      // 菱形 + 内部 X：最普通的兵，给一个"十字靶"的轮廓
      ctx.rotate(e.wobble * 0.4);
      this.poly(ctx, r * wob, 4);
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.4); ctx.lineTo(r * 0.4, r * 0.4);
      ctx.moveTo(r * 0.4, -r * 0.4); ctx.lineTo(-r * 0.4, r * 0.4);
      ctx.stroke();
    } else if (e.kind === 'runner') {
      // 细长箭矢 + 尾部两条推进线
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.6, 0);
      ctx.lineTo(-r * 0.8, -r * 0.55);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r * 0.8, r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.3); ctx.lineTo(-r * 1.2, -r * 0.3);
      ctx.moveTo(-r * 0.7, r * 0.3); ctx.lineTo(-r * 1.2, r * 0.3);
      ctx.stroke();
    } else if (e.kind === 'shooter') {
      // 五边形 + 朝向玩家的矩形炮管
      ctx.save();
      ctx.rotate(-e.wobble * 0.5);
      this.poly(ctx, r * wob, 5);
      ctx.restore();
      ctx.rotate(Math.atan2(this.py - e.y, this.px - e.x));
      ctx.fillRect(r * 0.55, -2, r * 1.25, 4);
      ctx.strokeRect(r * 0.55, -2, r * 1.25, 4);
    } else if (e.kind === 'tank') {
      // 粗描边六边形 + 十字装甲线
      ctx.rotate(e.wobble * 0.15);
      ctx.lineWidth = 5;
      this.poly(ctx, r * wob, 6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0); ctx.lineTo(r * 0.6, 0);
      ctx.moveTo(0, -r * 0.6); ctx.lineTo(0, r * 0.6);
      ctx.stroke();
    } else if (e.kind === 'splitter') {
      // 两个半重叠圆 + 中间裂纹，预告"会分裂"
      ctx.rotate(e.wobble * 0.5);
      ctx.beginPath();
      ctx.arc(-r * 0.3, 0, r * 0.65, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.3, 0, r * 0.65, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = flash ? '#ffffff' : '#1a2e05';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6); ctx.lineTo(-r * 0.15, -r * 0.15); ctx.lineTo(r * 0.12, r * 0.12); ctx.lineTo(0, r * 0.6);
      ctx.stroke();
    } else if (e.kind === 'shielder') {
      // 盾牌轮廓：面向玩家的一侧宽、背面收窄，前方保留护盾弧
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(r * 0.6, -r * 0.8);
      ctx.lineTo(r * 0.6, r * 0.8);
      ctx.lineTo(-r * 0.2, r * 0.6);
      ctx.lineTo(-r * 0.9, 0);
      ctx.lineTo(-r * 0.2, -r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = flash ? '#ffffff' : '#bfdbfe';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(191,219,254,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 12, -1.05, 1.05);
      ctx.stroke();
    } else if (e.kind === 'sniper') {
      // 圆环 + 十字线 + 中心点：一个活的十字靶，朝向射线方向
      ctx.rotate(e.phase || e.angle);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 0.4, 0); ctx.lineTo(r * 1.2, 0);
      ctx.moveTo(-r * 0.4, 0); ctx.lineTo(-r * 1.2, 0);
      ctx.moveTo(0, r * 0.4); ctx.lineTo(0, r * 1.2);
      ctx.moveTo(0, -r * 0.4); ctx.lineTo(0, -r * 1.2);
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : '#fff1f7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'healer') {
      // 加号 + 脉动环
      ctx.rotate(-e.wobble * 0.35);
      const t = r * 0.32;
      ctx.fillRect(-t, -r, t * 2, r * 2);
      ctx.fillRect(-r, -t, r * 2, t * 2);
      ctx.strokeRect(-t, -r, t * 2, r * 2);
      ctx.strokeRect(-r, -t, r * 2, t * 2);
      ctx.strokeStyle = `rgba(52,211,153,${0.4 + Math.sin(this.ambientT * 4) * 0.25})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, TAU);
      ctx.stroke();
    } else if (e.kind === 'bomber') {
      // 圆 + 顶部引信；引信点燃后闪白帧加六条星形辐射线
      const lit = e.fuse >= 0;
      const blinkOn = lit && Math.floor(e.fuse * 14) % 2 === 0;
      ctx.fillStyle = lit ? (blinkOn ? '#ffffff' : e.color) : fill;
      const br = r * (lit ? 1.15 + Math.sin(e.fuse * 30) * 0.12 : wob);
      ctx.beginPath();
      ctx.arc(0, 0, br, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -br - 4); ctx.lineTo(0, -br - 12);
      ctx.stroke();
      if (blinkOn) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + e.fuse * 6;
          ctx.moveTo(Math.cos(a) * br * 1.1, Math.sin(a) * br * 1.1);
          ctx.lineTo(Math.cos(a) * br * 1.6, Math.sin(a) * br * 1.6);
        }
        ctx.stroke();
      }
    } else if (e.kind === 'charger') {
      // 三角体 + 前部两条牛角弧；蓄力时朝锁定方向闪烁，冲刺时拉长
      const winding = e.stage === 2;
      const dashing = e.stage === 3;
      ctx.rotate(winding || dashing ? e.phase : e.angle);
      if (winding) ctx.fillStyle = Math.floor(e.fuse * 12) % 2 === 0 ? '#ffffff' : fill;
      const stretch = dashing ? 1.5 : winding ? 1.25 : 1.1;
      ctx.beginPath();
      ctx.moveTo(r * stretch, 0);
      ctx.lineTo(-r * 0.7, -r * 0.8);
      ctx.lineTo(-r * 0.7, r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r * 0.25, -r * 0.7, r * 0.45, Math.PI * 0.95, Math.PI * 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.25, r * 0.7, r * 0.45, Math.PI * 0.35, Math.PI * 1.05);
      ctx.stroke();
    } else if (e.kind === 'nest') {
      // 六边巢体 + 两个反向不同速的弧环，孵化临近时内核搏动
      ctx.rotate(e.wobble * 0.12);
      this.poly(ctx, r * wob, 6);
      const pulse = e.fireTimer < 0.8 ? 0.5 + Math.sin(this.ambientT * 18) * 0.12 : 0.42;
      ctx.fillStyle = flash ? '#ffffff' : '#083344';
      this.poly(ctx, r * pulse, 6);
      ctx.strokeStyle = flash ? '#ffffff' : '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, this.ambientT * 1.4, this.ambientT * 1.4 + Math.PI * 1.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, -this.ambientT * 3.2, -this.ambientT * 3.2 + Math.PI * 0.9);
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'boss') {
      // 外层旋转八角 + 中层反转六边核 + 内核脉动圆 + 4 颗卫星
      ctx.save();
      ctx.rotate(e.phase * 0.6);
      this.poly(ctx, r * 1.3 * wob, 8);
      ctx.restore();
      ctx.save();
      ctx.rotate(-e.phase * 0.8);
      ctx.fillStyle = flash ? '#ffffff' : '#2b0316';
      this.poly(ctx, r * 0.72, 6);
      ctx.restore();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.2 + Math.sin(this.ambientT * 6) * 0.035), 0, TAU);
      ctx.fill();
      ctx.rotate(e.phase * 2);
      ctx.fillStyle = flash ? '#ffffff' : '#ff8fa3';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(Math.cos(k * Math.PI / 2) * r * 1.02, Math.sin(k * Math.PI / 2) * r * 1.02, r * 0.13, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  /** 低画质保留的简化剪影（改动前的原版造型），路径指令更少 */
  private drawEnemyShapeLow(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean, fill: string, wob: number) {
    if (e.kind === 'grunt') {
      ctx.rotate(e.wobble * 0.4);
      this.poly(ctx, e.r * wob, 3);
    } else if (e.kind === 'runner') {
      ctx.rotate(e.angle);
      ctx.beginPath();
      ctx.moveTo(e.r * 1.3, 0);
      ctx.lineTo(-e.r, -e.r * 0.8);
      ctx.lineTo(-e.r * 0.4, 0);
      ctx.lineTo(-e.r, e.r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'shooter') {
      ctx.rotate(-e.wobble * 0.5);
      this.poly(ctx, e.r * wob, 5);
    } else if (e.kind === 'tank') {
      ctx.rotate(e.wobble * 0.15);
      ctx.beginPath();
      ctx.roundRect(-e.r, -e.r, e.r * 2, e.r * 2, 6);
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'splitter') {
      ctx.rotate(e.wobble * 0.5);
      this.poly(ctx, e.r * wob, 4);
      ctx.fillStyle = flash ? '#ffffff' : '#1a2e05';
      this.poly(ctx, e.r * 0.42, 4);
    } else if (e.kind === 'shielder') {
      ctx.rotate(e.angle);
      // body
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.82, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // shield arc on the facing side
      ctx.strokeStyle = flash ? '#ffffff' : '#bfdbfe';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 7, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(191,219,254,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 12, -1.05, 1.05);
      ctx.stroke();
    } else if (e.kind === 'sniper') {
      ctx.rotate(e.phase || e.angle);
      ctx.beginPath();
      ctx.moveTo(e.r * 1.5, 0);
      ctx.lineTo(-e.r * 0.7, -e.r * 0.85);
      ctx.lineTo(-e.r * 0.7, e.r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'healer') {
      ctx.rotate(-e.wobble * 0.35);
      this.poly(ctx, e.r * wob, 3);
      ctx.strokeStyle = `rgba(52,211,153,${0.4 + Math.sin(this.ambientT * 4) * 0.25})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 9, 0, TAU);
      ctx.stroke();
    } else if (e.kind === 'bomber') {
      const f = e.fuse >= 0 ? (Math.floor(e.fuse * 14) % 2 === 0 ? '#ffffff' : e.color) : fill;
      ctx.fillStyle = f;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * (e.fuse >= 0 ? 1.15 + Math.sin(e.fuse * 30) * 0.12 : wob), 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'charger') {
      // 冲锋者：弹头形，蓄力时朝锁定方向闪烁，冲刺时拉长
      const winding = e.stage === 2;
      const dashing = e.stage === 3;
      ctx.rotate(winding || dashing ? e.phase : e.angle);
      if (winding) ctx.fillStyle = Math.floor(e.fuse * 12) % 2 === 0 ? '#ffffff' : fill;
      const stretch = dashing ? 1.5 : winding ? 1.25 : 1.1;
      ctx.beginPath();
      ctx.moveTo(e.r * stretch, 0);
      ctx.lineTo(-e.r * 0.7, -e.r * 0.9);
      ctx.lineTo(-e.r * 0.35, 0);
      ctx.lineTo(-e.r * 0.7, e.r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'nest') {
      // 孵化巢：六边巢体，孵化临近时内核搏动
      ctx.rotate(e.wobble * 0.12);
      this.poly(ctx, e.r * wob, 6);
      const pulse = e.fireTimer < 0.8 ? 0.5 + Math.sin(this.ambientT * 18) * 0.12 : 0.42;
      ctx.fillStyle = flash ? '#ffffff' : '#083344';
      this.poly(ctx, e.r * pulse, 6);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.16, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'boss') {
      ctx.rotate(e.phase * 0.6);
      this.poly(ctx, e.r * wob, 6);
      ctx.rotate(-e.phase * 1.4);
      ctx.fillStyle = flash ? '#ffffff' : '#2b0316';
      this.poly(ctx, e.r * 0.55, 6);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.2, 0, TAU);
      ctx.fill();
    }
  }

  private drawBullets(ctx: CanvasRenderingContext2D) {
    ctx.lineCap = 'round';
    for (const b of this.bullets) {
      // 环形缓冲读取轨迹：从最旧点画到最新点，再连到弹头
      if (b.trailLen > 1) {
        ctx.strokeStyle = b.trailColor ? this.hexA(b.trailColor, 0.5) : b.crit ? 'rgba(255,224,102,0.5)' : 'rgba(126,249,224,0.5)';
        ctx.lineWidth = b.r * 1.6;
        ctx.beginPath();
        const start = (b.trailHead - b.trailLen + TRAIL_LEN * 2) % TRAIL_LEN;
        for (let k = 0; k < b.trailLen; k++) {
          const p = b.trail[(start + k) % TRAIL_LEN];
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // 精灵半径收紧：glow 1.8x + 实心 1.2x，弹头是一个有边的亮点而不是一团雾
      const gr = b.r * 1.8;
      const bulletColor = b.trailColor ?? (b.crit ? '#ffe066' : '#7ef9e0');
      const c = this.glow(bulletColor, gr);
      ctx.drawImage(c, b.x - gr, b.y - gr, gr * 2, gr * 2);
      ctx.fillStyle = b.trailColor ?? (b.crit ? '#fff4c2' : '#dffff8');
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.2, 0, TAU);
      ctx.fill();
    }
  }

  private drawEnemyBullets(ctx: CanvasRenderingContext2D) {
    ctx.lineWidth = 1;
    for (const b of this.ebullets) {
      const gr = b.r * 1.5;
      const c = this.glow(b.color, gr);
      ctx.drawImage(c, b.x - gr, b.y - gr, gr * 2, gr * 2);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      // 1px 描边环：敌弹在亮色粒子上也有硬边，可读性不靠 glow 撑
      ctx.strokeStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 1.5, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.42, 0, TAU);
      ctx.fill();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D) {
    for (const p of this.pickups) {
      const blink = p.life < 3 && Math.floor(p.life * 8) % 2 === 0;
      if (blink) continue;
      if (p.kind === 'gem') {
        const c = this.glow('#ffd166', 13);
        ctx.drawImage(c, p.x - 13, p.y - 13, 26, 26);
      } else {
        const c = this.glow('#4ade80', 15);
        ctx.drawImage(c, p.x - 15, p.y - 15, 30, 30);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(this.elapsed * 3);
      if (p.kind === 'gem') {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(-3, -9, 6, 18);
        ctx.fillRect(-9, -3, 18, 6);
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, layer: 'under' | 'over') {
    // over 层整体走 additive：霓虹粒子互相叠加才会"发亮"而不是互相遮挡。
    // reduceMotion 下跳过，避免高对比度的亮斑闪烁。
    const additive = layer === 'over' && !this.reduceMotion;
    if (additive) ctx.globalCompositeOperation = 'lighter';
    // additive 层的 alpha 上限：密集粒子叠加到纯白后就分不清弹幕，压到 0.7 留出余量
    const aCap = additive ? 0.7 : 1;
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      if (p.kind === 'ring') {
        if (layer !== 'under') continue;
        const r = p.size * (1.6 - t * 1.1);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = t * 0.7;
        ctx.lineWidth = 3 * t + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }
      if (layer !== 'over') continue;
      if (p.kind === 'shockwave') {
        // 扩散进度 0 → 1：环变大、描边变粗、alpha 二次衰减。不用 shadowBlur。
        const prog = 1 - t;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = Math.min(aCap, t * t * 0.8);
        ctx.lineWidth = 1 + prog * 3.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.22 + prog * 1.2), 0, TAU);
        ctx.stroke();
        continue;
      }
      ctx.globalAlpha = clamp(t, 0, aCap);
      ctx.fillStyle = p.color;
      if (p.kind === 'impact') {
        // 沿速度方向拉伸的亮条，越快拉得越长
        const sp = Math.hypot(p.vx, p.vy);
        const len = clamp(sp * 0.022, 2.5, 15);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-len, -p.size * 0.3, len * 2, p.size * 0.6);
        ctx.restore();
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        ctx.restore();
      } else if (p.kind === 'smoke') {
        ctx.globalAlpha = t * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (2 - t), 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t + 0.4, 0, TAU);
        ctx.fill();
      }
    }
    if (additive) ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawLightningArcs(ctx: CanvasRenderingContext2D) {
    if (!this.lightningArcs.length) return;
    ctx.save();
    if (!this.reduceMotion) ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const arc of this.lightningArcs) {
      const alpha = clamp(arc.life / 0.14, 0, 1);
      const dx = arc.x2 - arc.x1;
      const dy = arc.y2 - arc.y1;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      const segments = this.reduceMotion ? 1 : 3;
      ctx.strokeStyle = `rgba(253,224,71,${(alpha * (this.reduceMotion ? 0.55 : 0.95)).toFixed(3)})`;
      ctx.lineWidth = this.reduceMotion ? 1.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const jitter = rand(-14, 14);
        ctx.lineTo(arc.x1 + dx * t + px * jitter, arc.y1 + dy * t + py * jitter);
      }
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTexts(ctx: CanvasRenderingContext2D) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 顿帧期把数字再放大一点并悬停，让"这一下打得很重"读得出来
    const stopBoost = this.hitStop > 0 && !this.reduceMotion ? 1.1 : 1;
    for (const t of this.texts) {
      const a = clamp(t.life * 2, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `800 ${t.size}px "Rajdhani", system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.fillStyle = t.color;
      // spawn pop：出生后 0.12s 内从 1.3 收到 1.0
      const age = t.maxLife - t.life;
      const pop = (age < 0.12 ? 1.3 - 0.3 * (age / 0.12) : 1) * stopBoost;
      if (pop > 1.001) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.scale(pop, pop);
        ctx.strokeText(t.text, 0, 0);
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      } else {
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillText(t.text, t.x, t.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawHudCanvas(ctx: CanvasRenderingContext2D) {
    if (this.hp <= 0) return;
    const ratio = clamp(this.hp / this.maxHp, 0, 1);
    const w = 58;
    const h = 4;
    const x = this.px - w / 2;
    const y = this.py + this.pr + 13;
    ctx.fillStyle = 'rgba(4,13,18,0.72)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = ratio > 0.35 ? '#5cf0c2' : '#ff6b65';
    ctx.fillRect(x, y, w * ratio, h);
  }

  private drawJoystick(ctx: CanvasRenderingContext2D) {
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#5cf0c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.joyOrigin.x, this.joyOrigin.y, 58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(92,240,194,0.3)';
    ctx.beginPath();
    ctx.arc(this.joyPos.x, this.joyPos.y, 24, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
