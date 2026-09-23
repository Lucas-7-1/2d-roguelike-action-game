/** 网格 cell 边长（px） */
const CELL = 96;
/**
 * 查询半径安全余量：网格在每帧 update 开始时重建，
 * 而查询发生在实体移动之后，外扩一段距离覆盖一帧内的位移。
 */
const PAD = 32;

interface Circle {
  x: number;
  y: number;
  r: number;
}

/**
 * 均匀网格空间索引。每帧 rebuild(items) 重建；
 * queryCircle 返回内部复用的候选数组（含相邻 cell，不做精确距离判定，
 * 由调用方自行判距）。注意：返回的数组在下一次 queryCircle 时会被覆写，
 * 迭代期间不得嵌套发起新查询。
 */
export class SpatialGrid<T extends Circle> {
  private buckets = new Map<number, T[]>();
  private results: T[] = [];
  /** 当前已插入实体的最大半径，查询时外扩以保证候选完整 */
  private maxR = 0;

  private key(cx: number, cy: number) {
    return (cx + 512) * 2048 + (cy + 512);
  }

  clear() {
    for (const b of this.buckets.values()) b.length = 0;
    this.maxR = 0;
  }

  insert(item: T) {
    const cx = Math.floor(item.x / CELL);
    const cy = Math.floor(item.y / CELL);
    const k = this.key(cx, cy);
    let bucket = this.buckets.get(k);
    if (!bucket) {
      bucket = [];
      this.buckets.set(k, bucket);
    }
    bucket.push(item);
    if (item.r > this.maxR) this.maxR = item.r;
  }

  rebuild(items: T[]) {
    this.clear();
    const n = items.length;
    for (let i = 0; i < n; i++) this.insert(items[i]);
  }

  /** 返回圆形范围内的候选实体（超集）。内部数组复用，勿持有引用跨查询使用。 */
  queryCircle(x: number, y: number, r: number): T[] {
    const out = this.results;
    out.length = 0;
    const rr = r + this.maxR + PAD;
    const x0 = Math.floor((x - rr) / CELL);
    const x1 = Math.floor((x + rr) / CELL);
    const y0 = Math.floor((y - rr) / CELL);
    const y1 = Math.floor((y + rr) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const bucket = this.buckets.get(this.key(cx, cy));
        if (!bucket) continue;
        const n = bucket.length;
        for (let i = 0; i < n; i++) out.push(bucket[i]);
      }
    }
    return out;
  }
}
