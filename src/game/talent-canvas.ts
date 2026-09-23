import { TALENT_RING_STEP, TALENT_ROOT_ID, canUnlock, talentCost, type TalentNode } from './talent-graph';
import type { WeaponKind } from './weapons';
import { drawUpgradeIcon } from './icons';

const NODE_R = { minor: 17, major: 22, keystone: 29 };
const COLORS: Record<WeaponKind, string> = { melee: '#34d399', shotgun: '#fb923c', rifle: '#38bdf8', laser: '#a78bfa' };

export class TalentRenderer {
  private ctx: CanvasRenderingContext2D;
  private pos = new Map<string, { x: number; y: number }>();
  private unlocked = new Set<string>();
  private points = 0;
  private selected: string | null = null;
  private hover: string | null = null;
  private raf = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private fit = 1;
  private zoom = 1;
  private offX = 0;
  private offY = 0;
  private pointer: { id: number; x: number; y: number; moved: boolean; distance: number } | null = null;
  private bursts: { id: string; at: number }[] = [];
  private primed = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private nodes: TalentNode[],
    private onNodeClick: (id: string) => void,
    private weapon: WeaponKind,
    private reduceMotion = false,
  ) {
    this.ctx = canvas.getContext('2d')!;
    for (const n of nodes) this.pos.set(n.id, { x: Math.cos(n.angle) * n.ring * TALENT_RING_STEP, y: Math.sin(n.angle) * n.ring * TALENT_RING_STEP });
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.resize();
  }

  private invalidate() {
    if (!this.raf && this.w > 1 && this.h > 1) this.raf = requestAnimationFrame(this.loop);
  }

  setUnlocked(ids: Set<string>) {
    if (this.primed && !this.reduceMotion) {
      for (const id of ids) if (!this.unlocked.has(id)) this.bursts.push({ id, at: performance.now() });
    }
    this.primed = true;
    this.unlocked = new Set(ids);
    this.invalidate();
  }

  setSelected(id: string | null) { if (this.selected !== id) { this.selected = id; this.invalidate(); } }
  setPoints(points: number) { if (this.points !== points) { this.points = points; this.invalidate(); } }
  resetView() { this.zoom = 1; this.offX = 0; this.offY = 0; this.invalidate(); }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.fit = Math.min(this.w / 1040, this.h / 1160);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.invalidate();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  private get k() { return this.fit * this.zoom; }
  private radius(node: TalentNode) { return Math.max(NODE_R[node.tier], (node.tier === 'minor' ? 10 : node.tier === 'keystone' ? 17 : 13) / this.k); }

  private hitTest(x: number, y: number) {
    const rect = this.canvas.getBoundingClientRect();
    const px = (x - rect.left - this.w / 2 - this.offX) / this.k;
    const py = (y - rect.top - this.h / 2 - this.offY) / this.k;
    return this.nodes.find(node => {
      const p = this.pos.get(node.id)!;
      return Math.hypot(px - p.x, py - p.y) <= this.radius(node) + 4 / this.k;
    })?.id ?? null;
  }

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, distance: 0 };
  };
  private onMove = (e: PointerEvent) => {
    if (this.pointer) {
      const dx = e.clientX - this.pointer.x;
      const dy = e.clientY - this.pointer.y;
      this.pointer.distance += Math.hypot(dx, dy);
      if (this.pointer.distance > 5) this.pointer.moved = true;
      if (this.pointer.moved) { this.offX += dx; this.offY += dy; }
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    } else {
      const hover = this.hitTest(e.clientX, e.clientY);
      if (hover === this.hover) return;
      this.hover = hover;
      this.canvas.style.cursor = this.hover ? 'pointer' : 'grab';
    }
    this.invalidate();
  };
  private onUp = (e: PointerEvent) => {
    if (!this.pointer || e.pointerId !== this.pointer.id) return;
    const moved = this.pointer.moved;
    this.onCancel();
    if (!moved) {
      const id = this.hitTest(e.clientX, e.clientY);
      if (id) this.onNodeClick(id);
    }
  };
  private onCancel = () => {
    if (this.pointer && this.canvas.hasPointerCapture(this.pointer.id)) this.canvas.releasePointerCapture(this.pointer.id);
    this.pointer = null;
  };
  private onLeave = () => { if (this.hover) { this.hover = null; this.invalidate(); } };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoom = Math.max(0.75, Math.min(2.5, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
    this.invalidate();
  };
  private loop = () => {
    this.raf = 0;
    if (this.w <= 1 || this.h <= 1) return;
    this.render();
    if (this.bursts.length) this.invalidate();
  };

  render() {
    const c = this.ctx;
    const accent = COLORS[this.weapon];
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.fillStyle = '#0b1019';
    c.fillRect(0, 0, this.w, this.h);
    c.fillStyle = '#202a39';
    for (let x = 16; x < this.w; x += 26) for (let y = 16; y < this.h; y += 26) c.fillRect(x, y, 1, 1);
    c.save();
    c.translate(this.w / 2 + this.offX, this.h / 2 + this.offY);
    c.scale(this.k, this.k);
    c.strokeStyle = '#202b3b';
    c.lineWidth = 1 / this.k;
    c.setLineDash([2 / this.k, 6 / this.k]);
    for (const r of [1.25, 2.5, 3.5, 4.5]) {
      c.beginPath(); c.arc(0, 0, r * TALENT_RING_STEP, 0, Math.PI * 2); c.stroke();
    }
    c.setLineDash([]);
    for (const node of this.nodes) {
      const b = this.pos.get(node.id)!;
      for (const id of [...node.requires, ...(node.anyOf ?? [])]) {
        let a = this.pos.get(id);
        if (!a) continue;
        if (node.anyOf && this.selected !== node.id && this.hover !== node.id && !this.unlocked.has(id)) continue;
        if (id === TALENT_ROOT_ID && node.ring > 2) a = { x: Math.cos(node.angle) * 180, y: Math.sin(node.angle) * 180 };
        const ready = canUnlock(node.id, this.unlocked, this.weapon);
        c.strokeStyle = this.unlocked.has(node.id) ? accent : ready ? '#69798d' : '#2d394b';
        c.lineWidth = (this.selected === node.id ? 2 : 1) / this.k;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
    for (const node of this.nodes) {
      const p = this.pos.get(node.id)!;
      const active = this.unlocked.has(node.id);
      const ready = canUnlock(node.id, this.unlocked, this.weapon);
      const focus = node.id === this.selected || node.id === this.hover;
      const affordable = ready && this.points >= talentCost(node);
      const color = node.weaponAffinity ? accent : '#cbd5e1';
      const r = this.radius(node);
      c.fillStyle = active ? color : '#101925';
      c.strokeStyle = focus ? '#ffffff' : active || affordable ? color : '#44536a';
      c.lineWidth = (focus ? 2 : 1.2) / this.k;
      c.beginPath();
      if (node.tier === 'keystone') {
        for (let i = 0; i < 6; i++) {
          const angle = -Math.PI / 2 + i * Math.PI / 3;
          const x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
          if (i) c.lineTo(x, y); else c.moveTo(x, y);
        }
        c.closePath();
      } else { c.arc(p.x, p.y, r, 0, Math.PI * 2); }
      c.fill(); c.stroke();
      drawUpgradeIcon(c, node.id, p.x, p.y, r * 1.2, active ? '#0b1019' : ready || focus ? color : '#8b9cb2');
      if (node.ring >= 2.5 || focus || node.id === TALENT_ROOT_ID) {
        c.font = `${focus ? 600 : 400} ${11 / this.k}px "Microsoft YaHei UI", sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'top';
        c.fillStyle = focus || active ? '#f1f5f9' : '#9aaabd';
        c.fillText(node.name, p.x, p.y + r + 6 / this.k);
      }
      if (affordable && !active) {
        c.fillStyle = accent;
        c.beginPath(); c.arc(p.x + r * 0.8, p.y - r * 0.8, 3 / this.k, 0, Math.PI * 2); c.fill();
      }
    }
    const now = performance.now();
    this.bursts = this.bursts.filter(b => now - b.at < 450);
    for (const burst of this.bursts) {
      const p = this.pos.get(burst.id);
      if (!p) continue;
      const age = (now - burst.at) / 450;
      c.globalAlpha = 1 - age;
      c.strokeStyle = accent; c.lineWidth = 2 / this.k;
      c.beginPath(); c.arc(p.x, p.y, (18 + age * 25) / this.k, 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = 1;
    c.restore();
  }
}
