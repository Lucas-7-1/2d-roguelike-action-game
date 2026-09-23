import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let server, graph, feel, icons, upgrades, Game, TalentRenderer;
before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  [graph, feel, icons, upgrades, { Game }, { TalentRenderer }] = await Promise.all([
    server.ssrLoadModule('/src/game/talent-graph.ts'), server.ssrLoadModule('/src/game/feel.ts'),
    server.ssrLoadModule('/src/game/icons.ts'), server.ssrLoadModule('/src/game/upgrades.ts'),
    server.ssrLoadModule('/src/game/engine.ts'), server.ssrLoadModule('/src/game/talent-canvas.ts'),
  ]);
});
after(async () => { await server?.close(); });

for (const weapon of ['melee', 'shotgun', 'rifle', 'laser']) {
  test(`${weapon}: only compatible, reachable nodes remain`, () => {
    const nodes = graph.getTalentNodes(weapon);
    assert.ok(nodes.length <= 30);
    assert.equal(new Set(nodes.map(n => n.id)).size, nodes.length);
    const unlocked = new Set([graph.TALENT_ROOT_ID]);
    for (const node of nodes) assert.ok(graph.supportsWeapon(node, weapon));
    for (let i = 0; i < nodes.length; i++) {
      for (const node of nodes) if (graph.canUnlock(node.id, unlocked, weapon)) unlocked.add(node.id);
    }
    assert.equal(unlocked.size, nodes.length);
    for (const node of graph.TALENT_NODES) {
      if (!graph.supportsWeapon(node, weapon)) assert.equal(graph.canUnlock(node.id, unlocked, weapon), false);
    }
  });

  test(`${weapon}: all routes require sequential stages and keystones cost two`, () => {
    for (const route of graph.WEAPON_ROUTES[weapon]) {
      const unlocked = new Set([graph.TALENT_ROOT_ID]);
      assert.equal(graph.canUnlock(route[0], unlocked, weapon), true);
      assert.equal(graph.canUnlock(route[1], unlocked, weapon), false);
      unlocked.add(route[0]);
      assert.equal(graph.canUnlock(route[2], unlocked, weapon), false);
      unlocked.add(route[1]);
      assert.equal(graph.canUnlock(route[2], unlocked, weapon), true);
      assert.equal(graph.canUnlock(graph.WEAPON_KEYSTONES[weapon], unlocked, weapon), false);
      unlocked.add(route[2]);
      assert.equal(graph.canUnlock(graph.WEAPON_KEYSTONES[weapon], unlocked, weapon), true);
    }
    assert.equal(graph.talentCost(graph.TALENT_MAP[graph.WEAPON_KEYSTONES[weapon]]), 2);
    assert.equal(graph.talentCost(graph.TALENT_MAP.hp), 1);
  });
}

function fixture(weapon = 'rifle') {
  return Object.assign(Object.create(Game.prototype), {
    state: 'talent', weapon: { kind: weapon }, levels: {},
    unlockedTalents: new Set(['t_origin']), talentPoints: 4,
    stats: { damage: 10, fireRate: 4.8, bulletSpeed: 600, speed: 250, crit: 0, pierce: 0 },
    core: { effectTypes: [] }, synergy: 'neutral', activeSynergies: new Set(),
    dmgStacks: 0, rateStacks: 0, maxHp: 100, hp: 100, gold: 100, flash: 0,
    shake: 0, shakeEnabled: true, reduceMotion: false, hitStop: 0, impactCooldown: 0, timeScale: 1,
    shopOffers: [], cb: { onTalent() {}, onUpgrades() {}, onState() {} }, hud: {},
    addText() {}, addParticle() {}, requestFrame() {},
  });
}

test('invalid and off-weapon unlocks do not spend points or grant hidden compensation', () => {
  const g = fixture();
  for (const id of ['missing', 'path_prism', 'rate_deepen2', 't_key_rifle']) g.unlockTalent(id);
  g.applyUpgradeEffect('path_prism');
  assert.equal(g.talentPoints, 4);
  assert.equal(g.hp, 100);
  assert.equal(g.stats.speed, 250);
  assert.deepEqual(g.levels, {});
});

test('shop purchase and star unlock share one ownership record', () => {
  const g = fixture();
  g.shopOffers = [{ id: 'skill:path_rate', cost: 30 }];
  g.buyShop('skill:path_rate');
  assert.equal(g.gold, 70);
  assert.ok(g.getUnlockedTalents().has('path_rate'));
  assert.equal(g.levels.path_rate, 1);
  assert.equal(g.stats.fireRate, 4.8 * 1.3);
  g.unlockTalent('path_rate');
  g.buyShop('skill:path_rate');
  assert.equal(g.talentPoints, 4);
  assert.equal(g.gold, 70);
  assert.equal(g.levels.path_rate, 1);
  assert.equal(g.isUpgradeLegal(upgrades.UPGRADE_MAP.rate_deepen2), false);
  assert.equal(g.isUpgradeLegal(upgrades.UPGRADE_MAP.rate_deepen1), true);
});

test('star unlock invalidates the same shop offer without spending gold', () => {
  const g = fixture();
  g.shopOffers = [{ id: 'skill:path_rate', cost: 30 }];
  g.unlockTalent('path_rate');
  g.buyShop('skill:path_rate');
  assert.equal(g.gold, 100);
  assert.equal(g.talentPoints, 3);
  assert.equal(g.levels.path_rate, 1);
});

test('last point leaves the shop open, manual continue advances once', () => {
  const g = fixture();
  g.talentPoints = 1;
  g.unlockTalent('path_rate');
  assert.equal(g.state, 'talent');
  assert.equal(g.talentPoints, 0);
  let advances = 0;
  g.nextWave = () => advances++;
  g.closeTalentScreen();
  g.closeTalentScreen();
  assert.equal(advances, 1);
});

test('insufficient points cannot purchase a two-point keystone', () => {
  const g = fixture();
  g.unlockedTalents.add('rate_deepen2');
  g.talentPoints = 1;
  g.unlockTalent('t_key_rifle');
  assert.equal(g.talentPoints, 1);
  assert.equal(g.levels.t_key_rifle, undefined);
  g.talentPoints = 2;
  g.unlockTalent('t_key_rifle');
  assert.equal(g.talentPoints, 0);
  assert.equal(g.levels.t_key_rifle, 1);
});

test('normal hits never freeze and priority impacts retain their full duration', () => {
  const g = fixture();
  for (let i = 0; i < 100; i++) g.applyFeel(feel.FEEL.hit);
  assert.equal(g.hitStop, 0);
  g.applyFeel(feel.FEEL.crit);
  g.hitStop = 0;
  g.applyFeel(feel.FEEL.crit);
  assert.equal(g.hitStop, 0);
  g.stats.fireRate = 100;
  g.applyFeel(feel.FEEL.bossKill);
  assert.equal(g.hitStop, feel.FEEL.bossKill.hitStop);
  g.setReduceMotion(true);
  g.applyFeel(feel.FEEL.bossKill);
  assert.equal(g.hitStop, 0);
  assert.equal(g.flash, 0);
  assert.equal(g.shake, 0);
});

for (const fps of [30, 60, 144]) {
  test(`${fps} fps: repeated crits preserve at least 85% simulation time`, () => {
    const g = fixture();
    let simulated = 0;
    Object.assign(g, {
      state: 'playing', lastTime: 1000, ambientT: 0, timeScaleRecovery: 2.2, enemies: [],
      sampleFrame() {}, render() {}, syncHud() {}, updateParticles() {},
      update(dt) { simulated += dt; this.applyFeel(feel.FEEL.crit); },
    });
    const previous = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    try { for (let i = 1; i <= fps * 2; i++) g.loop(1000 + i * 1000 / fps); }
    finally { if (previous) globalThis.requestAnimationFrame = previous; else delete globalThis.requestAnimationFrame; }
    assert.ok(simulated >= 1.7, `simulated ${simulated.toFixed(3)}s of 2s`);
    assert.ok(simulated <= 2.001);
  });
}

test('starting talents do not inherit scaling counters from the previous run', () => {
  const g = Object.assign(fixture('laser'), {
    state: 'menu', W: 1440, H: 1000, keys: new Set(), relics: [],
    relicGrantedWaves: new Set(), relicBuffs: {}, relicEnemyEffects: new Map(), dashHits: new Set(),
    loadQuality() {}, nextWave() {},
  });
  const previous = globalThis.window;
  globalThis.window = {};
  try {
    g.startRun('prism', 'prism_lance');
    const initial = { ...g.stats };
    const initialStacks = g.dmgStacks;
    g.dmgStacks = 10;
    g.rateStacks = 10;
    g.startRun('prism', 'prism_lance');
    assert.deepEqual(g.stats, initial);
    assert.equal(g.dmgStacks, initialStacks);
    assert.equal(g.rateStacks, 0);
  } finally { if (previous) globalThis.window = previous; else delete globalThis.window; }
});

test('laser critical chance includes common talents and adds the tick-route bonus', () => {
  const g = Object.assign(fixture('laser'), {
    px: 0, py: 0, laserAngle: 0, laserHitCount: 0,
    weapon: { kind: 'laser', range: 500 },
    enemies: [{ id: 1, x: 100, y: 0, r: 15, spawnDelay: 0 }],
    coreDamageMul() { return 1; },
  });
  Object.assign(g.stats, { crit: 0.05, laserBeams: 1, laserBeamDmg: 1, laserTickCrit: 0, laserTickRate: 1 });
  const hits = [];
  g.damageEnemy = (_e, damage, _x, _y, crit) => hits.push({ damage, crit });
  const random = Math.random;
  try {
    Math.random = () => 0.07;
    g.fireLaserTick();
    g.unlockTalent('t_crit1');
    g.fireLaserTick();
    assert.deepEqual(hits.map(h => h.crit), [false, true]);
    assert.equal(hits[1].damage, hits[0].damage * 2.2);
    g.unlockTalent('path_tick');
    g.unlockTalent('tick_deepen1');
    Math.random = () => 0.19;
    g.fireLaserTick();
    Math.random = () => 0.21;
    g.fireLaserTick();
    assert.deepEqual(hits.map(h => h.crit), [false, true, true, false]);
  } finally { Math.random = random; }
});

test('upgrade and talent icons share vector paths without core fallbacks', () => {
  const core = icons.getUpgradeIcon('t_origin');
  for (const item of [...upgrades.UPGRADES, ...graph.TALENT_NODES]) {
    const path = icons.getUpgradeIcon(item.id);
    assert.match(path, /^M/);
    if (item.id !== 't_origin') assert.notEqual(path, core, item.id);
  }
  assert.equal(icons.getShopIcon('skill:path_rate'), icons.getUpgradeIcon('path_rate'));
});

// Newly scheduled callbacks wait for the next frame on the same deterministic clock.
function withManualRaf(run) {
  let now = 1000, requested = 0;
  const queue = new Map();
  const replacements = {
    requestAnimationFrame(callback) { queue.set(++requested, callback); return requested; },
    cancelAnimationFrame(id) { queue.delete(id); },
    performance: { now: () => now },
    window: { devicePixelRatio: 1, removeEventListener() {} },
  };
  const originals = Object.keys(replacements).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  try {
    for (const [key, value] of Object.entries(replacements)) {
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    }
    run({
      get pending() { return queue.size; },
      get requested() { return requested; },
      frame(time) {
        assert.ok(time >= now, 'manual clock must not move backwards');
        now = time;
        for (const [id, callback] of [...queue]) {
          if (queue.delete(id)) callback(time);
        }
      },
    });
  } finally {
    queue.clear();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function rafGameFixture(state = 'playing') {
  const renders = [], updates = [], dyingUpdates = [], samples = [], states = [];
  const g = Object.assign(Object.create(Game.prototype), {
    state, raf: 0, lastTime: 0, destroyed: false, ambientT: 0,
    impactCooldown: 0, shake: 0, flash: 0, enemies: [], hitStop: 0,
    timeScale: 1, timeScaleRecovery: 2.2,
    cb: { onState(value) { states.push(value); } },
    canvas: { removeEventListener() {} },
    render(dt) { assert.equal(this.raf, 0, 'loop clears RAF before rendering'); renders.push(dt); },
    sampleFrame(dt) { samples.push(dt); },
    update(dt) { updates.push(dt); },
    updateDying(dt) { dyingUpdates.push(dt); },
    updateParticles() { assert.fail('zero hit stop must not update particles separately'); },
  });
  g.loop = g.loop.bind(g); // Match the constructor without constructing a real canvas/game.
  return { g, renders, updates, dyingUpdates, samples, states };
}

for (const state of ['menu', 'paused', 'talent']) {
  test(`RAF: idle ${state} renders once without simulation or resubscription`, () => withManualRaf(raf => {
    const { g, renders, updates, dyingUpdates, samples } = rafGameFixture(state);
    g.lastTime = 900;
    g.requestFrame();
    assert.equal(raf.pending, 1);
    raf.frame(1000);
    assert.deepEqual(renders, [0]);
    assert.deepEqual(updates, []);
    assert.deepEqual(dyingUpdates, []);
    assert.deepEqual(samples, []);
    assert.equal(g.lastTime, 900);
    assert.equal(g.ambientT, 0);
    assert.equal(g.raf, 0);
    assert.equal(raf.pending, 0);
    raf.frame(2000);
    assert.deepEqual(renders, [0]);
    assert.equal(raf.requested, 1);
    g.requestFrame();
    raf.frame(2016);
    assert.deepEqual(renders, [0, 0]);
    assert.equal(raf.pending, 0);
  }));
}

test('RAF: repeated requestFrame calls keep exactly one playing frame queued', () => withManualRaf(raf => {
  const { g, renders, updates } = rafGameFixture();
  for (let i = 0; i < 5; i++) g.requestFrame();
  assert.equal(raf.pending, 1);
  assert.equal(raf.requested, 1);
  raf.frame(1000);
  assert.deepEqual(renders, [0]);
  assert.equal(raf.pending, 1);
  for (let i = 0; i < 5; i++) g.requestFrame();
  assert.equal(raf.pending, 1);
  assert.equal(raf.requested, 2);
  raf.frame(1016);
  assert.deepEqual(updates, [0.016]);
  assert.equal(raf.pending, 1);
  assert.equal(raf.requested, 3);
}));

test('RAF: resume wakes an idle game without simulating paused time', () => withManualRaf(raf => {
  const { g, renders, updates, samples, states } = rafGameFixture();
  g.requestFrame();
  raf.frame(1000);
  raf.frame(1016);
  assert.deepEqual(updates, [0.016]);
  g.togglePause();
  assert.equal(g.state, 'paused');
  assert.equal(g.lastTime, 0);
  assert.equal(raf.pending, 1);
  raf.frame(5000);
  assert.equal(raf.pending, 0);
  raf.frame(100000);
  assert.deepEqual(renders, [0, 0.016, 0]);
  g.resume();
  assert.equal(g.state, 'playing');
  assert.equal(g.lastTime, 0);
  assert.equal(raf.pending, 1);
  raf.frame(100016);
  assert.deepEqual(renders, [0, 0.016, 0, 0]);
  assert.deepEqual(updates, [0.016]);
  assert.deepEqual(samples, [0.016]);
  assert.equal(g.ambientT, 0.016);
  assert.equal(raf.pending, 1);
  raf.frame(100032);
  assert.deepEqual(updates, [0.016, 0.016]);
  assert.deepEqual(samples, [0.016, 0.016]);
  assert.equal(g.lastTime, 100032);
  assert.equal(raf.pending, 1);
  assert.deepEqual(states, ['paused', 'playing']);
}));

test('RAF: dying continues simulation until a static state is entered', () => withManualRaf(raf => {
  const { g, renders, updates, dyingUpdates } = rafGameFixture('dying');
  g.lastTime = 1000;
  g.requestFrame();
  raf.frame(1016);
  assert.deepEqual(dyingUpdates, [0.016]);
  assert.deepEqual(updates, []);
  assert.equal(raf.pending, 1);
  g.setState('gameover');
  assert.equal(g.lastTime, 0);
  assert.equal(raf.pending, 1);
  raf.frame(1032);
  assert.deepEqual(renders, [0.016, 0]);
  assert.deepEqual(dyingUpdates, [0.016]);
  assert.equal(raf.pending, 0);
}));

test('RAF: destroyed games cancel pending work and cannot schedule or render', () => withManualRaf(raf => {
  const { g, renders, updates } = rafGameFixture();
  g.requestFrame();
  const dispatchedCallback = g.loop;
  assert.equal(raf.pending, 1);
  g.destroy();
  assert.equal(g.destroyed, true);
  assert.equal(raf.pending, 0);
  dispatchedCallback(1000); // Even a callback already dispatched before destroy must be inert.
  assert.equal(g.raf, 0);
  g.requestFrame();
  g.setState('playing');
  raf.frame(1016);
  assert.equal(raf.pending, 0);
  assert.equal(raf.requested, 1);
  assert.deepEqual(renders, []);
  assert.deepEqual(updates, []);
}));

function rafTalentFixture(width = 520, height = 580) {
  let renders = 0;
  const rect = { width, height, left: 0, top: 0 };
  const listeners = new Map();
  // Empty nodes avoid unrelated icon/Path2D work; retain the real render/burst expiration logic.
  const ctx = {
    setTransform() {}, clearRect() { renders++; }, fillRect() {}, save() {}, restore() {},
    translate() {}, scale() {}, setLineDash() {}, beginPath() {}, arc() {}, stroke() {},
  };
  const canvas = {
    getContext() { return ctx; }, getBoundingClientRect() { return rect; }, style: {},
    addEventListener(type, callback) { listeners.set(type, callback); },
    removeEventListener(type) { listeners.delete(type); },
  };
  // The renderer initializes loop and event handlers as instance arrow functions.
  const renderer = new TalentRenderer(canvas, [], () => {}, 'rifle');
  renderer.pos.set('path_rate', { x: 0, y: 0 });
  return { renderer, rect, listeners, get renders() { return renders; } };
}

test('quality resolution changes preserve world coordinates and keep manual high available', () => withManualRaf(raf => {
  window.devicePixelRatio = 2;
  const { g } = rafGameFixture('paused');
  Object.assign(g, {
    W: 1400, H: 1000, px: 420, py: 370, dpr: 2, coarse: false,
    canvas: { width: 2800, height: 2000 }, ctx: { setTransform() {} },
    glowCache: new Map(), rebuildGradients() {},
  });
  const enemy = { x: 200, y: 300 };
  g.enemies.push(enemy);
  g.setQuality('low');
  assert.equal(g.dpr, 1);
  assert.deepEqual([g.canvas.width, g.canvas.height], [1400, 1000]);
  assert.deepEqual([g.W, g.H, g.px, g.py], [1400, 1000, 420, 370]);
  assert.deepEqual(g.enemies, [enemy]);
  assert.deepEqual(enemy, { x: 200, y: 300 });
  assert.equal(raf.pending, 1);
  g.setQuality('high');
  assert.equal(g.dpr, 2);
  assert.deepEqual([g.canvas.width, g.canvas.height], [2800, 2000]);
  g.coarse = true;
  g.resizeRenderTarget();
  assert.equal(g.dpr, 1.5);
  assert.deepEqual([g.canvas.width, g.canvas.height], [2100, 1500]);
  window.devicePixelRatio = 1;
  g.resizeRenderTarget();
  assert.equal(g.dpr, 1);
  assert.equal(raf.pending, 1);
}));

test('automatic quality lowers resolution for sustained slow frames but not healthy frames', () => withManualRaf(() => {
  window.devicePixelRatio = 2;
  const { g } = rafGameFixture();
  Object.assign(g, {
    W: 1400, H: 1000, dpr: 2, coarse: false,
    canvas: { width: 2800, height: 2000 }, ctx: { setTransform() {} },
    glowCache: new Map(), rebuildGradients() {}, sampleFrame: Game.prototype.sampleFrame,
  });
  g.setQuality('auto');
  g.gfxWarmup = 0;
  for (let i = 0; i < 240; i++) g.sampleFrame(1 / 60);
  assert.equal(g.getTier(), 'high');
  for (let i = 0; i < 80; i++) g.sampleFrame(1 / 30);
  assert.equal(g.getTier(), 'medium');
  assert.equal(g.dpr, 1.5);
  for (let i = 0; i < 80; i++) g.sampleFrame(1 / 30);
  assert.equal(g.getTier(), 'low');
  assert.equal(g.dpr, 1);
  g.setQuality('high');
  g.gfxWarmup = 0;
  for (let i = 0; i < 200; i++) g.sampleFrame(1 / 20);
  assert.equal(g.getTier(), 'high');
  assert.equal(g.dpr, 2);
}));

test('talent RAF: initial paint and coalesced changes do not create an idle loop', () => withManualRaf(raf => {
  const f = rafTalentFixture();
  const r = f.renderer;
  r.setUnlocked(new Set(['t_origin']));
  r.setPoints(4);
  r.setSelected('t_origin');
  r.resetView();
  assert.deepEqual(r.bursts, []);
  assert.equal(raf.pending, 1);
  assert.equal(raf.requested, 1);
  raf.frame(1000);
  assert.equal(f.renders, 1);
  assert.equal(r.raf, 0);
  assert.equal(raf.pending, 0);
  r.setPoints(4);
  r.setSelected('t_origin');
  raf.frame(2000);
  assert.equal(f.renders, 1);
  assert.equal(raf.requested, 1);
}));

test('talent RAF: installation burst stops exactly at 450ms', () => withManualRaf(raf => {
  const f = rafTalentFixture();
  const r = f.renderer;
  r.setUnlocked(new Set(['t_origin']));
  raf.frame(1000);
  r.setUnlocked(new Set(['t_origin', 'path_rate']));
  r.setUnlocked(new Set(['t_origin', 'path_rate']));
  assert.deepEqual(r.bursts, [{ id: 'path_rate', at: 1000 }]);
  assert.equal(raf.pending, 1);
  for (const time of [1001, 1225, 1449]) {
    raf.frame(time);
    assert.equal(r.bursts.length, 1);
    assert.equal(raf.pending, 1);
  }
  raf.frame(1450);
  assert.deepEqual(r.bursts, []);
  assert.equal(r.raf, 0);
  assert.equal(raf.pending, 0);
  assert.equal(f.renders, 5);
  raf.frame(2000);
  assert.equal(f.renders, 5);
  assert.equal(raf.requested, 5);
}));

test('talent RAF: wheel events wake an idle canvas and coalesce into one paint', () => withManualRaf(raf => {
  const f = rafTalentFixture();
  raf.frame(1000);
  assert.equal(raf.pending, 0);
  let prevented = 0;
  for (let i = 0; i < 3; i++) {
    f.listeners.get('wheel')({ deltaY: -1, preventDefault() { prevented++; } });
  }
  assert.equal(prevented, 3);
  assert.ok(f.renderer.zoom > 1);
  assert.equal(raf.pending, 1);
  assert.equal(raf.requested, 2);
  raf.frame(1016);
  assert.equal(f.renders, 2);
  assert.equal(raf.pending, 0);
  f.renderer.resetView();
  assert.equal(f.renderer.zoom, 1);
  assert.equal(raf.pending, 1);
  raf.frame(1032);
  assert.equal(f.renders, 3);
  assert.equal(raf.pending, 0);
}));

test('talent RAF: zero/one-sized axes never schedule and hiding cancels an active burst', () => {
  for (const [width, height] of [[0, 580], [520, 0], [1, 580], [520, 1]]) {
    withManualRaf(raf => {
      const f = rafTalentFixture(width, height);
      const r = f.renderer;
      r.setUnlocked(new Set(['t_origin']));
      r.setUnlocked(new Set(['t_origin', 'path_rate']));
      r.setPoints(4);
      r.setSelected('path_rate');
      assert.equal(raf.pending, 0);
      assert.equal(raf.requested, 0);
      raf.frame(1100);
      assert.equal(f.renders, 0);
      Object.assign(f.rect, { width: 520, height: 580 });
      r.resize();
      assert.equal(raf.pending, 1);
      raf.frame(1200);
      assert.equal(f.renders, 1);
      assert.equal(raf.pending, 1);
      Object.assign(f.rect, { width, height });
      r.resize();
      assert.equal(r.raf, 0);
      assert.equal(raf.pending, 0);
      raf.frame(1250);
      assert.equal(f.renders, 1);
      Object.assign(f.rect, { width: 520, height: 580 });
      r.resize();
      raf.frame(1450);
      assert.equal(f.renders, 2);
      assert.deepEqual(r.bursts, []);
      assert.equal(raf.pending, 0);
    });
  }
});

test('talent RAF: a queued frame skips rendering and resubscription if hidden before dispatch', () => {
  for (const axis of ['w', 'h']) {
    withManualRaf(raf => {
      const f = rafTalentFixture();
      f.renderer.setUnlocked(new Set(['t_origin']));
      f.renderer.setUnlocked(new Set(['t_origin', 'path_rate']));
      assert.equal(raf.pending, 1);
      f.renderer[axis] = 1;
      raf.frame(1100);
      assert.equal(f.renders, 0);
      assert.equal(f.renderer.raf, 0);
      assert.equal(raf.pending, 0);
      assert.equal(raf.requested, 1);
    });
  }
});
