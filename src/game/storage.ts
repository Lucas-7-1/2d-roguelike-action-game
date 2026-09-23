export interface ScoreEntry {
  score: number;
  wave: number;
  time: number;
  date: number;
}

const KEY = 'neon-rogue-scores-v1';

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScoreEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => typeof e?.score === 'number')
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function saveScore(entry: ScoreEntry): ScoreEntry[] {
  const list = [...loadScores(), entry].sort((a, b) => b.score - a.score).slice(0, 8);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

/** 局外成长档案：跨局累计的战绩，用于永久加成与档案展示 */
export interface MetaData {
  totalKills: number;
  totalClears: number;
  bestWave: number;
  runs: number;
  /** 已解锁角色 id；初始四人恒在列表中 */
  unlockedCharacters: string[];
}

const META_KEY = 'neon-rogue-meta-v1';

/** 初始解锁的四名角色，与 characters.ts 的 DEFAULT_CHARACTERS 一致 */
const BASE_CHARACTERS = ['blade', 'fortress', 'ranger', 'arsenal'];

const DEFAULT_META: MetaData = { totalKills: 0, totalClears: 0, bestWave: 0, runs: 0, unlockedCharacters: BASE_CHARACTERS };

export function loadMeta(): MetaData {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ...DEFAULT_META, unlockedCharacters: [...BASE_CHARACTERS] };
    const parsed = JSON.parse(raw) as Partial<MetaData>;
    // 老存档没有 unlockedCharacters 字段，补上初始四人；同时过滤掉非字符串脏数据
    const saved = Array.isArray(parsed?.unlockedCharacters)
      ? parsed.unlockedCharacters.filter((id): id is string => typeof id === 'string')
      : [];
    return {
      totalKills: typeof parsed?.totalKills === 'number' ? parsed.totalKills : 0,
      totalClears: typeof parsed?.totalClears === 'number' ? parsed.totalClears : 0,
      bestWave: typeof parsed?.bestWave === 'number' ? parsed.bestWave : 0,
      runs: typeof parsed?.runs === 'number' ? parsed.runs : 0,
      unlockedCharacters: [...new Set([...BASE_CHARACTERS, ...saved])],
    };
  } catch {
    return { ...DEFAULT_META, unlockedCharacters: [...BASE_CHARACTERS] };
  }
}

export function saveMeta(m: MetaData) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* ignore */
  }
}

/** 里程碑加成：engine 开局与档案 UI 共用同一份阈值，避免双份逻辑 */
export function metaPerks(m: MetaData): { bonusHp: number; bonusGold: number } {
  const mk = m.totalKills;
  const bonusHp = mk >= 5000 ? 12 : mk >= 2000 ? 8 : mk >= 500 ? 4 : 0;
  const bonusGold = m.totalClears >= 1 ? 25 : 0;
  return { bonusHp, bonusGold };
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
