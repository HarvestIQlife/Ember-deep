"use strict";
/* =====================================================================
   Rules engine (SRD 5.1 based). Only the table's host (the DM's device,
   or the single device in one-screen play) changes S. Everyone else
   renders it. Every die is rolled here.
   ===================================================================== */
let S = null;

const rnd = n => Math.floor(Math.random() * n);
const d = s => 1 + rnd(s);
const roll = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += d(s); return t; };
const pick = a => a[rnd(a.length)];
const mod = s => Math.floor((s - 10) / 2);
const sign = n => (n >= 0 ? '+' : '') + n;
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
const DM_PRIVATE = []; // results only the DM sees (secret checks); never saved to the shared table

function blankState() {
  return { v: 3, rev: 0, hostId: '', hostAt: 0, mode: 'explore', round: 0, order: [], cur: 0,
    theme: 0, depth: 1, fog: true, autoMon: true, autoCombat: true, paused: false, rest: null, startLvl: 1,
    scene: { title: 'The Ember Gate', text: 'A stair of black stone winds down into the mountain. Warm air rises from below, and with it, the smell of smoke.' },
    map: '', seen: '', spawn: [22, 16], heroes: [], mons: [], items: [], asks: [], log: [], fx: [], fxs: 0, nid: 1,
    chat: [], quests: [], board: [], recaps: [], bestiary: {}, forge: {}, props: [], traps: [], maps: {}, amb: 0, music: 'auto', kills: {}, okc: {} };
}
// bring a saved table from an older version up to date
function migrate(st) {
  if (!st) return st;
  const old = (st.v || 2) < 3;
  st.v = 3;
  for (const k of ['chat', 'quests', 'board', 'recaps', 'asks', 'items', 'mons', 'heroes', 'log', 'fx', 'order']) if (!Array.isArray(st[k])) st[k] = [];
  if (!st.startLvl) st.startLvl = 1;
  if (st.paused == null) st.paused = false;
  if (st.rest === undefined) st.rest = null;
  for (const h of st.heroes) {
    if (!RACES[h.race]) h.race = 'human';
    if (!Array.isArray(h.sk)) h.sk = CLASSES[h.cls].skills.slice();
    if (!Array.isArray(h.su)) h.su = Array(9).fill(0);
    if (!Array.isArray(h.cond)) h.cond = [];
    if (h.conc === undefined) h.conc = null;
    if (h.tmp == null) h.tmp = 0;
    if (h.hd == null) h.hd = h.lvl;
    if (!h.ds) h.ds = { s: 0, f: 0 };
    if (h.dead == null) h.dead = false;
    if (h.stable == null) h.stable = false;
    if (!h.used) h.used = {};
    if (h.loh == null) h.loh = 5 * h.lvl;
    if (h.relent == null) h.relent = false;
    if (h.wild == null) h.wild = 0;
    if (h.quick == null) h.quick = false;
    h.items = (h.items || []).map(t => typeof t === 'string' ? { nm: t, rar: 'rare' } : t);
    for (const k of CLASSES[h.cls].kit) if (WEAPONS[k] && WEAPONS[k].spell && !h.inv.includes(k)) h.inv.push(k);
    if (h.aid == null) h.aid = 0;
    if (h.off == null) h.off = h.shield ? 'shield' : '';
    if (!h.wear) h.wear = { head: null, cloak: null, neck: null, ring1: null, ring2: null, gloves: null, boots: null };
    if (!Array.isArray(h.att)) h.att = [];
    if (!h.coins) h.coins = { cp: 0, sp: 0, ep: 0, pp: 0 };
    if (!h.cons) h.cons = { pg: 0, ps: 0 };
    for (const it of h.items) if (!it.uid) it.uid = 'i' + (st.nid++);
    if (old) h.xp = XPT[h.lvl - 1] || 0;
  }
  for (const m of st.mons) if (!Array.isArray(m.cond)) m.cond = [];
  if (!Array.isArray(st.props)) st.props = [];
  if (!Array.isArray(st.traps)) st.traps = [];
  if (!st.maps || typeof st.maps !== 'object') st.maps = {};
  if (st.amb == null) st.amb = 0;
  if (!st.music) st.music = 'auto';
  if (!st.kills || typeof st.kills !== 'object') st.kills = {};
  if (!st.okc || typeof st.okc !== 'object') st.okc = {};
  for (const q of st.quests) for (const stp of q.steps || []) if (!stp.trig) stp.trig = { k: 'dm' };
  if (!st.bestiary || typeof st.bestiary !== 'object') st.bestiary = {};
  if (!st.forge || typeof st.forge !== 'object') st.forge = {};
  syncCustom(st);
  st.mons = st.mons.filter(m => MON[m.type]);
  return st;
}
/* ---------- the DM's custom monsters and forged weapons live in the table and are merged into MON and WEAPONS ---------- */
const BASE_MON = Object.keys(MON), BASE_W = Object.keys(WEAPONS);
const customSig = {};
function syncCustom(st) {
  st = st || S; if (!st) return;
  for (const [k, c] of Object.entries(st.bestiary || {})) {
    if (!/^c_\d+$/.test(k) || !c || !MON[c.base]) continue;
    const B = MON[c.base];
    MON[k] = { name: clean(c.name, 30) || B.name, hp: c.hp, ac: c.ac, atk: c.atk, dmg: c.dmg, xp: c.xp, cr: c.cr || '?', sp: c.sp, r: c.r || 0, col: c.col || B.col, dt: c.dt,
      undead: !!c.undead, hum: !!c.hum, regen: c.regen || 0, spell: c.r > 1 ? 1 : 0, imm: B.imm, sv: B.sv, custom: 1, base: c.base, leg: c.leg || 0, phases: c.phases || [], boss: c.leg || (c.phases && c.phases.length) ? 1 : 0 };
    const sig = c.base + '|' + c.col;
    if (typeof ART !== 'undefined' && customSig[k] !== sig && ART[c.base]) {
      const pal = Object.assign({}, ART[c.base].pal);
      const main = Object.keys(pal).find(ch => ch !== 'k' && pal[ch].toLowerCase() === (B.col || '').toLowerCase()) || Object.keys(pal).find(ch => ch !== 'k');
      if (c.col && main) pal[main] = c.col;
      ART[k] = { pal, rows: ART[c.base].rows };
      if (typeof document !== 'undefined' && typeof buildSprite === 'function') { try { SPR[k] = buildSprite(ART[k], true); } catch (e) { SPR[k] = SPR[c.base]; } }
      customSig[k] = sig;
    }
  }
  for (const [k, c] of Object.entries(st.forge || {})) {
    if (!/^f_\d+$/.test(k) || !c || !WEAPONS[c.base] || BASE_W.indexOf(c.base) < 0) continue;
    const B = WEAPONS[c.base];
    WEAPONS[k] = Object.assign({}, B, { name: clean(c.name, 30) || B.name, plus: c.plus || 0, extra: c.extra || null, magic: 1, rar: RARITY[c.rar] ? c.rar : 'rare', forged: 1, desc: clean(c.desc, 160) });
  }
}

/* ---------- small helpers ---------- */
const tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? '#' : S.map[y * W + x];
const walk = (x, y) => tile(x, y) !== '#';
// props: bit 1 = blocks movement, 2 = blocks sight, 4 = difficult terrain. Rebuilt when the props list changes.
const PG = { arr: null, grid: null };
function pgrid() {
  if (PG.arr !== S.props || !PG.grid) {
    PG.grid = new Uint8Array(W * H); PG.arr = S.props;
    for (const p of S.props || []) { const P = PROPS[p.k]; if (!P || p.x < 0 || p.y < 0 || p.x >= W || p.y >= H) continue; PG.grid[p.y * W + p.x] |= (P.block ? 1 : 0) | (P.tall ? 2 : 0) | (P.diff ? 4 : 0); }
  }
  return PG.grid;
}
const passable = (x, y) => walk(x, y) && !(pgrid()[y * W + x] & 1);
const seeThru = (x, y) => walk(x, y) && !(pgrid()[y * W + x] & 2);
const propAt = (x, y) => (S.props || []).find(p => p.x === x && p.y === y);
const trapAt = (x, y) => (S.traps || []).find(t => t.x === x && t.y === y && !t.spent);
const heroById = id => S.heroes.find(h => h.id === id);
const monById = id => S.mons.find(m => m.id === id);
const heroAt = (x, y) => S.heroes.find(h => h.x === x && h.y === y);
const monAt = (x, y) => S.mons.find(m => m.x === x && m.y === y);
const itemAt = (x, y) => S.items.find(i => i.x === x && i.y === y);
const occupied = (x, y) => !!(heroAt(x, y) || monAt(x, y));
const nid = () => S.nid++;
const isHero = e => !!e && e.cls !== undefined;
const monName = m => m.nm || MON[m.type].name;
const entName = e => isHero(e) ? e.name : monName(e);
const monMax = m => m.hpMax || MON[m.type].hp;
const prof = h => 2 + Math.floor((h.lvl - 1) / 4);
const xpNeed = h => XPT[h.lvl];
const conscious = () => S.heroes.filter(h => !h.down && !h.dead);
const onMap = () => S.heroes.filter(h => h.x >= 0 && !h.dead);
function setTile(x, y, c) { const i = y * W + x; S.map = S.map.slice(0, i) + c + S.map.slice(i + 1); }

/* ---------- conditions ---------- */
const hasCond = (e, k) => !!(e && e.cond && e.cond.some(c => c.k === k));
const noAct = e => NO_ACT.some(k => hasCond(e, k));
function addCond(e, c) {
  if (!e.cond) e.cond = [];
  e.cond = e.cond.filter(o => !(o.k === c.k && (o.by || 0) === (c.by || 0)));
  e.cond.push(c);
}
function delCond(e, k) { if (e.cond) e.cond = e.cond.filter(c => c.k !== k); }
const condNames = e => (e.cond || []).map(c => COND[c.k] ? COND[c.k].nm.toLowerCase() : c.k).join(', ');

/* ---------- equipment ---------- */
// worn items whose effects apply (attunement items only while attuned)
function activeItems(h) {
  if (!h || !h.wear || !h.items) return [];
  const out = [];
  for (const sl in h.wear) { const uid = h.wear[sl]; if (!uid) continue; const it = h.items.find(i => i.uid === uid); if (!it || !ITEMS[it.k]) continue; if (ITEMS[it.k].att && !(h.att || []).includes(uid)) continue; out.push(ITEMS[it.k]); }
  return out;
}
const itemFx = (h, key) => activeItems(h).map(I => I.fx[key]).filter(v => v != null);
// effective ability score, with items such as Gauntlets of Ogre Power
function abl(e, k) {
  if (!e || !e.ab) return 10;
  let v = e.ab[k];
  if (e.cls !== undefined) for (const st of itemFx(e, 'set')) if (st[0] === k && st[1] > v) v = st[1];
  return v;
}
const shieldOn = h => h.off === 'shield' && !!h.shield && !(WEAPONS[h.eq] && WEAPONS[h.eq].two) && !h.wild;
function heroLoad(h) {
  let lb = 0;
  for (const k of h.inv || []) lb += W_LB[k] != null ? W_LB[k] : (WEAPONS[k] && !WEAPONS[k].spell ? 3 : 0);
  for (const k of h.arms || []) lb += A_LB[k] || 0;
  if (h.shield) lb += 6;
  for (const it of h.items || []) lb += it.k && ITEMS[it.k] ? ITEMS[it.k].lb : 1;
  lb += (h.pot || 0) * 0.5 + ((h.cons && (h.cons.pg + h.cons.ps)) || 0) * 0.5;
  const c = h.coins || {}; lb += ((h.gold || 0) + (c.cp || 0) + (c.sp || 0) + (c.ep || 0) + (c.pp || 0)) / 50;
  return Math.round(lb * 10) / 10;
}
const capacity = h => abl(h, 'str') * 15;
const wealth = h => (h.gold || 0) + ((h.coins && h.coins.pp) || 0) * 10;
function spendGold(h, n) { let left = n; const g = Math.min(h.gold, left); h.gold -= g; left -= g; if (left > 0 && h.coins) { const p = Math.ceil(left / 10); h.coins.pp -= p; h.gold += p * 10 - left; } }
/* ---------- derived stats ---------- */
function heroSpeed(h) {
  if (hasCond(h, 'restrained') || noAct(h)) return 0;
  if (h.wild > 0) return 8;
  let sp = (RACES[h.race] || RACES.human).speed;
  if (h.cls === 'monk' && h.lvl >= 2) sp += 2;
  if (h.cls === 'barbarian' && h.lvl >= 5) sp += 1;
  for (const m of itemFx(h, 'minspeed')) sp = Math.max(sp, m);
  for (const x of itemFx(h, 'speedx')) sp *= x;
  if (h.inv && heroLoad(h) > capacity(h)) sp = Math.max(1, sp - 2);
  return sp;
}
function heroAC(h) {
  let ac;
  if (h.wild > 0) ac = 13;
  else {
    const A = ARMOR[h.armor] || ARMOR.none;
    ac = A.base + Math.min(mod(abl(h, 'dex')), A.dexMax);
    if (A.plus) ac += mod(abl(h, A.plus));
    if (h.armor === 'none' && hasCond(h, 'magearmor')) ac = Math.max(ac, 13 + mod(abl(h, 'dex')));
    const w = WEAPONS[h.eq];
    if (shieldOn(h)) ac += 2;
    for (const b of itemFx(h, 'bracers')) if (h.armor === 'none' || ARMOR[h.armor].innate) { if (!shieldOn(h)) ac += b; }
    for (const b of itemFx(h, 'ac')) ac += b;
  }
  if (hasCond(h, 'shielded')) ac += 2;
  return ac;
}
const monAC = m => (m.ac || MON[m.type].ac) + (hasCond(m, 'shielded') ? 2 : 0);
const castAb = h => CLASSES[h.cls].spell || 'int';
const castMod = h => mod(abl(h, castAb(h)));
const heroWeapon = h => h.wild > 0 ? WEAPONS.claws : WEAPONS[h.eq];
function wMod(h, w) {
  if (w.spell) return castMod(h);
  if (w.stat === 'fin') return Math.max(mod(abl(h, 'str')), mod(abl(h, 'dex')));
  return mod(abl(h, w.stat));
}
function toHit(h, w) { return wMod(h, w) + prof(h) + (w.plus || 0) + (h.cls === 'ranger' && w.rng ? 2 : 0); }
const smallRace = h => ['halfling', 'gnome'].includes(h.race);
function attacksPer(h, w) {
  if (w && w.ld) return 1;
  if (h.cls === 'fighter') return h.lvl >= 20 ? 4 : h.lvl >= 11 ? 3 : h.lvl >= 5 ? 2 : 1;
  return ['barbarian', 'paladin', 'ranger', 'monk'].includes(h.cls) && h.lvl >= 5 ? 2 : 1;
}
const hasEvasion = h => isHero(h) && ((h.cls === 'rogue' || h.cls === 'monk') && h.lvl >= 7);
const featOf = (h, k) => (CLASSES[h.cls].feats || []).find(f => f.k === k);
function wDice(h, w) {
  if (w.unarmed) return h.cls === 'monk' ? [1, h.lvl >= 17 ? 10 : h.lvl >= 11 ? 8 : h.lvl >= 5 ? 6 : 4] : [1, 1];
  if (w.spell) return [w.dice[0] * (1 + (h.lvl >= 5) + (h.lvl >= 11) + (h.lvl >= 17)), w.dice[1]];
  if (w.ver && !h.off && !isRanged(w)) return [w.dice[0], w.ver];
  return w.dice.slice();
}
function dmgText(h, w) {
  const dc = wDice(h, w), b = w.spell ? (w === WEAPONS.eldritch && h.cls === 'warlock' && h.lvl >= 2 ? castMod(h) : 0) : wMod(h, w) + (w.plus || 0);
  return `${dc[0]}d${dc[1]}${b ? sign(b) : ''}${w.extra ? ` +${w.extra[0]}d${w.extra[1]} ${w.extra[2]}${w.extra[3] ? ' vs undead' : ''}` : ''}`;
}
const spellDC = h => 8 + prof(h) + castMod(h);
const spellAtk = h => prof(h) + castMod(h);
const critOn = h => h.cls === 'fighter' && h.lvl >= 3 ? 19 : 20;
const saveProf = (h, ab) => CLASSES[h.cls].saves.includes(ab);
function saveMod(e, ab) { return isHero(e) ? mod(abl(e, ab)) + (saveProf(e, ab) ? prof(e) : 0) : ((MON[e.type].sv || {})[ab] || 0); }
function expertise(h, sk) { return (h.cls === 'rogue' && ['stealth', 'sleight'].includes(sk)) || (h.cls === 'bard' && h.lvl >= 3 && ['performance', 'persuasion'].includes(sk)); }
function skillMod(h, sk) { const s = SKILLS[sk]; return mod(abl(h, s[1])) + (h.sk.includes(sk) ? prof(h) * (expertise(h, sk) ? 2 : 1) : (h.cls === 'bard' ? Math.floor(prof(h) / 2) : 0)); }

/* ---------- spell slots ---------- */
function pact(h) { const l = h.lvl; return { n: l >= 17 ? 4 : l >= 11 ? 3 : l >= 2 ? 2 : 1, lv: Math.min(5, Math.ceil(l / 2)) }; }
function slotTable(h) {
  const c = CLASSES[h.cls].cast;
  if (c === 'full') return FULL_SLOTS[h.lvl];
  if (c === 'half') return h.lvl >= 2 ? FULL_SLOTS[Math.ceil(h.lvl / 2)] : [];
  return [];
}
function slotMax(h, lv) { if (CLASSES[h.cls].cast === 'pact') { const p = pact(h); return lv === p.lv ? p.n : 0; } return slotTable(h)[lv - 1] || 0; }
function slotsLeft(h, lv) { if (CLASSES[h.cls].cast === 'pact') { const p = pact(h); return lv === p.lv ? p.n - (h.su[0] || 0) : 0; } return slotMax(h, lv) - (h.su[lv - 1] || 0); }
function maxSlotLv(h) { const c = CLASSES[h.cls].cast; if (!c) return 0; if (c === 'pact') return pact(h).lv; return slotTable(h).length; }
const spellsFor = h => SPELL_ORDER.filter(k => SPELLS[k].cls.includes(h.cls) && SPELLS[k].lv <= maxSlotLv(h));
function castLevels(h, k) {
  const sp = SPELLS[k], out = [];
  if (CLASSES[h.cls].cast === 'pact') { const p = pact(h); if (p.lv >= sp.lv && slotsLeft(h, p.lv) > 0) out.push(p.lv); return out; }
  for (let lv = sp.lv; lv <= 9; lv++) if (slotsLeft(h, lv) > 0) out.push(lv);
  return out;
}
function useSlot(h, lv) { if (CLASSES[h.cls].cast === 'pact') h.su[0] = (h.su[0] || 0) + 1; else h.su[lv - 1] = (h.su[lv - 1] || 0) + 1; }

/* ---------- log and effects ---------- */
function logS(t, c) { S.log.push({ t, c: c || '' }); if (S.log.length > 80) S.log.splice(0, S.log.length - 80); }
function fx(ev) { ev.s = ++S.fxs; S.fx.push(ev); if (S.fx.length > 60) S.fx.splice(0, S.fx.length - 60); }
let fxDelay = 0; // stagger for a sequence of events in one host step

/* ---------- dice ---------- */
// one d20 with advantage or disadvantage. lucky = halfling, rerolls natural 1s
function d20r(adv, dis, lucky) {
  const one = () => { let r = d(20); if (lucky && r === 1) r = d(20); return r; };
  const a = one();
  if (!!adv === !!dis) return { n: a, dice: [a], mode: '' };
  const b = one();
  return { n: adv ? Math.max(a, b) : Math.min(a, b), dice: [a, b], mode: adv ? 'adv' : 'dis' };
}
const isLucky = e => isHero(e) && !!(RACES[e.race] || {}).lucky;
// a roll card for the dice tray. mods = [[label, value], ...]
function rollFx(e, lbl, R, mods, tot, vs, res, dly) {
  fx({ k: 'roll', who: entName(e), hero: isHero(e) ? 1 : 0, seat: isHero(e) ? e.seat : -1, lbl, dice: R.dice, n: R.n, mode: R.mode, mods, tot, vs, res, x: e.x, y: e.y, d: dly || 0 });
}
const modTxt = mods => mods.filter(m => m[1]).map(m => ` ${m[1] < 0 ? '−' : '+'} ${m[0]} ${Math.abs(m[1])}`).join('');
const diceTxt = R => R.mode ? `[${R.dice.join(', ')}] ${R.mode === 'adv' ? 'adv' : 'dis'} → ${R.n}` : String(R.n);

/* ---------- map generation ---------- */
function genMap(kind, populate) {
  const g = new Array(W * H).fill('#');
  const set = (x, y, c) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) g[y * W + x] = c; };
  const at = (x, y) => g[y * W + x];
  const rooms = [];
  const room = (x, y, w, h) => { const r = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) }; rooms.push(r); for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, '.'); return r; };
  if (kind === 'hall') {
    const r = room(8, 6, 29, 20);
    for (const [px, py] of [[13, 10], [31, 10], [13, 21], [31, 21]]) { set(px, py, '#'); set(px + 1, py, '#'); }
    rooms.push({ ...r, cx: 30, cy: 16 });
  } else if (kind === 'blank') {
    room(20, 14, 5, 5);
  } else if (kind === 'cave') {
    let c = new Array(W * H).fill(0).map((_, i) => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1 || rnd(100) < 44 ? 1 : 0; });
    for (let it = 0; it < 5; it++) {
      const n2 = c.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += c[(y + dy) * W + x + dx]; n2[y * W + x] = n >= 5 || (it < 2 && n <= 1) ? 1 : 0; }
      c = n2;
    }
    // keep the biggest open region
    const reg = new Int32Array(W * H).fill(-1); let best = -1, bestN = 0;
    for (let i = 0; i < W * H; i++) { if (c[i] || reg[i] >= 0) continue; const q = [i]; reg[i] = i; let n = 0; while (q.length) { const k = q.pop(); n++; const x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + dy) * W + x + dx; if (!c[nk] && reg[nk] < 0) { reg[nk] = i; q.push(nk); } } } if (n > bestN) { bestN = n; best = i; } }
    for (let i = 0; i < W * H; i++) if (reg[i] === best) g[i] = '.';
    const cells = []; for (let i = 0; i < W * H; i++) if (g[i] === '.') cells.push(i);
    const s0 = cells[rnd(cells.length)];
    const dist = new Int32Array(W * H).fill(-1); dist[s0] = 0; const q = [s0];
    while (q.length) { const k = q.shift(); const x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + dy) * W + x + dx; if (g[nk] === '.' && dist[nk] < 0) { dist[nk] = dist[k] + 1; q.push(nk); } } }
    const sx = s0 % W, sy = (s0 / W) | 0;
    rooms.push({ x: sx - 1, y: sy - 1, w: 3, h: 3, cx: sx, cy: sy, cave: 1 });
    // pseudo rooms: clusters of far-away cave cells, for monsters and loot
    const far = cells.filter(k => dist[k] > 10).sort(() => Math.random() - 0.5).slice(0, 8);
    for (const k of far) { const x = k % W, y = (k / W) | 0; rooms.push({ x: x - 2, y: y - 2, w: 5, h: 5, cx: x, cy: y, cave: 1, d: dist[k] }); }
    if (rooms.length < 2) rooms.push({ x: sx, y: sy, w: 1, h: 1, cx: sx, cy: sy, cave: 1 });
    for (const r of rooms.slice(1)) if (rnd(100) < 30) { const liquid = S.theme === 2 ? '^' : '~'; for (let yy = r.cy - 1; yy <= r.cy; yy++) for (let xx = r.cx + 1; xx <= r.cx + 2; xx++) if (g[yy * W + xx] === '.') g[yy * W + xx] = liquid; }
  } else {
    for (let tries = 0; tries < 500 && rooms.length < 10; tries++) {
      const w = 5 + rnd(6), h = 4 + rnd(5), x = 1 + rnd(W - w - 2), y = 2 + rnd(H - h - 3);
      if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
      room(x, y, w, h);
    }
    const inRoom = (x, y) => rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    const dig = (a, b) => {
      let x = a.cx, y = a.cy;
      const horiz = () => { while (x !== b.cx) { set(x, y, '.'); x += Math.sign(b.cx - x); } };
      const vert = () => { while (y !== b.cy) { set(x, y, '.'); y += Math.sign(b.cy - y); } };
      if (rnd(2)) { horiz(); vert(); } else { vert(); horiz(); }
      set(x, y, '.');
    };
    for (let i = 1; i < rooms.length; i++) dig(rooms[i - 1], rooms[i]);
    for (let i = 0; i < 2; i++) dig(pick(rooms), pick(rooms));
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (at(x, y) !== '.' || inRoom(x, y)) continue;
      const ns = at(x, y - 1) === '#' && at(x, y + 1) === '#', ew = at(x - 1, y) === '#' && at(x + 1, y) === '#';
      const nextToRoom = inRoom(x + 1, y) || inRoom(x - 1, y) || inRoom(x, y + 1) || inRoom(x, y - 1);
      if ((ns || ew) && nextToRoom && rnd(100) < 45) g[y * W + x] = '+';
    }
    rooms.slice(1).forEach(r => {
      if (rnd(100) > 35 || r.w < 6 || r.h < 5) return;
      const liquid = S.theme === 2 ? '^' : '~';
      const px = r.x + 1 + rnd(r.w - 3), py = r.y + 1 + rnd(r.h - 3), pw = 2 + rnd(2), ph = 1 + rnd(2);
      for (let yy = py; yy < py + ph; yy++) for (let xx = px; xx < px + pw; xx++) if (xx !== r.cx || yy !== r.cy) set(xx, yy, liquid);
    });
  }
  const start = rooms[0];
  let far = rooms[rooms.length - 1];
  for (const r of rooms) if (Math.hypot(r.cx - start.cx, r.cy - start.cy) > Math.hypot(far.cx - start.cx, far.cy - start.cy)) far = r;
  if (kind === 'random' || kind === 'cave') g[far.cy * W + far.cx] = '>';

  S.map = g.join(''); S.seen = '0'.repeat(W * H); S.spawn = [start.cx, start.cy];
  S.mons = []; S.items = []; S.asks = []; S.props = []; S.traps = [];
  endCombat(true);
  placeHeroes(true);

  if (populate && kind !== 'blank') {
    const taken = new Set(S.heroes.map(h => h.x + ',' + h.y)); taken.add(far.cx + ',' + far.cy);
    const spot = r => { for (let i = 0; i < 40; i++) { const x = r.x + rnd(r.w), y = r.y + rnd(r.h), k = x + ',' + y; if (!taken.has(k) && tile(x, y) === '.') { taken.add(k); return { x, y }; } } return null; };
    decorate(rooms, taken, kind);
    const depth = Math.min(6, S.depth);
    rooms.forEach((r, i) => {
      if (i === 0) return;
      const boss = depth >= 6 && r === far;
      if (boss) { addMon('dragon', far.cx === start.cx ? far.cx + 1 : far.cx, far.cy, {}); taken.add(far.cx + ',' + far.cy); }
      const n = boss ? 1 : 1 + rnd(3) + (rnd(2) ? 1 : 0);
      for (let k = 0; k < n; k++) { const s = spot(r); if (s) addMon(pick(SPAWN[depth]), s.x, s.y, {}); }
      if (rnd(100) < 45) { const s = spot(r); if (s) S.items.push({ id: nid(), type: 'potion', x: s.x, y: s.y }); }
      if (rnd(100) < 55) { const s = spot(r); if (s) S.items.push({ id: nid(), type: 'gold', x: s.x, y: s.y }); }
      if (rnd(100) < 30) { const s = spot(r); if (s) S.items.push({ id: nid(), type: 'chest', x: s.x, y: s.y }); }
    });
  }
  updateVision();
}
// scatter props and a few traps; props only inside rooms, away from walls, so no path gets blocked
function decorate(rooms, taken, kind) {
  const props = [], forest = S.theme === 3, town = S.theme === 4;
  const inner = (r, x, y) => kind === 'cave' ? [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => tile(x + dx, y + dy) === '.')) : x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1;
  const put = (r, k) => { for (let i = 0; i < 30; i++) { const x = r.x + rnd(r.w), y = r.y + rnd(r.h), key = x + ',' + y; if (taken.has(key) || tile(x, y) !== '.' || !inner(r, x, y) || (x === r.cx && y === r.cy)) continue; taken.add(key); props.push({ id: nid(), k, x, y }); return true; } return false; };
  const pool = forest ? ['tree', 'tree', 'bush', 'bush', 'rubble'] : town ? ['barrel', 'crate', 'table', 'bed', 'rug'] : ['barrel', 'crate', 'rubble', 'bones', 'table', 'bookshelf', 'statue', 'rug'];
  rooms.forEach((r, i) => {
    if (i === 0 && kind !== 'cave') { if (rnd(2)) put(r, forest ? 'campfire' : 'brazier'); return; }
    const n = (kind === 'cave' ? 2 : 0) + rnd(3);
    for (let j = 0; j < n; j++) put(r, pick(pool));
    if (!forest && rnd(100) < 25) put(r, 'brazier');
  });
  S.props = props;
  const nT = S.depth >= 2 ? rnd(2) + (S.depth >= 4 ? 1 : 0) + (kind === 'cave' ? 0 : 1) : 0;
  const traps = [];
  const kinds = S.depth >= 4 ? ['pit', 'glyph', 'needle', 'net', 'alarm'] : ['pit', 'net', 'needle', 'alarm'];
  for (let t = 0, tries = 0; t < nT && tries < 300; tries++) {
    const x = 1 + rnd(W - 2), y = 1 + rnd(H - 2), key = x + ',' + y;
    if (tile(x, y) !== '.' || taken.has(key) || cheb({ x, y }, { x: S.spawn[0], y: S.spawn[1] }) < 6 || itemAt(x, y)) continue;
    taken.add(key); traps.push({ id: nid(), k: pick(kinds), x, y, found: false, spent: false }); t++;
  }
  S.traps = traps;
}
function addMon(type, x, y, o) {
  const M = MON[type];
  const m = { id: nid(), type, x, y, hp: M.hp, awake: false, face: rnd(2) ? 1 : -1, cond: [] };
  if (o.nm) m.nm = o.nm;
  if (o.hp) { m.hp = o.hp; m.hpMax = o.hp; }
  if (o.ac) m.ac = o.ac;
  S.mons.push(m);
  return m;
}
function freeSpotNear(x0, y0, avoid) {
  const seen = new Set([x0 + ',' + y0]), q = [[x0, y0]];
  while (q.length) {
    const [x, y] = q.shift();
    if (passable(x, y) && tile(x, y) !== '^' && !occupied(x, y) && !(avoid && avoid.has(x + ',' + y))) return [x, y];
    for (const [dx, dy] of DIRS8) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k)) continue;
      seen.add(k); if (walk(nx, ny)) q.push([nx, ny]);
    }
  }
  return null;
}
function placeHeroes(all) {
  for (const h of S.heroes) { if (!all && h.x >= 0) continue; h.x = -1; h.y = -1; }
  for (const h of S.heroes) {
    if (h.x >= 0) continue;
    const p = freeSpotNear(S.spawn[0], S.spawn[1]);
    if (p) { h.x = p[0]; h.y = p[1]; h.mv = null; }
  }
}

/* ---------- sight ---------- */
function los(x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy, x = x0, y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    if ((x !== x0 || y !== y0) && !seeThru(x, y)) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
const SIGHT = 7;
function partyVis() {
  const vis = new Uint8Array(W * H);
  for (const h of S.heroes) {
    if (h.x < 0 || h.dead) continue;
    for (let y = Math.max(0, h.y - SIGHT); y <= Math.min(H - 1, h.y + SIGHT); y++)
      for (let x = Math.max(0, h.x - SIGHT); x <= Math.min(W - 1, h.x + SIGHT); x++)
        if (!vis[y * W + x] && (x - h.x) ** 2 + (y - h.y) ** 2 <= SIGHT * SIGHT + 1 && walk(x, y) && los(h.x, h.y, x, y)) vis[y * W + x] = 1;
  }
  const lit = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (vis[y * W + x] === 1 && walk(x, y)) lit.push(x, y);
  for (let i = 0; i < lit.length; i += 2) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const k = (lit[i + 1] + oy) * W + lit[i] + ox; if (!vis[k]) vis[k] = 2; }
  return vis;
}
function updateVision() {
  const vis = partyVis();
  let seen = S.seen.length === W * H ? S.seen.split('') : new Array(W * H).fill('0'), changed = false;
  for (let i = 0; i < W * H; i++) if (vis[i] && seen[i] !== '1') { seen[i] = '1'; changed = true; }
  if (changed) S.seen = seen.join('');
  let woke = false;
  for (const m of S.mons) if (!m.awake && !hasCond(m, 'asleep') && vis[m.y * W + m.x] === 1) {
    m.awake = true; woke = true;
    logS(`${monName(m)} spots the party!`, 'bad');
    fx({ k: 'text', x: m.x, y: m.y, t: '!', c: '#f2c14e', d: 0 });
  }
  return woke;
}
function foesInSight() { const vis = partyVis(); return S.mons.some(m => m.awake && vis[m.y * W + m.x] === 1); }

/* ---------- movement ---------- */
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
function paths(sx, sy, budget, side) {
  const dist = new Float32Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1);
  const heap = [];
  const push = (k, c) => { heap.push([c, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const block = new Uint8Array(W * H);
  for (const m of S.mons) if (side === 'h') block[m.y * W + m.x] = 1;
  for (const h of S.heroes) if (side === 'm' && h.x >= 0) block[h.y * W + h.x] = 1;
  if (side === 'h') for (const t of S.traps || []) if (t.found && !t.spent) block[t.y * W + t.x] = 1;
  const pg = pgrid();
  dist[sy * W + sx] = 0; push(sy * W + sx, 0);
  while (heap.length) {
    const [c, k] = pop();
    if (c > dist[k]) continue;
    const x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of DIRS8) {
      const nx = x + dx, ny = y + dy;
      if (!walk(nx, ny)) continue;
      if (dx && dy && (!walk(x + dx, y) || !walk(x, y + dy))) continue;
      const t = tile(nx, ny), nk = ny * W + nx;
      if (block[nk] || (pg[nk] & 1)) continue;
      if (side === 'm' && t === '^') continue;
      const nc = c + (t === '~' || (pg[nk] & 4) ? 2 : 1);
      if (nc > budget || nc >= dist[nk]) continue;
      dist[nk] = nc; prev[nk] = k; push(nk, nc);
    }
  }
  return { dist, prev };
}
function pathTo(P, x, y) {
  const out = []; let k = y * W + x;
  while (k !== -1) { out.push([k % W, (k / W) | 0]); k = P.prev[k]; }
  return out.reverse();
}
function moveBudget(h) { if (heroSpeed(h) <= 0) return 0; return S.mode === 'combat' ? (h.t ? h.t.mv : 0) : 40; }

/* ---------- area helpers ---------- */
function creaturesIn(x, y, rad) {
  const out = [];
  for (const h of S.heroes) if (h.x >= 0 && !h.dead && Math.abs(h.x - x) <= rad && Math.abs(h.y - y) <= rad && los(x, y, h.x, h.y)) out.push(h);
  for (const m of S.mons) if (Math.abs(m.x - x) <= rad && Math.abs(m.y - y) <= rad && los(x, y, m.x, m.y)) out.push(m);
  return out;
}
function lineCells(x0, y0, x1, y1, len) {
  const dx = x1 - x0, dy = y1 - y0, steps = Math.max(Math.abs(dx), Math.abs(dy)) || 1, cells = [];
  for (let i = 1; i <= len; i++) {
    const x = Math.round(x0 + dx / steps * i), y = Math.round(y0 + dy / steps * i);
    if (!seeThru(x, y)) break;
    cells.push([x, y]);
  }
  return cells;
}
function lineCreatures(h, x, y, len) {
  const cells = new Set(lineCells(h.x, h.y, x, y, len).map(c => c[0] + ',' + c[1]));
  return [...S.heroes.filter(t => t.x >= 0 && !t.dead && cells.has(t.x + ',' + t.y)), ...S.mons.filter(m => cells.has(m.x + ',' + m.y))];
}

/* ---------- validation shared by players' devices and the host ---------- */
function isTurn(h) { if (S.mode !== 'combat') return true; const e = S.order[S.cur]; return !!e && e.k === 'h' && e.id === h.id; }
function actionUsed(h) { return S.mode === 'combat' && h.t && h.t.act; }
const FREE_ACTS = ['equip', 'wear', 'check', 'chat'];
const ITEM_ACTS = ['equipoff', 'wearitem', 'attune', 'transfer', 'drop'];
function whyNot(h, a) {
  if (!h) return 'That hero is not at the table.';
  if (FREE_ACTS.includes(a.k)) return '';
  if (ITEM_ACTS.includes(a.k)) return itemWhy(h, a);
  if (S.paused) return 'The DM has paused the game.';
  if (h.dead) return `${h.name} has died.`;
  if (a.k === 'hitdie') {
    if (!S.rest || S.rest.k !== 'short') return 'Hit dice are spent during a short rest.';
    if (h.down) return `${h.name} needs healing before resting helps.`;
    if (h.hd <= 0) return 'No hit dice left. They come back on a long rest.';
    if (h.hp >= h.hpMax) return `${h.name} is not hurt.`;
    return '';
  }
  if (a.k === 'death') {
    if (!h.down || h.stable) return `${h.name} is not dying.`;
    if (S.mode !== 'combat') return 'Death saves are rolled on your turn in combat.';
    if (!isTurn(h)) return 'Wait for your turn.';
    if (h.t && h.t.ds) return 'You already rolled this turn.';
    return '';
  }
  if (h.down) return `${h.name} is unconscious.`;
  if (h.x < 0) return `${h.name} is not on the map.`;
  if (S.rest && a.k !== 'end') return 'The party is resting. The DM ends the rest.';
  if (!isTurn(h)) return 'Wait for your turn.';
  if (a.k === 'end' && S.mode === 'combat') return '';
  if (noAct(h)) return `${h.name} is ${condNames(h)} and can't act.`;
  const C = CLASSES[h.cls];
  if (a.k === 'move') {
    if (heroSpeed(h) <= 0) return `${h.name} can't move right now (${condNames(h) || 'speed 0'}).`;
    if (!walk(a.x, a.y)) return 'You can\'t walk into a wall.';
    if (!passable(a.x, a.y)) return `${PROPS[propAt(a.x, a.y).k].nm} is in the way.`;
    const ft = trapAt(a.x, a.y); if (ft && ft.found) return `There is a ${TRAPS[ft.k].nm.toLowerCase()} there. Disarm it first.`;
    if (occupied(a.x, a.y) && !(a.x === h.x && a.y === h.y)) return 'That square is taken.';
    const P = paths(h.x, h.y, moveBudget(h), 'h');
    if (P.dist[a.y * W + a.x] === Infinity) return S.mode === 'combat' ? `Too far. You have ${h.t ? h.t.mv : 0} squares of movement left.` : 'You can\'t find a way there.';
    return '';
  }
  if (a.k === 'atk') {
    if (actionUsed(h) && !(h.t && h.t.atk > 0)) return 'You already used your action this turn.';
    const m = monById(a.t); if (!m) return 'That monster is gone.';
    const w = heroWeapon(h), dd = cheb(h, m);
    if (isRanged(w)) return dd > w.r ? `Out of range: ${w.name} reaches ${w.r * 5} ft.` : los(h.x, h.y, m.x, m.y) ? '' : 'You can\'t see it from here.';
    if (dd <= w.r && (dd <= 1 || los(h.x, h.y, m.x, m.y))) return '';
    if (approach(h, m, w.r)) return '';
    if (w.th && dd <= w.th && los(h.x, h.y, m.x, m.y)) return '';
    return 'You can\'t reach it this turn.';
  }
  if (a.k === 'feat') return featWhy(h, a);
  if (['dash', 'disengage', 'dodge', 'help', 'hide', 'off', 'search', 'disarm'].includes(a.k)) return basicWhy(h, a);
  if (a.k === 'ability') {
    const ab = C.ab;
    if (ab.rest && h.used[h.cls]) return `${ab.nm} comes back after a ${ab.rest} rest.`;
    if (h.cd > 0) return `${ab.nm} is ready in ${h.cd} turn${h.cd > 1 ? 's' : ''}.`;
    if (S.mode === 'combat' && h.t && !ab.free) { if (ab.bonus ? h.t.bonus : h.t.act) return ab.bonus ? 'You already used your bonus action.' : 'You already used your action this turn.'; }
    if (ab.explore && S.mode === 'combat') return `${ab.nm} can't be used during combat.`;
    if (h.cls === 'fighter' && S.mode !== 'combat') return 'Action Surge only matters in combat.';
    if (h.cls === 'fighter' && !(h.t && h.t.act)) return 'Use your action first, then surge to get it back.';
    if (h.cls === 'barbarian' && h.rage > 0) return 'You are already raging.';
    if (h.cls === 'rogue' && S.mode !== 'combat') return 'You can already move freely while exploring.';
    if (h.cls === 'druid' && h.wild > 0) return 'You are already in beast form.';
    if (h.cls === 'sorcerer' && h.quick) return 'Your next spell is already quickened.';
    if (h.cls === 'sorcerer' && !maxSlotLv(h)) return 'You need spell slots to quicken.';
    if (h.cls === 'wizard' && !h.su.some(n => n > 0)) return 'You have not spent any spell slots.';
    if (h.cls === 'cleric' && !S.heroes.some(t => !t.dead && t.x >= 0 && cheb(t, h) <= 6 && t.hp < Math.floor(t.hpMax / 2))) return 'No ally within 6 squares is below half their HP.';
    if (ab.pool && h.loh <= 0) return 'Your Lay on Hands pool is empty until a long rest.';
    if (ab.tgt === 'enemy') {
      const m = monById(a.t); if (!m) return `Choose a monster for ${ab.nm}.`;
      if (cheb(h, m) > ab.r) return ab.r === 1 ? 'Move next to it first.' : `Out of range (${ab.r} squares).`;
      if (!los(h.x, h.y, m.x, m.y)) return 'You can\'t see it from here.';
    }
    if (ab.tgt === 'ally') {
      const t = heroById(a.t); if (!t) return `Choose a hero for ${ab.nm}.`;
      if (t.dead) return `${t.name} is beyond that kind of help.`;
      if (cheb(h, t) > ab.r) return `Out of range (${ab.r} square${ab.r > 1 ? 's' : ''}).`;
      if (ab.pool && t.hp >= t.hpMax) return `${t.name} is not hurt.`;
    }
    if (ab.tgt === 'tile') {
      if (a.x == null || cheb(h, { x: a.x, y: a.y }) > ab.r) return `Choose a square within ${ab.r}.`;
      if (!los(h.x, h.y, a.x, a.y)) return 'You can\'t see that spot.';
    }
    return '';
  }
  if (a.k === 'cast') return castWhy(h, a);
  if (a.k === 'potion') {
    const pk = a.p || 'pot';
    if (!CONS[pk]) return 'Unknown potion.';
    if (pk === 'pot' ? !h.pot : !(h.cons && h.cons[pk] > 0)) return `You have no ${CONS[pk].nm.toLowerCase().replace('potion', 'potions')} left.`;
    if (actionUsed(h)) return 'You already used your action this turn.';
    const t = heroById(a.t) || h;
    if (t.dead) return `${t.name} has died. Only Revivify can help now.`;
    if (cheb(h, t) > 1) return 'Stand next to them to give a potion.';
    if (t.hp >= t.hpMax && !t.down) return `${t.name === h.name ? 'You are' : t.name + ' is'} not hurt.`;
    return '';
  }
  if (a.k === 'end') return S.mode === 'combat' ? '' : 'There are no turns while exploring.';
  return 'Unknown action.';
}
function castWhy(h, a) {
  const sp = SPELLS[a.sp];
  if (!sp) return 'Unknown spell.';
  if (!sp.cls.includes(h.cls)) return `A ${CLASSES[h.cls].name.toLowerCase()} can't cast ${sp.nm}.`;
  if (h.wild > 0) return 'You can\'t cast spells in beast form.';
  if (maxSlotLv(h) < sp.lv) return `${sp.nm} needs ${ord(sp.lv)}-level slots, which you don't have yet.`;
  const lv = CLASSES[h.cls].cast === 'pact' ? pact(h).lv : a.lv;
  if (!(lv >= sp.lv && lv <= 9)) return 'Choose a slot level.';
  if (slotsLeft(h, lv) <= 0) return `No ${ord(lv)}-level slots left. Rest to get them back.`;
  if (sp.explore && S.mode === 'combat') return `${sp.nm} takes too long to cast in combat.`;
  const bonus = sp.cast === 'b' || h.quick;
  if (S.mode === 'combat' && h.t) { if (bonus && h.t.bonus) return 'You already used your bonus action.'; if (!bonus && h.t.act) return 'You already used your action this turn.'; }
  if (sp.res === 'aid' && !S.heroes.some(t => !t.dead && t.x >= 0 && cheb(t, h) <= sp.r && !t.aid)) return 'Everyone in range is already aided.';
  if (sp.tgt === 'enemy') {
    const m = monById(a.t); if (!m) return `Choose a monster for ${sp.nm}.`;
    if (cheb(h, m) > Math.max(sp.r, sp.res === 'smite' ? heroWeapon(h).r : 0)) return sp.r === 1 ? 'Move next to it first.' : `Out of range (${sp.r * 5} ft).`;
    if (!los(h.x, h.y, m.x, m.y)) return 'You can\'t see it from here.';
    if (sp.hum && !MON[m.type].hum) return `${sp.nm} only works on humanoids.`;
    if (sp.res === 'smite' && isRanged(heroWeapon(h))) return 'Divine Smite needs a melee weapon.';
    if (sp.res === 'smite' && cheb(h, m) > heroWeapon(h).r) return 'Get within reach first.';
  }
  if (sp.tgt === 'ally') {
    const t = heroById(a.t); if (!t) return `Choose a hero for ${sp.nm}.`;
    if (cheb(h, t) > sp.r) return sp.r === 1 ? 'Stand next to them first.' : `Out of range (${sp.r} squares).`;
    if (sp.r > 1 && !los(h.x, h.y, t.x, t.y)) return 'You can\'t see them from here.';
    if (sp.res === 'revive') { if (!t.dead) return `${t.name} is not dead.`; if (wealth(h) < sp.cost) return `${sp.nm} needs ${sp.cost} gp of diamonds. You have ${wealth(h)} gp.`; return ''; }
    if (t.dead) return `${t.name} has died. Only Revivify can help now.`;
    if (sp.res === 'heal' && t.hp >= t.hpMax && !t.down) return `${t.name} is not hurt.`;
    if (sp.res === 'cure' && !(t.cond || []).some(c => COND[c.k] && COND[c.k].bad)) return `${t.name} has no condition to cure.`;
  }
  if (sp.tgt === 'tile' || sp.tgt === 'line') {
    if (a.x == null || a.y == null) return 'Choose a square.';
    if (a.x === h.x && a.y === h.y && sp.tgt === 'line') return 'Choose a direction.';
    if (cheb(h, { x: a.x, y: a.y }) > sp.r) return `Choose a square within ${sp.r}.`;
    if (!walk(a.x, a.y) || (!sp.nolos && !los(h.x, h.y, a.x, a.y))) return 'You can\'t see that spot.';
    if (sp.res === 'tele' && (occupied(a.x, a.y) || tile(a.x, a.y) === '^' || !passable(a.x, a.y))) return 'Pick an empty square.';
  }
  if (sp.tgt === 'party' && sp.res === 'heal' && !S.heroes.some(t => !t.dead && t.x >= 0 && cheb(t, h) <= sp.r && (t.hp < t.hpMax || t.down))) return 'No ally in range is hurt.';
  return '';
}
function approach(h, m, reach) {
  reach = reach || 1;
  const P = paths(h.x, h.y, moveBudget(h), 'h');
  let best = null;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!dx && !dy) continue;
    const x = m.x + dx, y = m.y + dy, k = y * W + x;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 1 && !los(x, y, m.x, m.y)) continue;
    if (P.dist[k] === Infinity || (occupied(x, y) && !(x === h.x && y === h.y))) continue;
    if (!best || P.dist[k] < best.c) best = { x, y, c: P.dist[k] };
  }
  return best ? { ...best, P } : null;
}

/* ---------- host actions ---------- */
function hostAct(a, by) {
  if (!a || typeof a !== 'object') return false;
  if (a.k === 'join') return doJoin(a, by);
  const h = heroById(a.h);
  if (!h) return false;
  if (by !== 'host' && h.owner !== by) return false;
  if (whyNot(h, a)) return false;
  fxDelay = 0;
  let spent = true;
  switch (a.k) {
    case 'equip': if (h.inv.includes(a.w)) { h.eq = a.w; logS(`${h.name} readies the ${WEAPONS[a.w].name}.`); } spent = false; break;
    case 'wear': if (h.arms.includes(a.a)) { h.armor = a.a; logS(`${h.name} puts on ${ARMOR[a.a].name}.`); } spent = false; break;
    case 'check': resolveCheck(h, a.ask); spent = false; break;
    case 'chat': { const t = clean(a.t, 200); if (!t) return false; chatLine(h.name, t, 'p', h.seat); spent = false; break; }
    case 'hitdie': spendHitDie(h); spent = false; break;
    case 'death': deathSave(h); break;
    case 'move': doMove(h, a.x, a.y); break;
    case 'atk': doAttackAction(h, monById(a.t)); break;
    case 'ability': doAbility(h, a); break;
    case 'cast': castSpell(h, a); break;
    case 'potion': doPotion(h, heroById(a.t) || h, a.p); break;
    case 'equipoff': h.off = a.v || ''; logS(a.v ? `${h.name} takes the ${a.v === 'shield' ? 'shield' : WEAPONS[a.v].name} in the off hand.` : `${h.name} empties their off hand.`); spent = false; break;
    case 'wearitem': doWear(h, a); spent = false; break;
    case 'attune': doAttune(h, a); spent = false; break;
    case 'transfer': doTransfer(h, a); spent = false; break;
    case 'drop': doDrop(h, a); spent = false; break;
    case 'dash': case 'disengage': case 'dodge': case 'help': case 'hide': case 'off': case 'search': case 'disarm': doBasic(h, a); break;
    case 'feat': doFeat(h, a); break;
    case 'end': logS(`${h.name} ends their turn.`); advance(); return true;
  }
  if (spent) afterHeroAct(h);
  questTick();
  return true;
}
function hasBonusLeft(h) {
  const ab = CLASSES[h.cls].ab;
  if (ab.bonus && !h.cd && !(ab.rest && h.used[h.cls])) return true;
  if (h.cls === 'rogue' && h.lvl >= 2) return true;
  if ((CLASSES[h.cls].feats || []).some(f => f.bonus && !featWhy(h, { k: 'feat', h: h.id, f: f.k, t: (S.mons[0] || {}).id }))) return true;
  if (offhandWeapon(h) && h.t && h.t.atkd) return true;
  return spellsFor(h).some(k => SPELLS[k].cast === 'b' && castLevels(h, k).length);
}
function afterHeroAct(h) {
  if (S.mode !== 'combat') { if (h._cdTick) h._cdTick = false; else if (h.cd > 0) h.cd--; tickRound(); }
  updateVision();
  if (S.mode === 'explore' && S.autoCombat && foesInSight()) startCombat();
  else if (S.mode === 'combat') {
    if (!S.mons.some(m => m.awake)) return endCombat();
    const e = S.order[S.cur];
    if (!e || e.k !== 'h' || e.id !== h.id) return;
    if (h.down && h.t && h.t.ds) return advance();
    if (h.down || h.dead || h.x < 0) return advance();
    if (h.t && h.t.act && !(h.t.atk > 0) && h.t.mv <= 0 && (h.t.bonus || !hasBonusLeft(h))) advance();
  }
}
function chatLine(w, t, c, seat) { S.chat.push({ w, t, c, s: seat == null ? -1 : seat, at: Date.now() }); if (S.chat.length > 60) S.chat.splice(0, S.chat.length - 60); }

function doJoin(a, by) {
  if (!by) return false;
  if (S.heroes.some(h => h.owner === by && by !== 'local')) return false;
  if (S.heroes.length >= MAX_HEROES) return false;
  const h = makeHero(a, by);
  if (!h) return false;
  S.heroes.push(h);
  if (S.startLvl > 1) { h.xp = 0; gainXp(h, XPT[S.startLvl - 1], 0, true); h.hp = h.hpMax; h.hd = h.lvl; }
  const p = freeSpotNear(S.spawn[0], S.spawn[1]);
  if (p) { h.x = p[0]; h.y = p[1]; }
  logS(`${h.name} the ${RACES[h.race].name.toLowerCase()} ${CLASSES[h.cls].name.toLowerCase()} joins the party${h.lvl > 1 ? ` at level ${h.lvl}` : ''}.`, 'loot');
  fx({ k: 'boom', x: h.x, y: h.y, c: SEAT_COL[h.seat], n: 14, d: 0 });
  if (S.mode === 'combat') S.order.push({ k: 'h', id: h.id, i: d(20) + mod(abl(h, 'dex')) });
  updateVision();
  return true;
}
function racialScores(base, race) {
  const R = RACES[race], ab = { ...base };
  for (const k in R.bonus) ab[k] = Math.min(20, ab[k] + R.bonus[k]);
  if (R.plus2) { const order = ABIL.filter(k => k !== 'cha').sort((x, y) => base[y] - base[x]); for (const k of order.slice(0, 2)) ab[k] = Math.min(20, ab[k] + 1); }
  return ab;
}
function hpPerLevel(cls, race) { return (RACES[race].hpLvl || 0) + (cls === 'sorcerer' ? 1 : 0); }
function makeHero(a, owner) {
  const cls = CLASSES[a.cls] ? a.cls : null; if (!cls) return null;
  const race = RACES[a.race] ? a.race : 'human';
  const C = CLASSES[cls];
  const base = {};
  for (const k of ABIL) { const v = Math.round(Number(a.ab && a.ab[k])); if (!(v >= 3 && v <= 18)) return null; base[k] = v; }
  const ab = racialScores(base, race);
  const name = clean(a.name, 20) || C.name;
  const used = new Set(S.heroes.map(h => h.seat));
  let seat = 0; while (used.has(seat)) seat++;
  const hp = Math.max(1, C.hd + mod(ab.con) + hpPerLevel(cls, race));
  const sk = [...new Set([...C.skills, ...(RACES[race].skills || [])])];
  return { id: nid(), seat, owner, name, cls, race, ab, base, lvl: 1, xp: 0, hp, hpMax: hp, tmp: 0, hd: 1, x: -1, y: -1, face: 1,
    inv: C.kit.slice(), eq: C.kit.includes(a.w) ? a.w : C.kit[0], arms: [C.armor], armor: C.armor, shield: C.shield,
    pot: 2, gold: 15, items: [], cd: 0, rage: 0, insp: 0, down: false, dead: false, stable: false, ds: { s: 0, f: 0 }, t: null,
    sk, su: Array(9).fill(0), cond: [], conc: null, used: {}, loh: 5, relent: false, wild: 0, quick: false, aid: 0,
    off: C.shield ? 'shield' : '', wear: { head: null, cloak: null, neck: null, ring1: null, ring2: null, gloves: null, boots: null }, att: [], coins: { cp: 0, sp: 0, ep: 0, pp: 0 }, cons: { pg: 0, ps: 0 } };
}

function doMove(h, x, y) {
  const P = paths(h.x, h.y, moveBudget(h), 'h');
  const k = y * W + x;
  const path = pathTo(P, x, y);
  if (S.mode === 'combat') h.t.mv -= P.dist[k];
  walkPath(h, path);
}
function walkPath(h, path) {
  if (path.length < 2) return;
  const base = fxDelay;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i], [px, py] = path[i - 1];
    spotTraps(h, px, py, base + (i - 1) * 90);
    const known = trapAt(x, y);
    if (known && known.found) { logS(`${h.name} stops short of the ${TRAPS[known.k].nm.toLowerCase()}.`); path = path.slice(0, i); break; }
    if (S.mode === 'combat' && !(h.t && h.t.dis)) {
      for (const m of S.mons.slice()) {
        if (!m.awake || m.ra || noAct(m) || cheb(m, { x: px, y: py }) > 1 || cheb(m, { x, y }) <= 1) continue;
        m.ra = true; h.x = px; h.y = py;
        fxDelay = Math.max(fxDelay, base + (i - 1) * 90);
        logS(`${h.name} leaves ${monName(m)}'s reach: opportunity attack!`, 'bad');
        monsterAttack(m, h);
        if (h.down || h.dead) break;
      }
      if (h.down || h.dead) { path = path.slice(0, i); break; }
    }
    if (x !== path[i - 1][0]) h.face = Math.sign(x - path[i - 1][0]);
    const it = itemAt(x, y);
    if (it) pickUp(h, it, i * 90);
    if (tile(x, y) === '^') {
      const dmg = roll(2, 6);
      logS(`${h.name} wades through lava: ${dmg} fire damage!`, 'bad');
      hurtHero(h, dmg, i * 90, { type: 'fire' });
    }
    if (tile(x, y) === '>' && i === path.length - 1) logS(`${h.name} finds stairs leading down. The DM can take the party deeper.`, 'loot');
    const tr = trapAt(x, y);
    if (tr && !tr.found) { h.x = x; h.y = y; springTrap(h, tr, base + i * 90); path = path.slice(0, i + 1); break; }
    if (h.down || h.dead) { path = path.slice(0, i + 1); break; }
  }
  h.x = path[path.length - 1][0]; h.y = path[path.length - 1][1];
  h.mv = path.slice(-14); h.ms = ++S.fxs; h.md = base;
  fxDelay = Math.max(fxDelay, base + (path.length - 1) * 90);
}
function pickUp(h, it, delay) {
  S.items = S.items.filter(i => i !== it);
  const x = it.x, y = it.y;
  if (it.type === 'coin' && h.coins[it.c] != null) { h.coins[it.c] += it.amt || 0; logS(`${h.name} picks up ${it.amt} ${it.c}.`, 'loot'); fx({ k: 'text', x, y, t: `+${it.amt} ${it.c.toUpperCase()}`, c: '#e8e8e8', d: delay }); }
  else if (it.type === 'potion' && it.n > 1) { h.pot += it.n; logS(`${h.name} picks up ${it.n} potions of healing.`, 'loot'); fx({ k: 'text', x, y, t: `+${it.n} POTIONS`, c: '#e0445a', d: delay }); }
  else if (it.type === 'potion') { h.pot++; logS(`${h.name} pockets a potion of healing.`, 'loot'); fx({ k: 'text', x, y, t: '+POTION', c: '#e0445a', d: delay }); }
  else if (it.type === 'gold') { const g = it.amt || roll(2, 6) + S.depth * 4; h.gold += g; logS(`${h.name} scoops up ${g} gold.`, 'loot'); fx({ k: 'text', x, y, t: `+${g} GP`, c: '#f2c14e', d: delay }); fx({ k: 'boom', x, y, c: '#f2c14e', n: 6, d: delay }); }
  else if (it.type === 'weapon' && WEAPONS[it.w]) giveWeapon(h, it.w, x, y, delay);
  else if (it.type === 'armor' && (ARMOR[it.a] || it.a === 'shield')) giveArmor(h, it.a, x, y, delay);
  else if (it.type === 'wond' && ITEMS[it.k]) giveItem(h, it.k, x, y, delay);
  else if (it.type === 'pg' || it.type === 'ps') { h.cons[it.type] += it.n || 1; logS(`${h.name} pockets a ${CONS[it.type].nm.toLowerCase()}.`, 'loot'); fx({ k: 'text', x, y, t: '+POTION', c: rarCol(CONS[it.type].rar), d: delay }); }
  else if (it.type === 'treasure') { const nm = clean(it.nm, 30) || 'A strange trinket', rar = RARITY[it.rar] ? it.rar : 'rare'; h.items.push({ uid: 'i' + nid(), nm, rar }); logS(`${h.name} finds: ${nm} (${RARITY[rar].nm.toLowerCase()}).`, 'loot'); fx({ k: 'text', x, y, t: 'TREASURE', c: RARITY[rar].col, d: delay }); }
  else if (it.type === 'chest') openChest(h, x, y, delay);
}
const rarCol = k => RARITY[k] ? RARITY[k].col : '#f2c14e';
function giveWeapon(h, w, x, y, delay) {
  if (!h.inv.includes(w)) h.inv.push(w);
  if (h.inv.length > 9) h.inv.splice(h.inv.findIndex(k => k !== h.eq && !WEAPONS[k].spell), 1);
  logS(`${h.name} gets a weapon: ${WEAPONS[w].name} (${dmgText(h, WEAPONS[w])}).`, 'loot');
  fx({ k: 'text', x, y, t: WEAPONS[w].name.toUpperCase(), c: WEAPONS[w].rar ? rarCol(WEAPONS[w].rar) : '#f2c14e', d: delay });
}
function giveArmor(h, a, x, y, delay) {
  if (a === 'shield') { h.shield = 1; if (!h.off) h.off = 'shield'; logS(`${h.name} gets a shield (+2 AC in the off hand).`, 'loot'); }
  else { if (!h.arms.includes(a)) h.arms.push(a); logS(`${h.name} gets ${ARMOR[a].name}. Put it on from the Hero tab.`, 'loot'); }
  fx({ k: 'text', x, y, t: a === 'shield' ? 'SHIELD' : ARMOR[a].name.toUpperCase(), c: a !== 'shield' && ARMOR[a].rar ? rarCol(ARMOR[a].rar) : '#f2c14e', d: delay });
}
function giveItem(h, k, x, y, delay) {
  h.items.push({ uid: 'i' + nid(), k, rar: ITEMS[k].rar });
  logS(`${h.name} gets ${ITEMS[k].nm} (${RARITY[ITEMS[k].rar].nm.toLowerCase()}${ITEMS[k].att ? ', needs attunement' : ''}). Wear it from the Bag tab.`, 'loot');
  fx({ k: 'text', x, y, t: ITEMS[k].nm.toUpperCase(), c: rarCol(ITEMS[k].rar), d: delay });
}
function openChest(h, x, y, delay) {
  fx({ k: 'boom', x, y, c: '#f2c14e', n: 16, d: delay });
  if (rnd(100) < 6 + S.depth * 3) { giveItem(h, pick(Object.keys(ITEMS)), x, y, delay); return; }
  if (rnd(100) < 12) { const t = S.depth >= 4 && rnd(2) ? 'ps' : 'pg'; h.cons[t]++; logS(`${h.name} opens a chest: a ${CONS[t].nm.toLowerCase()}.`, 'loot'); fx({ k: 'text', x, y, t: '+POTION', c: rarCol(CONS[t].rar), d: delay }); return; }
  if (rnd(100) < 15) { const sp = roll(4, 10) * 5, cp = roll(4, 10) * 10; h.coins.sp += sp; h.coins.cp += cp; logS(`${h.name} opens a chest: ${sp} sp and ${cp} cp.`, 'loot'); fx({ k: 'text', x, y, t: `+${sp} SP`, c: '#e8e8e8', d: delay }); return; }
  const r = rnd(100), magic = rnd(100) < 10 + S.depth * 8;
  if (r < 35) giveWeapon(h, magic ? pick(MAGIC_LOOT) : pick(MUNDANE_LOOT), x, y, delay);
  else if (r < 55) giveArmor(h, magic ? pick(MAGIC_ARMOR) : pick(ARMOR_LOOT.concat(['shield'])), x, y, delay);
  else if (r < 75) { h.pot += 2; logS(`${h.name} opens a chest: two potions of healing.`, 'loot'); fx({ k: 'text', x, y, t: '+2 POTIONS', c: '#e0445a', d: delay }); }
  else { const g = 20 + roll(4, 10) * S.depth; h.gold += g; logS(`${h.name} opens a chest: ${g} gold.`, 'loot'); fx({ k: 'text', x, y, t: `+${g} GP`, c: '#f2c14e', d: delay }); }
}

/* ---------- traps ---------- */
const passivePerc = h => 10 + skillMod(h, 'perception');
function spotTraps(h, x, y, delay) {
  for (const t of S.traps || []) {
    if (t.found || t.spent || cheb(t, { x, y }) > 1) continue;
    if (passivePerc(h) >= (t.dc || TRAPS[t.k].dc)) { t.found = true; logS(`${h.name} spots a ${TRAPS[t.k].nm.toLowerCase()}! (passive Perception ${passivePerc(h)})`, 'good'); fx({ k: 'text', x: t.x, y: t.y, t: 'TRAP!', c: TRAPS[t.k].col, d: delay || 0 }); }
  }
}
function springTrap(h, t, delay) {
  const T2 = TRAPS[t.k], dc = t.dc || T2.dc;
  t.found = true; t.spent = true;
  logS(`${h.name} triggers a ${T2.nm.toLowerCase()}!`, 'bad');
  fx({ k: 'boom', x: t.x, y: t.y, c: T2.col, n: 20, d: delay || 0 }); fx({ k: 'text', x: t.x, y: t.y, t: T2.nm.toUpperCase(), c: T2.col, d: delay || 0 });
  fxDelay = Math.max(fxDelay, (delay || 0) + 100);
  if (T2.alarm) {
    logS('A bell clangs somewhere in the dark. Every monster nearby is awake now.', 'bad');
    for (const m of S.mons) if (cheb(m, t) <= 15) { m.awake = true; delCond(m, 'asleep'); }
    return;
  }
  const r = saveRoll(h, T2.sv, dc, T2.nm);
  if (T2.dmg) { const full = roll(T2.dmg[0], T2.dmg[1]), n = r.ok ? (T2.half ? full >> 1 : 0) : full; if (n > 0) hurtHero(h, n, (delay || 0) + 120, { type: T2.dmg[2] }); }
  if (!r.ok && T2.cond && !h.dead) addCond(h, { k: T2.cond, r: 10, by: 0, src: 'trap', sv: T2.end ? { ab: T2.end, dc } : (T2.cond === 'poisoned' ? { ab: 'con', dc } : null) });
}
function doSearch(h) {
  const R = d20r(false, ['poisoned', 'frightened'].some(k => hasCond(h, k)), isLucky(h)), m2 = skillMod(h, 'perception'), tot = R.n + m2;
  rollFx(h, 'Search (Perception)', R, [['Perception', m2]], tot, '', 'check', 0);
  let found = 0;
  for (const t of S.traps || []) if (!t.found && !t.spent && cheb(t, h) <= 4 && tot >= (t.dc || TRAPS[t.k].dc)) { t.found = true; found++; fx({ k: 'text', x: t.x, y: t.y, t: 'TRAP!', c: TRAPS[t.k].col, d: 200 }); }
  logS(`${h.name} searches carefully (Perception ${tot}): ${found ? `${found} trap${found > 1 ? 's' : ''} found!` : 'nothing found.'}`, found ? 'good' : '');
}
function doDisarm(h) {
  const t = (S.traps || []).find(x => x.found && !x.spent && cheb(x, h) <= 1);
  const R = d20r(false, ['poisoned', 'frightened'].some(k => hasCond(h, k)), isLucky(h)), m2 = skillMod(h, 'sleight'), tot = R.n + m2, dc = t.dc || TRAPS[t.k].dc;
  rollFx(h, `Disarm ${TRAPS[t.k].nm.toLowerCase()}`, R, [['Sleight of Hand', m2]], tot, `DC ${dc}`, tot >= dc ? 'pass' : 'fail', 0);
  if (tot >= dc) { t.spent = true; logS(`${h.name} disarms the ${TRAPS[t.k].nm.toLowerCase()} (${tot} vs DC ${dc}).`, 'good'); fx({ k: 'text', x: t.x, y: t.y, t: 'DISARMED', c: '#6fcf7a', d: 200 }); }
  else if (tot <= dc - 5) { logS(`${h.name} fumbles the disarm (${tot} vs DC ${dc}) and sets it off!`, 'bad'); t.found = false; springTrap(h, t, 200); }
  else logS(`${h.name} can't disarm the ${TRAPS[t.k].nm.toLowerCase()} yet (${tot} vs DC ${dc}).`);
}

/* ---------- inventory actions ---------- */
// what = { kind: 'w' weapon | 'a' armor | 'shield' | 'i' item | 'pot' | 'pg' | 'ps' | coin type, key, uid, n }
function itemWhy(h, a) {
  if (h.dead) return `${h.name} has died.`;
  if (a.k === 'equipoff') {
    if (!a.v) return '';
    if (a.v === 'shield') return h.shield ? '' : 'You have no shield.';
    const w = WEAPONS[a.v];
    if (!w || !h.inv.includes(a.v)) return 'You don\'t have that weapon.';
    if (!w.lt || isRanged(w)) return 'Only a light melee weapon fits your off hand.';
    if (a.v === h.eq) return 'That weapon is already in your main hand.';
    return '';
  }
  if (S.mode === 'combat' && (a.k === 'wearitem' || a.k === 'attune')) return 'Swapping worn items takes too long in combat.';
  if (a.k === 'wearitem') {
    if (!h.wear || !(a.slot in h.wear)) return 'Unknown slot.';
    if (!a.uid) return '';
    const it = h.items.find(i => i.uid === a.uid); if (!it || !ITEMS[it.k]) return 'You don\'t have that item.';
    if (ITEMS[it.k].slot !== a.slot.replace(/\d$/, '')) return `${ITEMS[it.k].nm} doesn\'t go there.`;
    return '';
  }
  if (a.k === 'attune') {
    const it = h.items.find(i => i.uid === a.uid); if (!it || !ITEMS[it.k] || !ITEMS[it.k].att) return 'That item doesn\'t need attunement.';
    if (a.on && h.att.includes(a.uid)) return 'Already attuned.';
    if (a.on && h.att.length >= 3) return 'You can be attuned to three items at most. End one first.';
    return '';
  }
  const w = a.what || {};
  if (a.k === 'transfer') {
    const t = heroById(a.t); if (!t || t === h || t.dead) return 'Choose another living hero.';
    if (S.mode === 'combat' && (!isTurn(h) || cheb(h, t) > 1)) return 'In combat, hand things over on your turn to someone next to you.';
  }
  if (a.k === 'drop' && h.x < 0) return 'You are not on the map.';
  if (a.k === 'drop' && S.mode === 'combat' && !isTurn(h)) return 'Wait for your turn.';
  return haveWhy(h, w);
}
function haveWhy(h, w) {
  const n = Math.max(1, Math.round(+w.n || 1));
  if (w.kind === 'w') { if (!h.inv.includes(w.key) || WEAPONS[w.key].spell) return 'You don\'t have that weapon.'; if (w.key === h.eq) return 'Put something else in your main hand first.'; return ''; }
  if (w.kind === 'a') { if (!h.arms.includes(w.key) || ARMOR[w.key].innate) return 'You don\'t have that armor.'; if (w.key === h.armor) return 'Take it off first (wear something else).'; return ''; }
  if (w.kind === 'shield') return h.shield ? '' : 'You have no shield.';
  if (w.kind === 'i') { const it = h.items.find(i => i.uid === w.uid); if (!it) return 'You don\'t have that.'; if (Object.values(h.wear).includes(w.uid)) return 'Take it off first.'; return ''; }
  if (w.kind === 'pot') return h.pot >= n ? '' : 'Not enough potions.';
  if (w.kind === 'pg' || w.kind === 'ps') return h.cons[w.kind] >= n ? '' : 'Not enough potions.';
  if (['cp', 'sp', 'ep', 'gp', 'pp'].includes(w.kind)) return (w.kind === 'gp' ? h.gold : h.coins[w.kind]) >= n ? '' : 'Not enough coins.';
  return 'Choose something to hand over.';
}
// take something out of a hero's pack and return a map item spec for it
function takeOut(h, w) {
  const n = Math.max(1, Math.round(+w.n || 1));
  if (w.kind === 'w') { h.inv.splice(h.inv.indexOf(w.key), 1); if (h.off === w.key) h.off = ''; return { type: 'weapon', w: w.key, label: WEAPONS[w.key].name }; }
  if (w.kind === 'a') { h.arms.splice(h.arms.indexOf(w.key), 1); return { type: 'armor', a: w.key, label: ARMOR[w.key].name }; }
  if (w.kind === 'shield') { h.shield = 0; if (h.off === 'shield') h.off = ''; return { type: 'armor', a: 'shield', label: 'shield' }; }
  if (w.kind === 'i') { const it = h.items.find(i => i.uid === w.uid); h.items = h.items.filter(i => i !== it); h.att = h.att.filter(u => u !== it.uid); return it.k ? { type: 'wond', k: it.k, label: ITEMS[it.k].nm, it } : { type: 'treasure', nm: it.nm, rar: it.rar, label: it.nm, it }; }
  if (w.kind === 'pot') { h.pot -= n; return { type: 'potion', n, label: `${n} ${CONS.pot.nm.toLowerCase()}${n > 1 ? 's' : ''}` }; }
  if (w.kind === 'pg' || w.kind === 'ps') { h.cons[w.kind] -= n; return { type: w.kind, n, label: `${n} ${CONS[w.kind].nm.toLowerCase()}${n > 1 ? 's' : ''}` }; }
  if (w.kind === 'gp') { h.gold -= n; return { type: 'gold', amt: n, label: `${n} gp` }; }
  h.coins[w.kind] -= n; return { type: 'coin', c: w.kind, amt: n, label: `${n} ${w.kind}` };
}
function putIn(t, spec) {
  if (spec.type === 'weapon') { if (!t.inv.includes(spec.w)) t.inv.push(spec.w); }
  else if (spec.type === 'armor') { if (spec.a === 'shield') { t.shield = 1; if (!t.off) t.off = 'shield'; } else if (!t.arms.includes(spec.a)) t.arms.push(spec.a); }
  else if (spec.type === 'wond' || spec.type === 'treasure') t.items.push({ ...spec.it, uid: spec.it.uid || 'i' + nid() });
  else if (spec.type === 'potion') t.pot += spec.n;
  else if (spec.type === 'pg' || spec.type === 'ps') t.cons[spec.type] += spec.n;
  else if (spec.type === 'gold') t.gold += spec.amt;
  else if (spec.type === 'coin') t.coins[spec.c] += spec.amt;
}
function doTransfer(h, a) {
  const t = heroById(a.t), spec = takeOut(h, a.what);
  putIn(t, spec);
  logS(`${h.name} hands ${spec.label} to ${t.name}.`, 'loot');
  fx({ k: 'shot', x0: h.x, y0: h.y, x1: t.x, y1: t.y, c: '#f2c14e', d: 0 });
}
function doDrop(h, a) {
  const spec = takeOut(h, a.what), p = itemAt(h.x, h.y) ? freeItemSpot(h.x, h.y) : [h.x, h.y];
  if (!p) { putIn(h, spec); logS('There is no room to drop it here.'); return; }
  const it = { id: nid(), x: p[0], y: p[1], type: spec.type };
  if (spec.w) it.w = spec.w; if (spec.a) it.a = spec.a; if (spec.k) it.k = spec.k; if (spec.nm) { it.nm = spec.nm; it.rar = spec.rar; }
  if (spec.amt) it.amt = spec.amt; if (spec.c) it.c = spec.c; if (spec.n) it.n = spec.n;
  if (spec.type === 'pg' || spec.type === 'ps' || spec.type === 'potion') it.n = spec.n;
  S.items.push(it);
  logS(`${h.name} drops ${spec.label}.`);
}
function freeItemSpot(x0, y0) { for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = x0 + dx, y = y0 + dy; if (walk(x, y) && tile(x, y) !== '^' && !itemAt(x, y)) return [x, y]; } return null; }
function doWear(h, a) {
  const old = h.wear[a.slot];
  if (a.uid) for (const sl in h.wear) if (h.wear[sl] === a.uid) h.wear[sl] = null;
  h.wear[a.slot] = a.uid || null;
  const it = a.uid && h.items.find(i => i.uid === a.uid);
  if (it) logS(`${h.name} puts on ${ITEMS[it.k].nm}${ITEMS[it.k].att && !h.att.includes(it.uid) ? ' (attune to use it)' : ''}.`);
  else if (old) logS(`${h.name} takes off ${ITEMS[(h.items.find(i => i.uid === old) || {}).k] ? ITEMS[h.items.find(i => i.uid === old).k].nm : 'an item'}.`);
}
function doAttune(h, a) {
  const it = h.items.find(i => i.uid === a.uid);
  if (a.on) { h.att.push(a.uid); logS(`${h.name} spends a short rest attuning to ${ITEMS[it.k].nm}.`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'ATTUNED', c: rarCol(it.rar), d: 0 }); }
  else { h.att = h.att.filter(u => u !== a.uid); logS(`${h.name} ends attunement to ${ITEMS[it.k].nm}.`); }
}

/* ---------- attacks ---------- */
// advantage and disadvantage reasons for an attack from att on def
function attackMods(att, def, ranged) {
  const adv = [], dis = [];
  for (const k of ['outlined', 'guided', 'restrained', 'paralyzed', 'asleep', 'stunned', 'blinded', 'reckless']) if (hasCond(def, k)) adv.push(COND[k].nm.toLowerCase());
  if (hasCond(def, 'prone')) (ranged ? dis : adv).push('prone target');
  if (hasCond(def, 'invisible')) dis.push('invisible target');
  if (hasCond(def, 'hidden')) dis.push('hidden target');
  if (hasCond(def, 'dodging') && !noAct(def)) dis.push('dodging');
  for (const k of ['poisoned', 'frightened', 'restrained', 'blinded', 'prone']) if (hasCond(att, k)) dis.push(COND[k].nm.toLowerCase());
  if (hasCond(att, 'invisible')) adv.push('invisible');
  if (hasCond(att, 'hidden')) adv.push('hidden');
  if (hasCond(att, 'helped')) adv.push('helped');
  if (hasCond(att, 'reckless') && !ranged) adv.push('reckless');
  if (hasCond(att, 'mocked')) dis.push('mocked');
  if (ranged) {
    const foes = isHero(att) ? S.mons : S.heroes.filter(h => !h.down && !h.dead);
    if (foes.some(f => f !== def && f.x >= 0 && cheb(f, att) <= 1 && !noAct(f))) dis.push('enemy next to you');
  }
  return { adv, dis };
}
function dmgAfterDefense(e, n, type) {
  if (!isHero(e)) {
    const M = MON[e.type];
    if (M.imm && M.imm.includes(type)) return 0;
    if (M.res && M.res.includes(type)) return Math.floor(n / 2);
    return n;
  }
  if (e.rage > 0 && ['bludgeoning', 'piercing', 'slashing'].includes(type)) return Math.floor(n / 2);
  const R = RACES[e.race] || {};
  if (R.res && R.res.includes(type)) return Math.floor(n / 2);
  if (itemFx(e, 'res').includes(type)) return Math.floor(n / 2);
  return n;
}
function doAttackAction(h, m) {
  const w = heroWeapon(h);
  let thrown = false;
  if (!isRanged(w) && !(cheb(h, m) <= w.r && (cheb(h, m) <= 1 || los(h.x, h.y, m.x, m.y)))) {
    const ap = approach(h, m, w.r);
    if (ap) { if (S.mode === 'combat') h.t.mv -= ap.c; walkPath(h, pathTo(ap.P, ap.x, ap.y)); }
    else thrown = true;
  }
  if (S.mode === 'combat') {
    if (!h.t.act) { h.t.act = true; h.t.atkd = true; h.t.atk = attacksPer(h, w) - 1; }
    else h.t.atk = Math.max(0, (h.t.atk || 0) - 1);
  }
  if (h.down || h.dead) return;
  heroAttack(h, m, w, { thrown });
}
function heroAttack(h, m, w, o) {
  if (!m || !S.mons.includes(m)) return false;
  breakInvis(h);
  if (w.sv) return cantripSave(h, m, w);
  const M = MON[m.type], ac = monAC(m), dly = fxDelay, ranged = isRanged(w) || !!o.ranged || !!o.thrown;
  const A = attackMods(h, m, ranged);
  if (!m.awake) A.adv.push('unaware');
  if (w.hv && smallRace(h)) A.dis.push('heavy weapon, small hero');
  for (const k of ['hidden', 'helped', 'mocked']) delCond(h, k);
  const R = d20r(A.adv.length > 0, A.dis.length > 0, isLucky(h));
  const mods = w.spell ? [[w.name.split(' ')[0] === 'Eldritch' ? 'CHA' : castAb(h).toUpperCase(), wMod(h, w)], ['Prof', prof(h)]]
    : [[w.stat === 'fin' ? (mod(abl(h, 'dex')) >= mod(abl(h, 'str')) ? 'DEX' : 'STR') : w.stat.toUpperCase(), wMod(h, w)], ['Prof', prof(h)]];
  if (w.plus) mods.push([w.name, w.plus]);
  if (h.cls === 'ranger' && w.rng) mods.push(['Archery', 2]);
  if (hasCond(h, 'magicw') && !w.spell) mods.push(['Magic Weapon', 1]);
  if (hasCond(h, 'blessed')) mods.push(['Bless', d(4)]);
  if (h.insp) { mods.push(['Inspiration', d(h.insp)]); h.insp = 0; }
  const total = R.n + mods.reduce((t, m2) => t + m2[1], 0);
  let crit = R.n >= (h.cls === 'fighter' && h.lvl >= 15 ? 18 : critOn(h));
  const fumble = R.n === 1, hit = !fumble && (crit || total >= ac);
  if (hit && cheb(h, m) <= 1 && (hasCond(m, 'paralyzed') || hasCond(m, 'asleep'))) crit = true;
  delCond(m, 'guided');
  if (m.x !== h.x) h.face = Math.sign(m.x - h.x);
  const label = (o.label || w.name) + (o.thrown ? ' (thrown)' : '');
  rollFx(h, `${label} → ${monName(m)}`, R, mods, total, `AC ${ac}`, crit && hit ? 'crit' : fumble ? 'fumble' : hit ? 'hit' : 'miss', dly);
  if (ranged) { fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: shotColor(w.dt), d: dly }); fx({ k: 'pose', id: 'h' + h.id, p: w.spell ? 'cast' : 'atk', d: dly }); }
  else fx({ k: 'lunge', id: 'h' + h.id, dx: Math.sign(m.x - h.x), dy: Math.sign(m.y - h.y), d: dly });
  const why = (A.adv.length && !A.dis.length ? ` (advantage: ${A.adv.join(', ')})` : '') + (A.dis.length && !A.adv.length ? ` (disadvantage: ${A.dis.join(', ')})` : '');
  const rollTxt = `d20 ${diceTxt(R)}${modTxt(mods)} = ${total} vs AC ${ac}${why}`;
  if (!hit) {
    logS(`${h.name} → ${monName(m)} (${label}): ${rollTxt}. ${fumble ? 'Natural 1, a miss!' : 'Miss.'}${o.smite ? ' No slot spent.' : ''}`, 'you');
    fx({ k: 'text', x: m.x, y: m.y, t: 'MISS', c: '#9a8fb0', d: dly + 120 });
    fxDelay += 260;
    return false;
  }
  const mult = crit ? 2 : 1, dc = wDice(h, w);
  const parts = [];
  const abMod = w.spell ? (w === WEAPONS.eldritch && h.cls === 'warlock' && h.lvl >= 2 ? castMod(h) : 0) : o.off ? Math.min(0, wMod(h, w)) + (w.plus || 0) : wMod(h, w) + (w.plus || 0);
  const brutal = crit && h.cls === 'barbarian' && !ranged && !w.spell ? (h.lvl >= 17 ? 3 : h.lvl >= 13 ? 2 : h.lvl >= 9 ? 1 : 0) : 0;
  parts.push({ n: roll(dc[0] * mult + brutal, dc[1]) + abMod + (hasCond(h, 'magicw') && !w.spell ? 1 : 0), t: w.dt, lbl: '' });
  if (hasCond(h, 'favored') && !w.spell) parts.push({ n: roll(mult, 4), t: 'radiant', lbl: 'divine favor' });
  if (w.extra && (!w.extra[3] || M.undead)) parts.push({ n: roll(w.extra[0] * mult, w.extra[1]), t: w.extra[2], lbl: w.extra[2] });
  if (h.rage > 0 && !ranged && !w.spell) parts.push({ n: 2, t: w.dt, lbl: 'rage' });
  if (h.cls === 'cleric' && M.undead) parts.push({ n: roll(mult, 6), t: 'radiant', lbl: 'radiant vs undead' });
  if (m.hex === h.id) parts.push({ n: roll(mult, 6), t: 'necrotic', lbl: 'hex' });
  if ((m.cond || []).some(c => c.k === 'marked' && c.by === h.id) && !w.spell) parts.push({ n: roll(mult, 6), t: w.dt, lbl: 'hunter\'s mark' });
  if (o.extra) parts.push({ n: roll(o.extra[0] * mult, o.extra[1]), t: o.extra[2], lbl: o.extra[2] });
  if (h.cls === 'paladin' && h.lvl >= 11 && !ranged && !w.spell) parts.push({ n: roll(mult, 8), t: 'radiant', lbl: 'improved smite' });
  if (h.cls === 'cleric' && h.lvl >= 8 && !w.spell && !(h.t && h.t.dstr)) { parts.push({ n: roll(mult * (h.lvl >= 14 ? 2 : 1), 8), t: 'radiant', lbl: 'divine strike' }); if (h.t) h.t.dstr = true; }
  if (h.cls === 'ranger' && h.lvl >= 3 && !w.spell && m.hp < monMax(m) && !(h.t && h.t.cs)) { parts.push({ n: roll(mult, 8), t: w.dt, lbl: 'colossus slayer' }); if (h.t) h.t.cs = true; }
  if (o.smite) {
    useSlot(h, o.smite);
    const n = 2 + (o.smite - 1) + (M.undead ? 1 : 0);
    parts.push({ n: roll(Math.min(5, n) * mult, 8), t: 'radiant', lbl: `smite (${ord(o.smite)}-level slot)` });
    fx({ k: 'boom', x: m.x, y: m.y, c: '#fff1b0', n: 14, d: dly + 160 });
  }
  if (h.cls === 'rogue' && (w.stat === 'fin' || w.rng) && !w.spell && !(h.t && h.t.sneak) && R.mode !== 'dis') {
    const ally = S.heroes.some(o2 => o2 !== h && !o2.down && !o2.dead && cheb(o2, m) <= 1);
    if (ally || R.mode === 'adv' || !m.awake) { const n = Math.ceil(h.lvl / 2); parts.push({ n: roll(n * mult, 6), t: w.dt, lbl: 'sneak attack' }); if (h.t) h.t.sneak = true; }
  }
  let dmg = 0; const notes = [];
  for (const p of parts) { const v = dmgAfterDefense(m, Math.max(0, p.n), p.t); dmg += v; if (p.lbl) notes.push(`${v} ${p.lbl}`); if (v === 0 && p.n > 0) notes.push(`immune to ${p.t}`); }
  dmg = Math.max(parts[0].n > 0 && dmgAfterDefense(m, 1, parts[0].t) ? 1 : 0, dmg);
  logS(`${h.name} → ${monName(m)} (${label}): ${rollTxt}. ${crit ? 'CRITICAL HIT' : 'Hit'} for ${dmg}${notes.length ? ` (incl. ${notes.join(', ')})` : ''}.`, crit ? 'good' : 'you');
  if ((w.dt === 'fire' || (w.extra && w.extra[2] === 'fire')) && M.regen) m.burn = true;
  if (w.noreact) m.ra = true;
  hurtMonster(m, dmg, crit, dly + (ranged ? 160 : 90), h);
  fxDelay += 260;
  return true;
}
function breakInvis(h) { if (h.cond) h.cond = h.cond.filter(c => !(c.k === 'invisible' && !c.keep)); }
// cantrips like Sacred Flame: the target saves instead of you rolling to hit
function cantripSave(h, m, w) {
  const dly = fxDelay, dc = spellDC(h);
  fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: shotColor(w.dt), d: dly }); fx({ k: 'pose', id: 'h' + h.id, p: 'cast', d: dly });
  logS(`${h.name} casts ${w.name} at ${monName(m)} (${w.sv.toUpperCase()} save DC ${dc}).`, 'you');
  const r = saveRoll(m, w.sv, dc, w.name, { magic: 1, show: 1 });
  if (r.ok) { fx({ k: 'text', x: m.x, y: m.y, t: 'SAVED', c: '#9a8fb0', d: dly + 160 }); fxDelay += 260; return false; }
  const dcs = wDice(h, w), n = dmgAfterDefense(m, roll(dcs[0], dcs[1]), w.dt);
  logS(`${w.name} deals ${n} ${w.dt}${w.mock ? ', and the target has disadvantage on its next attack' : ''}.`, 'you');
  if (w.mock && S.mons.includes(m)) addCond(m, { k: 'mocked', r: 2, by: h.id, src: 'mock' });
  hurtMonster(m, n, false, dly + 160, h);
  fxDelay += 260;
  return true;
}
// another light melee weapon to attack with as a bonus action (two-weapon fighting)
function offhandWeapon(h) {
  const main = heroWeapon(h);
  if (!main || !main.lt || isRanged(main) || h.wild || !h.off || h.off === 'shield') return null;
  const w = WEAPONS[h.off];
  return w && w.lt && !isRanged(w) && h.inv.includes(h.off) ? w : null;
}
function econWhy(h, bonus) {
  if (S.mode !== 'combat' || !h.t) return '';
  return bonus ? (h.t.bonus ? 'You already used your bonus action.' : '') : (h.t.act ? 'You already used your action this turn.' : '');
}
function basicWhy(h, a) {
  if (a.b && !(h.cls === 'rogue' && h.lvl >= 2) && a.k !== 'off') return 'Only rogues (level 2+) can do that as a bonus action.';
  const bonus = !!a.b || a.k === 'off';
  if (!['hide', 'search', 'disarm'].includes(a.k) && S.mode !== 'combat') return 'That only matters in combat.';
  if (a.b && ['search', 'disarm'].includes(a.k)) return 'That takes your action.';
  if (a.k === 'disarm' && !(S.traps || []).some(x => x.found && !x.spent && cheb(x, h) <= 1)) return 'Stand next to a trap you have found.';
  const e = econWhy(h, bonus); if (e) return e;
  if (a.k === 'help') { const t = heroById(a.t); if (!t || t === h || t.down || t.dead) return 'Choose a standing ally next to you.'; if (cheb(h, t) > 1) return 'Stand next to the ally you help.'; }
  if (a.k === 'hide' && S.mons.some(m => m.awake && !noAct(m) && cheb(m, h) <= 1)) return 'An enemy is right next to you. You can\'t hide.';
  if (a.k === 'off') {
    if (!(h.t && h.t.atkd)) return 'Take the Attack action with your main weapon first.';
    const w2 = offhandWeapon(h); if (!w2) return 'Put a light weapon in your off hand (Bag tab), with a light weapon in your main hand.';
    const m = monById(a.t); if (!m) return 'Choose a monster.';
    if (cheb(h, m) > 1) return 'Your off-hand weapon needs it next to you.';
  }
  return '';
}
function doBasic(h, a) {
  const bonus = !!a.b || a.k === 'off';
  if (S.mode === 'combat' && h.t) { if (bonus) h.t.bonus = true; else h.t.act = true; }
  const via = a.b ? ' (Cunning Action)' : '';
  switch (a.k) {
    case 'dash': h.t.mv += heroSpeed(h); logS(`${h.name} dashes${via}.`); break;
    case 'disengage': h.t.dis = true; logS(`${h.name} disengages${via}: no opportunity attacks this turn.`); fx({ k: 'text', x: h.x, y: h.y, t: 'DISENGAGE', c: '#5ab8ff', d: 0 }); break;
    case 'dodge': addCond(h, { k: 'dodging', r: 2, by: 0, src: 'act' }); logS(`${h.name} takes the Dodge action.`); fx({ k: 'text', x: h.x, y: h.y, t: 'DODGE', c: '#5ab8ff', d: 0 }); break;
    case 'help': { const t = heroById(a.t); addCond(t, { k: 'helped', r: 2, by: h.id, src: 'act' }); logS(`${h.name} helps ${t.name}: advantage on their next attack.`, 'good'); fx({ k: 'text', x: t.x, y: t.y, t: 'HELPED', c: '#6fcf7a', d: 0 }); break; }
    case 'hide': {
      const R = d20r(itemFx(h, 'stealth').length > 0, false, isLucky(h)), m2 = skillMod(h, 'stealth'), tot = R.n + m2;
      const watchers = S.mons.filter(m => m.awake && !noAct(m) && cheb(m, h) <= 12 && los(m.x, m.y, h.x, h.y));
      const dc = Math.max(10, ...watchers.map(m => 10 + ((MON[m.type].sv || {}).wis || 0)));
      const ok = tot >= dc;
      rollFx(h, `Stealth to hide${via}`, R, [['Stealth', m2]], tot, `passive Perception ${dc}`, ok ? 'pass' : 'fail', 0);
      logS(`${h.name} tries to hide${via}: d20 ${R.n}${sign(m2)} = ${tot} vs passive Perception ${dc}. ${ok ? 'Hidden!' : 'Spotted.'}`, ok ? 'good' : 'bad');
      if (ok) addCond(h, { k: 'hidden', r: 10, by: 0, src: 'act' });
      break;
    }
    case 'off': heroAttack(h, monById(a.t), offhandWeapon(h), { off: 1, label: `Off-hand ${offhandWeapon(h).name}` }); break;
    case 'search': doSearch(h); break;
    case 'disarm': doDisarm(h); break;
  }
}
function featWhy(h, a) {
  const F = featOf(h, a.f); if (!F) return 'Unknown feature.';
  if (h.lvl < F.lvl) return `${F.nm} unlocks at level ${F.lvl}.`;
  if (F.rest && h.used[F.k]) return `${F.nm} comes back after a ${F.rest} rest.`;
  if (!F.free) { const e = econWhy(h, F.bonus); if (e) return e; }
  if (F.k === 'secondwind' && h.hp >= h.hpMax) return 'You are not hurt.';
  if (F.k === 'reckless') { if (S.mode !== 'combat') return 'Only in combat.'; if (h.t && h.t.atkd) return 'Decide before your first attack this turn.'; if (hasCond(h, 'reckless')) return 'You are already attacking recklessly.'; }
  if (F.k === 'frenzy') { if (!(h.rage > 0)) return 'Only while raging.'; const m = monById(a.t); if (!m) return 'Choose a monster.'; const w = heroWeapon(h); if (isRanged(w)) return 'Needs a melee weapon.'; if (cheb(h, m) > w.r) return 'Get within reach first.'; }
  if (F.k === 'turnundead' && !S.mons.some(m => MON[m.type].undead && cheb(m, h) <= 6)) return 'No undead within 30 ft.';
  return '';
}
function doFeat(h, a) {
  const F = featOf(h, a.f);
  if (S.mode === 'combat' && h.t && !F.free) { if (F.bonus) h.t.bonus = true; else h.t.act = true; }
  if (F.rest) h.used[F.k] = true;
  switch (F.k) {
    case 'secondwind': healHero(h, d(10) + h.lvl, 0, 'Second Wind'); fx({ k: 'text', x: h.x, y: h.y, t: 'SECOND WIND', c: '#6fcf7a', d: 0 }); break;
    case 'reckless': addCond(h, { k: 'reckless', r: 2, by: 0, src: 'feat' }); logS(`${h.name} attacks recklessly!`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'RECKLESS', c: '#e0445a', d: 0 }); break;
    case 'frenzy': heroAttack(h, monById(a.t), heroWeapon(h), { label: 'Frenzy' }); break;
    case 'turnundead': {
      const dc = spellDC(h), cr = h.lvl >= 17 ? 4 : h.lvl >= 14 ? 3 : h.lvl >= 11 ? 2 : h.lvl >= 8 ? 1 : h.lvl >= 5 ? 0.5 : -1;
      logS(`${h.name} presents a holy symbol: Turn Undead! (WIS save DC ${dc})`, 'good');
      fx({ k: 'boom', x: h.x, y: h.y, c: '#fff1b0', n: 30, r: 3, d: 0 });
      fxDelay = 200;
      for (const m of S.mons.filter(m => MON[m.type].undead && cheb(m, h) <= 6)) {
        const r = saveRoll(m, 'wis', dc, 'Turn Undead', { magic: 1 });
        if (r.ok) continue;
        const mcr = MON[m.type].cr.includes('/') ? 1 / +MON[m.type].cr.split('/')[1] : +MON[m.type].cr;
        if (mcr <= cr) { logS(`${monName(m)} crumbles to dust!`, 'good'); hurtMonster(m, m.hp, false, fxDelay, h); }
        else { addCond(m, { k: 'frightened', r: 10, by: h.id, src: 'turn' }); fx({ k: 'text', x: m.x, y: m.y, t: 'TURNED', c: '#fff1b0', d: fxDelay }); }
        fxDelay += 90;
      }
      break;
    }
  }
}
function shotColor(dt) { return { fire: '#ffb347', force: '#c78bff', radiant: '#fff1b0', psychic: '#ff7ad9', cold: '#9fe8ff', lightning: '#bfe4ff', thunder: '#d8c8ff', necrotic: '#7dff9a' }[dt] || '#dfe6ee'; }
function hurtMonster(m, dmg, crit, delay, by) {
  if (!S.mons.includes(m)) return;
  const M = MON[m.type];
  m.hp -= dmg; m.awake = true;
  if (M.phases && M.phases.length && m.hp > 0) bossPhase(m);
  if (dmg > 0 && hasCond(m, 'asleep')) { delCond(m, 'asleep'); logS(`${monName(m)} wakes up!`); }
  if (dmg > 0 && hasCond(m, 'entranced')) { delCond(m, 'entranced'); logS(`${monName(m)} snaps out of the trance.`); }
  fx({ k: 'hit', id: 'm' + m.id, x: m.x, y: m.y, n: dmg, crit: !!crit, c: M.col, d: delay });
  if (m.hp > 0) return;
  S.mons = S.mons.filter(o => o !== m);
  if (!S.kills) S.kills = {};
  for (const key of ['*', m.type, ...(m.nm ? ['n:' + m.nm.toLowerCase()] : [])]) S.kills[key] = (S.kills[key] || 0) + 1;
  fx({ k: 'die', x: m.x, y: m.y, c: M.col, d: delay + 60, big: !!M.boss });
  if (by && by.cls === 'warlock' && !by.down) { const n = Math.max(1, mod(abl(by, 'cha')) + by.lvl); if (n > by.tmp) { by.tmp = n; logS(`${by.name} gains ${n} temporary HP (Dark One's Blessing).`); } }
  const living = onMap().filter(h => !h.down);
  const share = Math.floor(M.xp / Math.max(1, living.length));
  logS(`${monName(m)} is slain${by ? ` by ${by.name}` : ''}! ${M.xp} XP, ${share} each.`, 'good');
  for (const h of living) gainXp(h, share, delay + 200);
  if (!M.boss && rnd(100) < 30 && !itemAt(m.x, m.y)) S.items.push({ id: nid(), type: 'gold', x: m.x, y: m.y });
  if (M.boss) {
    S.items.push({ id: nid(), type: 'treasure', x: m.x, y: m.y, nm: 'The Ember Crown', rar: 'legendary' });
    logS('The dragon falls. Its hoard glitters in the firelight.', 'loot');
    fx({ k: 'shake', ms: 600, d: delay });
  }
}
function bossPhase(m) {
  const M = MON[m.type];
  m.ph = m.ph || 0;
  while (m.ph < M.phases.length && m.hp <= monMax(m) * M.phases[m.ph].at) {
    const P = M.phases[m.ph++];
    m.atkB = (m.atkB || 0) + (P.atk || 0);
    logS(`${monName(m)} enters a new phase${P.banner ? `: ${P.banner}` : ''}!`, 'bad');
    fx({ k: 'banner', t: (P.banner || `${monName(m)} rages`).toUpperCase().slice(0, 28), d: 200 });
    fx({ k: 'boom', x: m.x, y: m.y, c: M.col, n: 40, r: 2, d: 200 }); fx({ k: 'shake', ms: 300, d: 200 });
    if (P.heal) { m.hp = Math.min(monMax(m), m.hp + P.heal); fx({ k: 'heal', x: m.x, y: m.y, n: P.heal, d: 300 }); }
    if (P.summon && MON[P.summon] && !MON[P.summon].phases) for (let i = 0; i < Math.min(6, P.n || 0); i++) { const p = freeSpotNear(m.x, m.y); if (!p) break; const s2 = addMon(P.summon, p[0], p[1], {}); s2.awake = true; fx({ k: 'boom', x: p[0], y: p[1], c: MON[P.summon].col, n: 10, d: 300 + i * 80 }); }
  }
}
// legendary actions: a boss strikes at the end of a hero's turn
function legendary() {
  if (!S.autoMon) return;
  for (const m of S.mons.slice()) {
    const M = MON[m.type];
    if (!M.leg || !m.awake || noAct(m) || (m.leg != null && m.leg <= 0)) continue;
    if (m.leg == null) m.leg = M.leg;
    const foes = conscious().filter(h => h.x >= 0 && (cheb(m, h) <= 1 || (M.r > 1 && cheb(m, h) <= M.r && los(m.x, m.y, h.x, h.y))));
    if (!foes.length) continue;
    m.leg--;
    logS(`${monName(m)} takes a legendary action!`, 'bad');
    fxDelay = Math.max(fxDelay, 200);
    monsterAttack(m, foes.sort((a, b) => a.hp - b.hp)[0]);
    if (!conscious().length) return;
  }
}
function gainXp(h, n, delay, quiet) {
  h.xp += n;
  while (h.lvl < 20 && h.xp >= XPT[h.lvl]) {
    const before = maxSlotLv(h);
    h.lvl++;
    const C = CLASSES[h.cls], gain = Math.max(1, (C.hd >> 1) + 1 + mod(abl(h, 'con')) + hpPerLevel(h.cls, h.race));
    h.hpMax += gain; if (!h.down) h.hp = Math.min(h.hpMax, h.hp + gain);
    h.hd = Math.min(h.lvl, h.hd + 1); h.loh += 5;
    let extra = '';
    if ([4, 8, 12, 16, 19].includes(h.lvl)) { const k = C.prim.find(p => h.ab[p] < 20); if (k) { h.ab[k] = Math.min(20, h.ab[k] + 2); extra = `, +2 ${ABN[k]}`; } }
    const after = maxSlotLv(h);
    if (after > before) extra += `, ${ord(after)}-level spells`;
    if (!quiet) {
      logS(`${h.name} reaches level ${h.lvl}! +${gain} max HP${extra}.`, 'loot');
      fx({ k: 'text', x: h.x, y: h.y, t: 'LEVEL UP', c: '#6fcf7a', d: delay || 0 });
      fx({ k: 'boom', x: h.x, y: h.y, c: '#f2c14e', n: 18, d: delay || 0 });
    }
  }
}
function hurtHero(h, dmg, delay, o) {
  o = o || {};
  if (h.dead) return;
  dmg = dmgAfterDefense(h, dmg, o.type || '');
  if (h.down) {
    if (h.stable) h.stable = false;
    h.ds.f += o.crit ? 2 : 1;
    logS(`${h.name} takes damage while dying: ${o.crit ? 'two death save failures' : 'a death save failure'} (${h.ds.f}/3).`, 'bad');
    fx({ k: 'hit', id: 'h' + h.id, x: h.x, y: h.y, n: dmg, c: '#e0445a', hero: 1, d: delay });
    if (h.ds.f >= 3) die(h, delay);
    return;
  }
  if (h.tmp > 0) {
    const soak = Math.min(h.tmp, dmg); h.tmp -= soak; dmg -= soak;
    if (h.wild > 0 && h.tmp <= 0) { h.wild = 0; logS(`${h.name} drops out of beast form.`); }
  }
  if (dmg > 0 && hasCond(h, 'asleep')) { delCond(h, 'asleep'); logS(`${h.name} wakes up!`); }
  if (dmg > 0 && hasCond(h, 'entranced')) { delCond(h, 'entranced'); logS(`${h.name} snaps out of the trance.`); }
  h.hp -= dmg;
  fx({ k: 'hit', id: 'h' + h.id, x: h.x, y: h.y, n: dmg, c: '#e0445a', hero: 1, crit: !!o.crit, d: delay });
  if (h.hp > 0) { if (h.conc && dmg > 0) concCheck(h, dmg, delay); return; }
  const over = -h.hp;
  if ((RACES[h.race] || {}).relent && !h.relent && over < h.hpMax) {
    h.hp = 1; h.relent = true;
    logS(`${h.name} refuses to fall! Relentless Endurance leaves them at 1 HP.`, 'good');
    fx({ k: 'text', x: h.x, y: h.y, t: 'RELENTLESS', c: '#f2c14e', d: delay });
    return;
  }
  h.hp = 0;
  endConc(h);
  h.rage = 0; h.wild = 0; h.tmp = 0;
  if (over >= h.hpMax) { logS(`${h.name} takes massive damage.`, 'bad'); die(h, delay); }
  else {
    h.down = true; h.stable = false; h.ds = { s: 0, f: 0 };
    if (itemFx(h, 'stable').length) { h.stable = true; logS(`${h.name} falls unconscious, but the Periapt of Wound Closure keeps them stable.`, 'bad'); }
    else logS(`${h.name} falls unconscious and is dying! Death saves on each turn; healing brings them back.`, 'bad');
  }
  if (!conscious().length) {
    logS('The whole party has fallen. The DM decides what happens next: heal them from the Heroes tools, or start a new campaign.', 'bad');
    for (const t of S.heroes) if (t.down && !t.dead) t.stable = true;
    endCombat(true);
  }
}
function die(h, delay) {
  h.down = true; h.dead = true; h.stable = false; h.hp = 0;
  endConc(h);
  logS(`${h.name} has died. Revivify, or the DM, can bring them back.`, 'bad');
  fx({ k: 'text', x: h.x, y: h.y, t: 'DEAD', c: '#e0445a', d: delay || 0 });
}
function healHero(h, n, delay, src) {
  if (h.dead) return;
  const was = h.down;
  n = Math.max(0, Math.min(h.hpMax - h.hp, n));
  h.hp += n; if (h.hp > 0) { h.down = false; h.stable = false; h.ds = { s: 0, f: 0 }; }
  fx({ k: 'heal', x: h.x, y: h.y, n, d: delay || 0 });
  logS(`${h.name} recovers ${n} HP${src ? ` from ${src}` : ''}${was && !h.down ? ' and gets back up' : ''}.`, 'good');
}
function deathSave(h) {
  h.t.ds = true;
  const R = d20r(false, false, isLucky(h));
  let res;
  if (R.n === 20) { res = 'crit'; h.hp = 1; h.down = false; h.ds = { s: 0, f: 0 }; logS(`${h.name}'s death save: natural 20! They surge back with 1 HP.`, 'good'); }
  else if (R.n === 1) { res = 'fumble'; h.ds.f += 2; logS(`${h.name}'s death save: natural 1. Two failures (${h.ds.f}/3).`, 'bad'); }
  else if (R.n >= 10) { res = 'pass'; h.ds.s++; logS(`${h.name}'s death save: ${R.n}. Success (${h.ds.s}/3).`, 'good'); }
  else { res = 'fail'; h.ds.f++; logS(`${h.name}'s death save: ${R.n}. Failure (${h.ds.f}/3).`, 'bad'); }
  rollFx(h, 'Death save', R, [], R.n, 'DC 10', res, 0);
  if (h.ds.f >= 3) die(h, 200);
  else if (h.ds.s >= 3) { h.stable = true; logS(`${h.name} is stable, unconscious at 0 HP.`, 'good'); }
}
function doPotion(h, t, pk) {
  pk = CONS[pk] ? pk : 'pot';
  if (pk === 'pot') h.pot--; else h.cons[pk]--;
  if (S.mode === 'combat') h.t.act = true;
  const P = CONS[pk];
  healHero(t, roll(P.heal[0], P.heal[1]) + P.heal[2], 0, t === h ? `a ${P.nm.toLowerCase()}` : `${h.name}'s ${P.nm.toLowerCase()}`);
}
// saving throw for a hero or monster. o.magic: from a spell (gnome cunning)
function saveRoll(e, ab, dc, lbl, o) {
  o = o || {};
  const adv = [], dis = [];
  if (ab === 'dex' && hasCond(e, 'restrained')) dis.push('restrained');
  if (ab === 'dex' && hasCond(e, 'dodging') && !noAct(e)) adv.push('dodging');
  if (ab === 'dex' && isHero(e) && e.cls === 'barbarian' && e.lvl >= 2 && !hasCond(e, 'blinded') && !noAct(e)) adv.push('danger sense');
  if (isHero(e) && o.magic && (RACES[e.race] || {}).cunning && ['int', 'wis', 'cha'].includes(ab)) adv.push('gnome cunning');
  const R = d20r(adv.length > 0, dis.length > 0, isLucky(e));
  const mods = [[ab.toUpperCase(), isHero(e) ? mod(abl(e, ab)) : saveMod(e, ab)]];
  if (isHero(e) && saveProf(e, ab)) mods.push(['Prof', prof(e)]);
  if (hasCond(e, 'blessed')) mods.push(['Bless', d(4)]);
  if (isHero(e) && e.insp) { mods.push(['Inspiration', d(e.insp)]); e.insp = 0; }
  if (isHero(e)) for (const b of itemFx(e, 'save')) mods.push(['Item', b]);
  if (isHero(e)) { const pal = S.heroes.find(p => p.cls === 'paladin' && p.lvl >= 6 && !p.down && !p.dead && p.x >= 0 && cheb(p, e) <= (p.lvl >= 18 ? 6 : 2)); if (pal) mods.push([`${pal.name === e.name ? 'Your' : pal.name + "'s"} aura`, Math.max(1, mod(abl(pal, 'cha')))]); }
  let tot = R.n + mods.reduce((t, m) => t + m[1], 0);
  const autoFail = (ab === 'str' || ab === 'dex') && noAct(e);
  let ok = !autoFail && tot >= dc;
  if (!ok && !autoFail && isHero(e) && e.cls === 'fighter' && e.lvl >= 9 && !e.used.indom) {
    e.used.indom = true;
    const R2 = d20r(false, false, isLucky(e)); const t2 = R2.n + (tot - R.n);
    logS(`${e.name} is Indomitable and rerolls: d20 ${R2.n} = ${t2}.`, 'good');
    R.n = R2.n; R.dice = [R2.n]; R.mode = ''; tot = t2; ok = tot >= dc;
  }
  if (isHero(e) || o.show) rollFx(e, `${ab.toUpperCase()} save: ${lbl}`, R, mods, tot, `DC ${dc}`, ok ? 'pass' : 'fail', fxDelay);
  logS(`${entName(e)} ${ab.toUpperCase()} save (${lbl}): ${autoFail ? 'automatic failure' : `d20 ${diceTxt(R)}${modTxt(mods)} = ${tot}`} vs DC ${dc}. ${ok ? 'Saved.' : 'Failed.'}`, isHero(e) ? (ok ? 'good' : 'bad') : 'you');
  return { ok, tot, n: R.n };
}
function concCheck(h, dmg, delay) {
  const dc = Math.max(10, Math.floor(dmg / 2));
  const r = saveRoll(h, 'con', dc, `keep concentration on ${SPELLS[h.conc.sp] ? SPELLS[h.conc.sp].nm : 'a spell'}`);
  if (!r.ok) endConc(h, true);
}
function endConc(h, loud) {
  if (!h.conc) return;
  const k = h.conc.sp;
  for (const e of [...S.heroes, ...S.mons]) if (e.cond) e.cond = e.cond.filter(c => !(c.by === h.id && c.src === k));
  if (loud) logS(`${h.name} loses concentration: ${SPELLS[k] ? SPELLS[k].nm : k} ends.`, 'bad');
  h.conc = null;
}

/* ---------- class abilities ---------- */
function doAbility(h, a) {
  const C = CLASSES[h.cls], ab = C.ab;
  if (S.mode === 'combat' && h.t && !ab.free) { if (ab.bonus) h.t.bonus = true; else h.t.act = true; }
  if (ab.rest) h.used[h.cls] = true;
  else if (ab.cd) { h.cd = ab.cd + (S.mode === 'combat' ? 1 : 0); h._cdTick = true; }
  switch (h.cls) {
    case 'fighter': h.t.act = false; logS(`${h.name} surges with renewed vigor: another action this turn!`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'ACTION SURGE', c: '#f2c14e', d: 0 }); break;
    case 'barbarian': h.rage = 3; logS(`${h.name} flies into a RAGE!`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'RAGE', c: '#e0445a', d: 0 }); fx({ k: 'boom', x: h.x, y: h.y, c: '#e0445a', n: 14, d: 0 }); fx({ k: 'shake', ms: 200, d: 0 }); break;
    case 'rogue': h.t.mv += heroSpeed(h); logS(`${h.name} darts into the shadows (+${heroSpeed(h)} movement).`); break;
    case 'monk': {
      const m = monById(a.t), dc = 8 + prof(h) + mod(abl(h, 'wis'));
      for (let i = 0; i < 2 && S.mons.includes(m); i++) {
        const hit = heroAttack(h, m, WEAPONS.fists, { label: 'Flurry' });
        if (hit && h.lvl >= 3 && S.mons.includes(m) && !hasCond(m, 'prone')) { const r = saveRoll(m, 'dex', dc, 'Open Hand'); if (!r.ok) { addCond(m, { k: 'prone', r: 10, by: h.id, src: 'openhand' }); fx({ k: 'text', x: m.x, y: m.y, t: 'PRONE', c: '#c99a58', d: fxDelay }); } }
      }
      break;
    }
    case 'warlock': { const m = monById(a.t); m.hex = h.id; logS(`${h.name} hexes ${monName(m)}.`); fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: '#b56cff', d: 0 }); fx({ k: 'text', x: m.x, y: m.y, t: 'HEXED', c: '#b56cff', d: 150 }); break; }
    case 'bard': { const t = heroById(a.t); t.insp = h.lvl >= 5 ? 8 : 6; logS(`${h.name} inspires ${t.name}: +1d${t.insp} on their next attack, check or save.`, 'good'); fx({ k: 'text', x: t.x, y: t.y, t: 'INSPIRED', c: '#5ad7ff', d: 0 }); break; }
    case 'ranger': {
      const w = WEAPONS[h.eq].rng ? WEAPONS[h.eq] : WEAPONS.longbow;
      const targets = S.mons.filter(m => Math.abs(m.x - a.x) <= 1 && Math.abs(m.y - a.y) <= 1);
      logS(`${h.name} looses a volley of arrows!`);
      if (!targets.length) { fx({ k: 'shot', x0: h.x, y0: h.y, x1: a.x, y1: a.y, c: '#dfe6ee', d: 0 }); logS('The arrows hit nothing but stone.'); }
      for (const m of targets) heroAttack(h, m, w, { label: 'Volley', ranged: true });
      break;
    }
    case 'cleric': {
      let pool = 5 * h.lvl;
      logS(`${h.name} channels divinity: Preserve Life!`, 'good');
      fx({ k: 'boom', x: h.x, y: h.y, c: '#fff1b0', n: 30, r: 1, d: 0 });
      const hurt = S.heroes.filter(t => !t.dead && t.x >= 0 && cheb(t, h) <= 6 && t.hp < Math.floor(t.hpMax / 2)).sort((p, q) => p.hp / p.hpMax - q.hp / q.hpMax);
      for (const t of hurt) { const n = Math.min(pool, Math.floor(t.hpMax / 2) - t.hp); if (n <= 0) continue; pool -= n; healHero(t, n, 160, 'Preserve Life'); }
      break;
    }
    case 'druid': h.wild = 10; h.tmp = Math.max(h.tmp, 3 * h.lvl); logS(`${h.name} becomes a great beast! (${h.tmp} temporary HP)`, 'good'); fx({ k: 'boom', x: h.x, y: h.y, c: '#7dd36a', n: 20, d: 0 }); fx({ k: 'text', x: h.x, y: h.y, t: 'WILD SHAPE', c: '#7dd36a', d: 0 }); break;
    case 'paladin': { const t = heroById(a.t), n = Math.min(h.loh, t.hpMax - t.hp); h.loh -= n; healHero(t, n, 0, `${h.name}'s Lay on Hands`); fx({ k: 'boom', x: t.x, y: t.y, c: '#fff1b0', n: 10, d: 0 }); break; }
    case 'sorcerer': h.quick = true; logS(`${h.name} quickens their next spell.`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'QUICKENED', c: '#ffb347', d: 0 }); break;
    case 'wizard': {
      let budget = Math.ceil(h.lvl / 2); const got = [];
      for (let lv = Math.min(5, 9); lv >= 1; lv--) while (h.su[lv - 1] > 0 && budget >= lv) { h.su[lv - 1]--; budget -= lv; got.push(ord(lv)); }
      logS(`${h.name} studies their spellbook and recovers ${got.length ? got.join(', ') + '-level slot' + (got.length > 1 ? 's' : '') : 'nothing'}.`, 'good');
      fx({ k: 'text', x: h.x, y: h.y, t: 'ARCANE RECOVERY', c: '#5ab8ff', d: 0 });
      break;
    }
  }
}

/* ---------- spells ---------- */
function castSpell(h, a) {
  const sp = SPELLS[a.sp];
  const lv = CLASSES[h.cls].cast === 'pact' ? pact(h).lv : a.lv;
  const up = lv - sp.lv;
  const bonus = sp.cast === 'b' || h.quick;
  if (h.quick && sp.cast === 'a') h.quick = false;
  if (S.mode === 'combat' && h.t) { if (bonus) h.t.bonus = true; else h.t.act = true; }
  if (sp.res !== 'smite') useSlot(h, lv);
  if (sp.conc) endConc(h);
  breakInvis(h);
  const dly = fxDelay, dc = spellDC(h), col = shotColor(sp.dmg ? sp.dmg[2] : 'radiant');
  if (sp.res !== 'smite') fx({ k: 'pose', id: 'h' + h.id, p: 'cast', d: dly });
  const slotTxt = sp.res === 'smite' ? '' : ` (${ord(lv)}-level slot)`;
  if (sp.res !== 'smite') logS(`${h.name} casts ${sp.nm}${slotTxt}${bonus && sp.cast === 'a' ? ', quickened' : ''}.`, 'you');
  let applied = 0;
  const cond = t => { if (!sp.cond) return; addCond(t, { k: sp.cond.k, r: sp.cond.dur, by: h.id, src: a.sp, sv: sp.cond.end ? { ab: sp.cond.end, dc } : null }); applied++; fx({ k: 'text', x: t.x, y: t.y, t: COND[sp.cond.k].nm.toUpperCase(), c: COND[sp.cond.k].col, d: dly + 300 }); };
  const hurt = (t, n, type, delay, crit) => { if (isHero(t)) hurtHero(t, n, delay, { type, crit }); else hurtMonster(t, dmgAfterDefense(t, n, type), crit, delay, h); };
  switch (sp.res) {
    case 'auto': {
      const m = monById(a.t), darts = sp.n + up;
      let tot = spellBonus(h, sp); for (let i = 0; i < darts; i++) { tot += d(4) + 1; fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: '#c78bff', d: dly + i * 70 }); }
      logS(`${darts} darts streak into ${monName(m)}: ${tot} force.`, 'you');
      hurtMonster(m, dmgAfterDefense(m, tot, 'force'), false, dly + darts * 70 + 120, h);
      fxDelay += darts * 70 + 200;
      break;
    }
    case 'atk': {
      const m0 = monById(a.t), rays = (sp.n || 1) + (sp.n ? up : 0), dice = sp.dmg[0] + (sp.up && !sp.n ? up * sp.up[0] : 0);
      for (let i = 0; i < rays; i++) {
        const m = m0; if (!S.mons.includes(m)) break;
        const A = attackMods(h, m, true);
        const R = d20r(A.adv.length > 0, A.dis.length > 0, isLucky(h));
        const mods = [[castAb(h).toUpperCase(), castMod(h)], ['Prof', prof(h)]];
        if (hasCond(h, 'blessed')) mods.push(['Bless', d(4)]);
        const tot = R.n + mods.reduce((t, x) => t + x[1], 0), ac = monAC(m);
        const crit = R.n === 20, hit = R.n !== 1 && (crit || tot >= ac);
        delCond(m, 'guided');
        fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: col, fat: 1, d: fxDelay });
        rollFx(h, `${sp.nm} → ${monName(m)}`, R, mods, tot, `AC ${ac}`, crit ? 'crit' : R.n === 1 ? 'fumble' : hit ? 'hit' : 'miss', fxDelay);
        if (hit) {
          const n = roll(dice * (crit ? 2 : 1), sp.dmg[1]) + (i === 0 ? spellBonus(h, sp) : 0);
          logS(`${sp.nm}${rays > 1 ? ` ray ${i + 1}` : ''}: d20 ${diceTxt(R)}${modTxt(mods)} = ${tot} vs AC ${ac}. ${crit ? 'CRITICAL HIT' : 'Hit'} for ${n} ${sp.dmg[2]}.`, crit ? 'good' : 'you');
          const dealt = dmgAfterDefense(m, n, sp.dmg[2]);
          hurtMonster(m, dealt, crit, fxDelay + 200, h);
          if (sp.drain && dealt > 0) healHero(h, Math.floor(dealt / 2), fxDelay + 260, sp.nm);
          if (sp.cond && S.mons.includes(m)) cond(m);
        } else logS(`${sp.nm}${rays > 1 ? ` ray ${i + 1}` : ''}: d20 ${diceTxt(R)}${modTxt(mods)} = ${tot} vs AC ${ac}. Miss.`, 'you');
        fxDelay += 260;
      }
      break;
    }
    case 'save': {
      let targets, cx = a.x, cy = a.y;
      if (sp.tgt === 'enemy') { const m = monById(a.t); targets = [m]; cx = m.x; cy = m.y; fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: '#b57bff', d: dly }); }
      else if (sp.tgt === 'aura') { targets = creaturesIn(h.x, h.y, sp.rad).filter(t => t !== h); cx = h.x; cy = h.y; }
      else if (sp.tgt === 'line') { targets = lineCreatures(h, a.x, a.y, sp.r); const cells = lineCells(h.x, h.y, a.x, a.y, sp.r); const end = cells[cells.length - 1] || [a.x, a.y]; fx({ k: 'shot', x0: h.x, y0: h.y, x1: end[0], y1: end[1], c: col, fat: 1, d: dly }); }
      else { targets = creaturesIn(a.x, a.y, sp.rad); fx({ k: 'shot', x0: h.x, y0: h.y, x1: a.x, y1: a.y, c: col, fat: 1, d: dly }); }
      if (sp.tgt !== 'enemy' && sp.tgt !== 'line') { fx({ k: 'boom', x: cx, y: cy, c: col, n: 20 + sp.rad * 14, r: sp.rad, d: dly + 220 }); if (sp.dmg && sp.rad >= 2) fx({ k: 'shake', ms: 120 + sp.rad * 60, d: dly + 220 }); }
      let full = sp.dmg ? roll(sp.dmg[0] + (sp.up && !sp.dmg2 ? up * sp.up[0] : 0), sp.dmg[1]) : 0;
      if (full) full += spellBonus(h, sp);
      const full2 = sp.dmg2 ? roll(sp.dmg2[0] + (sp.up ? up * sp.up[0] : 0), sp.dmg2[1]) : 0;
      if (sp.dmg2) logS(`… plus ${full2} ${sp.dmg2[2]}.`, 'you');
      if (sp.dmg) logS(`${sp.nm} rolls ${full} ${sp.dmg[2]} damage (save DC ${dc}).`, 'you');
      if (!targets.length) logS('It catches no one.');
      fxDelay = dly + 300;
      for (const t of targets) {
        if (sp.hum && !isHero(t) && !MON[t.type].hum) { logS(`${monName(t)} is not a humanoid and is unaffected.`); continue; }
        if (isHero(t) && h.cls === 'wizard' && h.lvl >= 2 && sp.sch === 'Evocation' && sp.dmg) { logS(`${h.name} sculpts the spell around ${t.name}.`, 'good'); continue; }
        const r = saveRoll(t, sp.sv, dc, sp.nm, { magic: 1 });
        let n = sp.dmg ? (r.ok ? (sp.half ? Math.floor(full / 2) : 0) : full) : 0;
        if (sp.dmg && sp.sv === 'dex' && sp.half && hasEvasion(t)) n = r.ok ? 0 : Math.floor(full / 2);
        if (n > 0) hurt(t, n, sp.dmg[2], fxDelay + 60);
        if (sp.dmg2 && (isHero(t) ? !t.dead : S.mons.includes(t))) { const n2 = r.ok ? Math.floor(full2 / 2) : full2; if (n2 > 0) hurt(t, n2, sp.dmg2[2], fxDelay + 90); }
        if (!r.ok) {
          if (sp.cond && (isHero(t) ? !t.down : S.mons.includes(t))) cond(t);
          if (sp.push) pushAway(t, h, sp.push);
        }
        fxDelay += 90;
      }
      break;
    }
    case 'heal': {
      let targets = sp.tgt === 'ally' ? [heroById(a.t)]
        : S.heroes.filter(t => !t.dead && t.x >= 0 && cheb(t, h) <= sp.r && (t.hp < t.hpMax || t.down)).sort((p, q) => p.hp / p.hpMax - q.hp / q.hpMax).slice(0, sp.n);
      for (const t of targets) {
        let n = roll(sp.heal[0] + up * sp.up[0], sp.heal[1]) + castMod(h);
        if (h.cls === 'cleric') n += 2 + lv;
        fx({ k: 'shot', x0: h.x, y0: h.y, x1: t.x, y1: t.y, c: '#6fcf7a', d: dly });
        healHero(t, Math.max(1, n), dly + 160, sp.nm);
      }
      fxDelay += 260;
      break;
    }
    case 'buff': {
      const targets = sp.tgt === 'ally' ? [heroById(a.t)] : sp.tgt === 'self' ? [h]
        : S.heroes.filter(t => !t.dead && !t.down && t.x >= 0 && cheb(t, h) <= sp.r).sort((p, q) => cheb(p, h) - cheb(q, h)).slice(0, sp.n + up);
      for (const t of targets) { cond(t); if (sp.cond.keep) t.cond[t.cond.length - 1].keep = 1; }
      logS(`${targets.map(t => t.name).join(', ')} ${targets.length > 1 ? 'are' : 'is'} now ${COND[sp.cond.k].nm.toLowerCase()}.`, 'good');
      break;
    }
    case 'mark': { const m = monById(a.t); cond(m); logS(`${h.name} marks ${monName(m)} as their quarry.`); fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: '#e0445a', d: dly }); break; }
    case 'sleep': {
      let pool = roll(sp.dice[0] + up * sp.up[0], sp.dice[1]);
      logS(`${sp.nm}: ${pool} HP of creatures fall under it.`, 'you');
      fx({ k: 'boom', x: a.x, y: a.y, c: '#c78bff', n: 40, r: sp.rad, d: dly + 200 });
      const pool0 = pool;
      const cands = creaturesIn(a.x, a.y, sp.rad).filter(t => t !== h && !hasCond(t, 'asleep') && !(isHero(t) && (t.down || (RACES[t.race] || {}).noSleep)) && !(!isHero(t) && MON[t.type].undead)).sort((p, q) => p.hp - q.hp);
      for (const t of cands) { if (t.hp > pool) break; pool -= t.hp; addCond(t, { k: 'asleep', r: 10, by: h.id, src: a.sp }); fx({ k: 'text', x: t.x, y: t.y, t: 'ASLEEP', c: '#9a8fb0', d: dly + 300 }); logS(`${entName(t)} falls asleep.`, isHero(t) ? 'bad' : 'good'); }
      if (pool === pool0) logS('No one nods off.');
      break;
    }
    case 'tele': { const ox = h.x, oy = h.y; fx({ k: 'boom', x: ox, y: oy, c: '#c78bff', n: 14, d: dly }); h.mv = [[ox, oy], [a.x, a.y]]; h.ms = ++S.fxs; h.md = dly; if (a.x !== ox) h.face = Math.sign(a.x - ox); h.x = a.x; h.y = a.y; fx({ k: 'boom', x: a.x, y: a.y, c: '#c78bff', n: 14, d: dly + 100 }); const it = itemAt(a.x, a.y); if (it) pickUp(h, it, 200); break; }
    case 'cure': {
      const t = heroById(a.t), bad = t.cond.filter(c2 => COND[c2.k] && COND[c2.k].bad), gone = sp.all ? bad : bad.slice(0, 1);
      t.cond = t.cond.filter(x => !gone.includes(x));
      logS(`${h.name} cures ${t.name}: no longer ${gone.map(c => COND[c.k].nm.toLowerCase()).join(', ')}.`, 'good'); fx({ k: 'boom', x: t.x, y: t.y, c: '#6fcf7a', n: 10, d: dly }); break;
    }
    case 'tmp': {
      const n = (sp.dice ? roll(sp.dice[0], sp.dice[1]) : 0) + sp.tmp + up * sp.tmpUp;
      h.tmp = Math.max(h.tmp, n);
      if (sp.cond) { addCond(h, { k: sp.cond.k, r: sp.cond.dur, by: h.id, src: a.sp, v: sp.tmp + up * sp.tmpUp }); }
      logS(`${h.name} gains ${n} temporary HP.`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: `+${n} TEMP HP`, c: '#9fe8ff', d: dly }); break;
    }
    case 'aid': {
      const n = 5 * (1 + up);
      const targets = S.heroes.filter(t => !t.dead && t.x >= 0 && cheb(t, h) <= sp.r && !t.aid).sort((p, q) => cheb(p, h) - cheb(q, h)).slice(0, sp.n);
      for (const t of targets) { t.aid = n; t.hpMax += n; healHero(t, n, dly + 120, 'Aid'); }
      logS(`${targets.map(t => t.name).join(', ')} gain ${n} max HP until a long rest.`, 'good'); break;
    }
    case 'guardians': {
      addCond(h, { k: 'guardians', r: sp.cond.dur, by: h.id, src: a.sp, v: { dc, n: sp.dmg[0] + up } }); applied++;
      logS(`Spectral guardians swirl around ${h.name}.`, 'good'); fx({ k: 'boom', x: h.x, y: h.y, c: '#fff1b0', n: 30, r: 3, d: dly }); break;
    }
    case 'revive': { const t = heroById(a.t); spendGold(h, sp.cost); t.dead = false; t.down = false; t.stable = false; t.hp = 1; t.ds = { s: 0, f: 0 }; logS(`${h.name} presses diamonds to ${t.name}'s chest. ${t.name} gasps back to life with 1 HP!`, 'good'); fx({ k: 'boom', x: t.x, y: t.y, c: '#fff1b0', n: 30, d: dly }); fx({ k: 'text', x: t.x, y: t.y, t: 'REVIVIFY', c: '#fff1b0', d: dly }); break; }
    case 'smite': { const m = monById(a.t); heroAttack(h, m, heroWeapon(h), { label: 'Divine Smite', smite: lv }); break; }
  }
  if (sp.conc && applied) h.conc = { sp: a.sp };
}
// Empowered Evocation (wizard 10) and Elemental Affinity (sorcerer 6, fire)
function spellBonus(h, sp) {
  if (h.cls === 'wizard' && h.lvl >= 10 && sp.sch === 'Evocation') return Math.max(0, castMod(h));
  if (h.cls === 'sorcerer' && h.lvl >= 6 && sp.dmg && sp.dmg[2] === 'fire') return Math.max(0, castMod(h));
  return 0;
}
function pushAway(t, from, n) {
  let x = t.x, y = t.y; const dx = Math.sign(t.x - from.x), dy = Math.sign(t.y - from.y);
  for (let i = 0; i < n; i++) { const nx = x + dx, ny = y + dy; if (!passable(nx, ny) || occupied(nx, ny)) break; x = nx; y = ny; }
  if (x === t.x && y === t.y) return;
  t.mv = [[t.x, t.y], [x, y]]; t.ms = ++S.fxs; t.md = fxDelay; t.x = x; t.y = y;
}

/* ---------- monsters ---------- */
function monsterAttack(m, h) {
  const M = MON[m.type], ac = heroAC(h), dly = fxDelay;
  const ranged = M.r > 1 && cheb(m, h) > 1;
  const A = attackMods(m, h, ranged);
  const R = d20r(A.adv.length > 0, A.dis.length > 0, false);
  const atkB = M.atk + (m.atkB || 0);
  const total = R.n + atkB;
  if (h.x !== m.x) m.face = Math.sign(h.x - m.x);
  if (ranged) fx({ k: 'shot', x0: m.x, y0: m.y, x1: h.x, y1: h.y, c: M.spell ? '#ff8a3d' : '#dfe6ee', d: dly });
  else fx({ k: 'lunge', id: 'm' + m.id, dx: Math.sign(h.x - m.x), dy: Math.sign(h.y - m.y), d: dly });
  let crit = R.n === 20;
  const hit = R.n !== 1 && (crit || total >= ac);
  if (hit && cheb(m, h) <= 1 && (hasCond(h, 'paralyzed') || hasCond(h, 'asleep'))) crit = true;
  delCond(h, 'guided');
  rollFx(m, `${monName(m)} → ${h.name}`, R, [['Attack', atkB]], total, `AC ${ac}`, crit && hit ? 'crit' : R.n === 1 ? 'fumble' : hit ? 'hit' : 'miss', dly);
  const why = A.adv.length && !A.dis.length ? ` (advantage: ${A.adv.join(', ')})` : A.dis.length && !A.adv.length ? ` (disadvantage: ${A.dis.join(', ')})` : '';
  if (!hit) {
    logS(`${monName(m)} → ${h.name}: d20 ${diceTxt(R)} + ${atkB} = ${total} vs AC ${ac}${why}. Miss.`);
    fx({ k: 'text', x: h.x, y: h.y, t: 'MISS', c: '#9a8fb0', d: dly + 120 });
  } else {
    let dmg = roll(M.dmg[0] * (crit ? 2 : 1), M.dmg[1]) + M.dmg[2];
    logS(`${monName(m)} → ${h.name}: d20 ${diceTxt(R)} + ${atkB} = ${total} vs AC ${ac}${why}. ${crit ? 'CRITICAL HIT' : 'Hit'} for ${dmg} ${M.dt}.`, 'bad');
    if (h.cls === 'rogue' && h.lvl >= 5 && !h.ra && !noAct(h) && !h.down) { h.ra = true; dmg = Math.floor(dmg / 2); logS(`${h.name} uses Uncanny Dodge: only ${dmg} damage.`, 'good'); fx({ k: 'text', x: h.x, y: h.y, t: 'UNCANNY DODGE', c: '#5ab8ff', d: dly + 60 }); }
    const ag = (h.cond || []).find(c => c.k === 'agathys');
    if (ag && !ranged && h.tmp > 0) { logS(`Frost lashes ${monName(m)}: ${ag.v} cold (Armor of Agathys).`, 'good'); fx({ k: 'shot', x0: h.x, y0: h.y, x1: m.x, y1: m.y, c: '#9fe8ff', d: dly + 120 }); hurtMonster(m, dmgAfterDefense(m, ag.v, 'cold'), false, dly + 200, h); }
    hurtHero(h, dmg, dly + (ranged ? 160 : 90), { type: M.dt, crit });
    if (h.tmp <= 0) delCond(h, 'agathys');
    const oh = M.onhit;
    if (oh && !h.down && !h.dead && !(oh.noElf && h.race === 'elf') && !hasCond(h, oh.k)) {
      fxDelay = dly + 200;
      const r = saveRoll(h, oh.sv, oh.dc, `${monName(m)}'s ${oh.k === 'paralyzed' ? 'paralyzing claws' : oh.k === 'prone' ? 'knockdown' : 'dreadful glare'}`);
      if (!r.ok) { addCond(h, { k: oh.k, r: oh.dur, by: 0, src: m.type, sv: oh.end ? { ab: oh.end, dc: oh.dc } : null }); fx({ k: 'text', x: h.x, y: h.y, t: COND[oh.k].nm.toUpperCase(), c: COND[oh.k].col, d: dly + 300 }); }
    }
  }
  delCond(m, 'mocked');
  fxDelay += 320;
}
function dragonBreath(m, h) {
  const M = MON[m.type], dly = fxDelay, [bn, bs, bt, bdc, bsv] = M.breath, col = bt === 'poison' ? '#8ab544' : '#ff8a3d';
  logS(`${monName(m)} breathes ${bt === 'poison' ? 'a cloud of poison gas' : 'a torrent of fire'}! (${bsv.toUpperCase()} save DC ${bdc})`, 'bad');
  fx({ k: 'shot', x0: m.x, y0: m.y, x1: h.x, y1: h.y, c: col, fat: 1, d: dly });
  fx({ k: 'boom', x: h.x, y: h.y, c: col, n: 40, r: 1, d: dly + 240 }); fx({ k: 'shake', ms: 400, d: dly + 240 });
  const full = roll(bn, bs);
  fxDelay = dly + 260;
  for (const t of S.heroes.filter(t => !t.down && !t.dead && Math.abs(t.x - h.x) <= 1 && Math.abs(t.y - h.y) <= 1)) {
    const r = saveRoll(t, bsv, bdc, `dragon ${bt}`);
    const n = hasEvasion(t) && bsv === 'dex' ? (r.ok ? 0 : full >> 1) : (r.ok ? full >> 1 : full);
    if (n > 0) hurtHero(t, n, fxDelay, { type: bt }); else logS(`${t.name} evades the breath completely.`, 'good');
    fxDelay += 90;
  }
  fxDelay += 400;
}
function monsterTurn(m) {
  const M = MON[m.type];
  if (!S.mons.includes(m) || !m.awake) return;
  if (M.regen && m.hp < monMax(m)) {
    if (!m.burn) { const n = Math.min(M.regen, monMax(m) - m.hp); m.hp += n; logS(`${monName(m)} regenerates ${n} HP.`, 'bad'); fx({ k: 'heal', x: m.x, y: m.y, n, d: fxDelay }); }
    else logS(`${monName(m)}'s burns stop it from regenerating.`);
  }
  m.burn = false;
  for (const g of S.heroes) {
    const c = (g.cond || []).find(x => x.k === 'guardians'); if (!c || g.down || g.dead || cheb(g, m) > 3) continue;
    const r = saveRoll(m, 'wis', c.v.dc, 'Spirit Guardians', { magic: 1 });
    const n = roll(c.v.n, 8); hurtMonster(m, dmgAfterDefense(m, r.ok ? n >> 1 : n, 'radiant'), false, fxDelay, g);
    fx({ k: 'boom', x: m.x, y: m.y, c: '#fff1b0', n: 10, d: fxDelay }); fxDelay += 200;
    if (!S.mons.includes(m)) return;
  }
  if (noAct(m)) { logS(`${monName(m)} is ${condNames(m)} and can't act.`); return; }
  let speed = hasCond(m, 'restrained') ? 0 : M.sp;
  if (hasCond(m, 'prone')) { delCond(m, 'prone'); speed = Math.floor(speed / 2); logS(`${monName(m)} gets up.`); }
  const foes = conscious().filter(h => h.x >= 0 && !(m.cond || []).some(c => c.k === 'charmed' && c.by === h.id) && !(hasCond(h, 'invisible') && cheb(h, m) > 1));
  if (!foes.length) { if (conscious().length) logS(`${monName(m)} hesitates.`); return; }
  const near = arr => arr.slice().sort((a, b) => cheb(m, a) - cheb(m, b) || a.hp - b.hp)[0];
  if (M.breath) {
    if (m.br > 0) m.br--;
    else { const t = near(foes.filter(h => cheb(m, h) <= 6 && los(m.x, m.y, h.x, h.y))); if (t) { dragonBreath(m, t); m.br = 2; return; } }
  }
  const canHit = h => cheb(m, h) <= 1 || (M.r > 1 && cheb(m, h) <= M.r && los(m.x, m.y, h.x, h.y));
  let t = near(foes.filter(canHit));
  if (!t && speed > 0) {
    const goal = near(foes);
    const P = paths(m.x, m.y, 80, 'm');
    let best = null;
    for (const h of foes) for (const [dx, dy] of DIRS8) {
      const x = h.x + dx, y = h.y + dy, k = y * W + x;
      if (x < 0 || y < 0 || x >= W || y >= H || P.dist[k] === Infinity) continue;
      if (occupied(x, y) && !(x === m.x && y === m.y)) continue;
      if (!best || P.dist[k] < best.c) best = { x, y, c: P.dist[k] };
    }
    if (best) {
      const full = pathTo(P, best.x, best.y);
      let used = 0, i = 1;
      for (; i < full.length; i++) {
        const [x, y] = full[i], c = tile(x, y) === '~' ? 2 : 1;
        if (used + c > speed) break;
        used += c;
        if (M.r > 1 && foes.some(h => cheb({ x, y }, h) <= M.r && los(x, y, h.x, h.y)) && !occupied(x, y)) { i++; break; }
      }
      let path = full.slice(0, i);
      while (path.length > 1 && occupied(path[path.length - 1][0], path[path.length - 1][1])) path.pop();
      for (let j = 1; j < path.length; j++) {
        const [px, py] = path[j - 1], [cx, cy] = path[j];
        for (const hh of conscious()) {
          if (hh.x < 0 || hh.ra || noAct(hh)) continue;
          const hw = heroWeapon(hh); if (isRanged(hw)) continue;
          if (cheb(hh, { x: px, y: py }) > hw.r || cheb(hh, { x: cx, y: cy }) <= hw.r) continue;
          hh.ra = true; m.x = px; m.y = py;
          logS(`${monName(m)} leaves ${hh.name}'s reach: opportunity attack!`, 'good');
          heroAttack(hh, m, hw, { label: 'Opportunity attack' });
          if (!S.mons.includes(m)) return;
        }
      }
      if (path.length > 1) {
        const [lx, ly] = path[path.length - 1];
        if (lx !== m.x) m.face = Math.sign(lx - m.x);
        m.x = lx; m.y = ly; m.mv = path.slice(-12); m.ms = ++S.fxs; m.md = fxDelay;
        fxDelay += (path.length - 1) * 90 + 60;
      }
    } else if (goal && goal.x !== m.x) m.face = Math.sign(goal.x - m.x);
    t = near(foes.filter(canHit));
  }
  if (t) monsterAttack(m, t);
}
function runMonsters() {
  fxDelay = 0;
  for (const m of S.mons) if (MON[m.type].leg) m.leg = MON[m.type].leg;
  for (const m of S.mons.slice().sort((a, b) => a.id - b.id)) {
    monsterTurn(m);
    if (!conscious().length) break;
  }
  for (const m of S.mons.slice()) endSaves(m);
}

/* ---------- turns ---------- */
function endSaves(e) {
  for (const c of (e.cond || []).slice()) {
    if (!c.sv) continue;
    if (isHero(e) && (e.dead || e.down)) continue;
    const r = saveRoll(e, c.sv.ab, c.sv.dc, `shake off ${COND[c.k].nm.toLowerCase()}`, { magic: 1 });
    if (r.ok) { e.cond = e.cond.filter(x => x !== c); logS(`${entName(e)} is no longer ${COND[c.k].nm.toLowerCase()}.`, isHero(e) ? 'good' : 'you'); }
  }
}
function tickRound() {
  for (const m of S.mons) m.ra = false;
  for (const e of [...S.heroes, ...S.mons]) {
    if (e.cond && e.cond.length) {
      const before = e.cond.length;
      for (const c of e.cond) c.r--;
      const gone = e.cond.filter(c => c.r <= 0);
      e.cond = e.cond.filter(c => c.r > 0);
      if (before !== e.cond.length) for (const c of gone) logS(`${entName(e)} is no longer ${COND[c.k] ? COND[c.k].nm.toLowerCase() : c.k}.`);
    }
    if (isHero(e) && e.wild > 0) { e.wild--; if (!e.wild) { e.tmp = 0; logS(`${e.name} returns to their own shape.`); } }
  }
  for (const h of S.heroes) if (h.conc && ![...S.heroes, ...S.mons].some(e => (e.cond || []).some(c => c.by === h.id && c.src === h.conc.sp))) h.conc = null;
}
function startCombat() {
  if (S.mode === 'combat') return;
  if (!conscious().length) return;
  S.mode = 'combat'; S.round = 1; S.cur = -1;
  S.order = onMap().filter(h => !h.down).map(h => ({ k: 'h', id: h.id, i: (h.cls === 'barbarian' && h.lvl >= 7 ? Math.max(d(20), d(20)) : d(20)) + mod(abl(h, 'dex')) }));
  for (const h of S.heroes) h.ra = false; for (const m of S.mons) m.ra = false;
  const mdex = Math.max(0, ...S.mons.filter(m => m.awake).map(m => (MON[m.type].sv || {}).dex || 0));
  S.order.push({ k: 'm', i: d(20) + mdex });
  S.order.sort((a, b) => b.i - a.i || (a.k === 'h' ? -1 : 1));
  for (const h of S.heroes) h.t = { mv: 0, act: true, bonus: true };
  logS('Roll for initiative!', 'turn');
  logS(S.order.map(e => `${e.k === 'm' ? 'Monsters' : heroById(e.id).name} ${e.i}`).join(' · '));
  fx({ k: 'banner', t: 'ROLL FOR INITIATIVE', d: 0 });
  advance();
}
function advance() {
  const prev = S.order[S.cur];
  if (S.mode === 'combat' && prev) {
    if (prev.k === 'h') { const ph = heroById(prev.id); if (ph) endSaves(ph); fxDelay = 0; legendary(); if (S.mode !== 'combat') return; }
    else if (!S.autoMon) for (const m of S.mons.slice()) endSaves(m);
  }
  for (let guard = 0; guard < 30 && S.mode === 'combat'; guard++) {
    S.cur++;
    if (S.cur >= S.order.length) { S.cur = 0; S.round++; tickRound(); }
    const e = S.order[S.cur];
    if (!e) return endCombat();
    if (e.k === 'm') {
      if (!S.mons.some(m => m.awake)) return endCombat();
      if (S.autoMon) {
        logS(`Round ${S.round} · Monsters' turn`, 'turn');
        runMonsters();
        if (S.mode !== 'combat') return;
        continue;
      }
      logS(`Round ${S.round} · Monsters' turn (the DM moves them)`, 'turn');
      return;
    }
    const h = heroById(e.id);
    if (!h || h.dead || h.x < 0 || (h.down && h.stable)) continue;
    beginTurn(h);
    if (!h.down && noAct(h)) { logS(`${h.name} loses the turn.`); endSaves(h); continue; }
    return;
  }
}
function beginTurn(h) {
  const sp = heroSpeed(h);
  h.t = { mv: sp, act: false, bonus: false, sneak: false, ds: false, atk: 0, atkd: false, dis: false, dstr: false, cs: false };
  h.ra = false;
  delCond(h, 'dodging'); delCond(h, 'reckless');
  if (hasCond(h, 'prone') && !h.down) { delCond(h, 'prone'); h.t.mv = Math.floor(sp / 2); logS(`${h.name} stands up.`); }
  h._cdTick = false; h.quick = false;
  if (h.cd > 0) h.cd--;
  if (h.rage > 0) { h.rage--; if (!h.rage) logS(`${h.name}'s rage fades.`); }
  if (h.down) logS(`Round ${S.round} · ${h.name} is dying: roll a death save.`, 'turn');
  else logS(`Round ${S.round} · ${h.name}'s turn${noAct(h) ? ` (${condNames(h)})` : ''}`, 'turn');
  fx({ k: 'turn', id: h.id, d: fxDelay });
}
function endCombat(quiet) {
  const was = S.mode === 'combat';
  S.mode = 'explore'; S.order = []; S.cur = 0; S.round = 0;
  for (const h of S.heroes) {
    h.t = null; h.cd = 0; h.rage = 0; h.quick = false;
    if (was && h.down && !h.dead && !h.stable) { h.stable = true; logS(`${h.name} is stabilized after the fight (0 HP, unconscious).`); }
  }
  for (const e of [...S.heroes, ...S.mons]) if (e.cond) e.cond = e.cond.filter(c => c.r > 10);
  for (const m of S.mons) m.hex = null;
  for (const h of S.heroes) if (h.conc && ![...S.heroes, ...S.mons].some(e => (e.cond || []).some(c => c.by === h.id && c.src === h.conc.sp))) h.conc = null;
  if (was && !quiet) { logS('The fighting is over. Explore freely.', 'turn'); fx({ k: 'banner', t: 'VICTORY', d: fxDelay }); }
}

/* ---------- checks the DM asks for ---------- */
function resolveCheck(h, askId) {
  const ask = S.asks.find(a => a.id === askId && a.h === h.id);
  if (!ask) return;
  S.asks = S.asks.filter(a => a !== ask);
  if (ask.save) {
    const r = saveRoll(h, ask.ab, ask.dc, ask.why || 'the DM\'s call');
    if (ask.secret) DM_PRIVATE.push(`${h.name}'s ${ABN[ask.ab]} save: ${r.tot} vs DC ${ask.dc}, ${r.ok ? 'success' : 'failure'}.`);
    if (r.ok) { if (!S.okc) S.okc = {}; S.okc['save:' + ask.ab] = (S.okc['save:' + ask.ab] || 0) + 1; }
    return;
  }
  const sk = ask.sk && SKILLS[ask.sk] ? ask.sk : null;
  const ab = sk ? SKILLS[sk][1] : ask.ab;
  const dis = ['poisoned', 'frightened'].filter(k => hasCond(h, k));
  const R = d20r(false, dis.length > 0, isLucky(h));
  const mods = [[ab.toUpperCase(), mod(abl(h, ab))]];
  if (sk && h.sk.includes(sk)) mods.push(['Prof', prof(h)]);
  else if (h.cls === 'bard' && Math.floor(prof(h) / 2)) mods.push(['Jack of All Trades', Math.floor(prof(h) / 2)]);
  const pal = S.heroes.find(p => p.cls === 'paladin' && p !== h && !p.down && !p.dead && cheb(p, h) <= 1);
  if (pal) mods.push([`${pal.name}'s aura`, Math.max(1, mod(abl(pal, 'cha')))]);
  if (h.insp) { mods.push(['Inspiration', d(h.insp)]); h.insp = 0; }
  const total = R.n + mods.reduce((t, m) => t + m[1], 0), ok = total >= ask.dc;
  const what = sk ? `${SKILLS[sk][0]} (${ab.toUpperCase()})` : ABN[ab];
  if (ask.secret) {
    rollFx(h, `${what} check (secret)`, { n: 0, dice: [], mode: '' }, [], 0, 'secret', 'secret', 0);
    logS(`${h.name} makes a secret ${what} check. Only the DM sees the result.`, 'dm');
    DM_PRIVATE.push(`${h.name}'s ${what} check${ask.why ? ` (${ask.why})` : ''}: d20 ${diceTxt(R)}${modTxt(mods)} = ${total} vs DC ${ask.dc}, ${ok ? 'success' : 'failure'}.`);
    if (ok) { if (!S.okc) S.okc = {}; const key = sk || ab; S.okc[key] = (S.okc[key] || 0) + 1; }
    return;
  }
  if (ok) { if (!S.okc) S.okc = {}; const key = sk || ab; S.okc[key] = (S.okc[key] || 0) + 1; }
  rollFx(h, `${what} check${ask.why ? `: ${ask.why}` : ''}`, R, mods, total, `DC ${ask.dc}`, ok ? 'pass' : 'fail', 0);
  fx({ k: 'text', x: h.x, y: h.y, t: ok ? 'SUCCESS' : 'FAIL', c: ok ? '#6fcf7a' : '#e0445a', d: 250 });
  logS(`${h.name}'s ${what} check${ask.why ? ` (${ask.why})` : ''}: d20 ${diceTxt(R)}${modTxt(mods)} = ${total} vs DC ${ask.dc}. ${ok ? 'Success!' : 'Failure.'}`, ok ? 'good' : 'bad');
}
function spendHitDie(h) {
  const C = CLASSES[h.cls], r = d(C.hd), n = Math.max(1, r + mod(abl(h, 'con'))) * (itemFx(h, 'hitdie').length ? 2 : 1);
  h.hd--;
  rollFx(h, `Hit die (d${C.hd})`, { n: r, dice: [r], mode: '' }, [['CON', mod(abl(h, 'con'))]], n, '', 'heal', 0);
  healHero(h, n, 0, `a hit die (d${C.hd} ${r}${sign(mod(abl(h, 'con')))})`);
}

/* ---------- DM tools ---------- */
const DM = {
  narrate(title, text) {
    S.scene = { title: clean(title, 60), text: clean(text, 600) };
    logS(`${S.scene.title ? S.scene.title + ': ' : ''}${S.scene.text}`, 'dm');
    fx({ k: 'banner', t: S.scene.title || 'THE DM SPEAKS', d: 0 });
  },
  gen(kind, populate, theme, depth) { S.theme = theme; S.depth = depth; genMap(kind, populate); logS(kind === 'random' ? `A new dungeon level (danger ${depth}).` : 'The DM sets a new stage.', 'dm'); },
  paint(x, y, c) {
    if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return false;
    if (tile(x, y) === c) return false;
    if (c === '#' && (occupied(x, y) || itemAt(x, y))) return false;
    if (c === '#' && (propAt(x, y) || (S.traps || []).some(t => t.x === x && t.y === y))) { S.props = S.props.filter(p => !(p.x === x && p.y === y)); S.traps = S.traps.filter(t => !(t.x === x && t.y === y)); }
    setTile(x, y, c); return true;
  },
  prop(x, y, k) {
    if (!walk(x, y) || !PROPS[k] || occupied(x, y) || x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return false;
    if (S.props.length >= 500) return false;
    S.props = S.props.filter(p => !(p.x === x && p.y === y)).concat([{ id: nid(), k, x, y }]);
    return true;
  },
  trap(x, y, k) {
    if (!walk(x, y) || !TRAPS[k] || x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return false;
    S.traps = S.traps.filter(t => !(t.x === x && t.y === y)).concat([{ id: nid(), k, x, y, found: false, spent: false }]);
    return true;
  },
  spawnAt(x, y) { if (!passable(x, y)) return false; S.spawn = [x, y]; return true; },
  gather() { endCombat(true); placeHeroes(true); updateVision(); logS('The party gathers at the starting point.', 'dm'); },
  ambient(n) { S.amb = Math.max(0, Math.min(2, n | 0)); },
  mapSave(nm) {
    const name = clean(nm, 30) || S.scene.title || 'Map';
    const keys = Object.keys(S.maps); if (keys.length >= 8 && !Object.values(S.maps).some(m => m.nm === name)) return null;
    const old = Object.keys(S.maps).find(k => S.maps[k].nm === name);
    const id = old || 'm' + nid();
    S.maps[id] = { nm: name, map: S.map, props: S.props.map(p => ({ ...p })), traps: S.traps.map(t => ({ ...t, found: false, spent: false })), items: S.items.map(i => ({ ...i })),
      mons: S.mons.map(m => ({ id: m.id, type: m.type, x: m.x, y: m.y, hp: monMax(m), hpMax: m.hpMax, ac: m.ac, nm: m.nm, awake: false, face: m.face, cond: [] })), spawn: S.spawn.slice(), theme: S.theme, depth: S.depth, at: Date.now() };
    logS(`The DM saves the map "${name}".`, 'dm');
    return id;
  },
  mapLoad(id) {
    const M = S.maps[id]; if (!M || typeof M.map !== 'string' || M.map.length !== W * H) return false;
    endCombat(true);
    S.map = M.map; S.seen = '0'.repeat(W * H); S.props = (M.props || []).filter(p => PROPS[p.k]).map(p => ({ ...p })); S.traps = (M.traps || []).filter(t => TRAPS[t.k]).map(t => ({ ...t }));
    S.items = (M.items || []).map(i => ({ ...i, id: nid() })); S.mons = (M.mons || []).filter(m => MON[m.type]).map(m => ({ ...m, id: nid(), cond: [] }));
    S.spawn = M.spawn || S.spawn; S.theme = M.theme || 0; S.depth = M.depth || S.depth; S.asks = [];
    placeHeroes(true); updateVision();
    logS(`The scene shifts: ${M.nm}.`, 'dm');
    return true;
  },
  mapDel(id) { delete S.maps[id]; },
  placeMon(x, y, type, o) {
    if (!passable(x, y) || occupied(x, y) || !MON[type]) return false;
    const m = addMon(type, x, y, { nm: clean(o.nm, 24), hp: Math.min(999, Math.max(0, o.hp | 0)), ac: Math.min(30, Math.max(0, o.ac | 0)) });
    fx({ k: 'boom', x, y, c: MON[type].col, n: 10, d: 0 });
    updateVision();
    if (S.mode === 'combat' && m.awake) logS(`${monName(m)} joins the fight!`, 'bad');
    return true;
  },
  placeItem(x, y, spec, nm, rar) {
    if (!passable(x, y) || itemAt(x, y)) return false;
    const it = { id: nid(), x, y };
    if (spec.startsWith('w:')) { if (!WEAPONS[spec.slice(2)]) return false; it.type = 'weapon'; it.w = spec.slice(2); }
    else if (spec.startsWith('a:')) { const k = spec.slice(2); if (!ARMOR[k] && k !== 'shield') return false; it.type = 'armor'; it.a = k; }
    else if (spec === 'treasure') { it.type = 'treasure'; it.nm = clean(nm, 30) || 'Mysterious treasure'; it.rar = RARITY[rar] ? rar : 'rare'; }
    else if (['potion', 'gold', 'chest', 'pg', 'ps'].includes(spec)) it.type = spec;
    else if (spec.startsWith('i:') && ITEMS[spec.slice(2)]) { it.type = 'wond'; it.k = spec.slice(2); }
    else return false;
    S.items.push(it);
    return true;
  },
  erase(x, y) {
    const m = monAt(x, y); if (m) { S.mons = S.mons.filter(o => o !== m); fx({ k: 'die', x, y, c: MON[m.type].col, d: 0 }); return true; }
    const it = itemAt(x, y); if (it) { S.items = S.items.filter(o => o !== it); return true; }
    if ((S.traps || []).some(t => t.x === x && t.y === y)) { S.traps = S.traps.filter(t => !(t.x === x && t.y === y)); return true; }
    if (propAt(x, y)) { S.props = S.props.filter(p => !(p.x === x && p.y === y)); return true; }
    return false;
  },
  teleport(kind, id, x, y) {
    if (!passable(x, y) || occupied(x, y)) return false;
    const e = kind === 'h' ? heroById(id) : monById(id); if (!e) return false;
    e.mv = [[e.x, e.y], [x, y]]; e.ms = ++S.fxs; e.md = 0;
    if (x !== e.x) e.face = Math.sign(x - e.x);
    e.x = x; e.y = y;
    if (kind === 'h') { const it = itemAt(x, y); if (it) pickUp(e, it, 120); }
    updateVision();
    return true;
  },
  monAttack(mid, hid) {
    const m = monById(mid), h = heroById(hid); if (!m || !h || h.down) return false;
    if (noAct(m)) return false;
    fxDelay = 0; m.awake = true; monsterAttack(m, h); return true;
  },
  hp(hid, n) { const h = heroById(hid); if (!h || h.dead) return; if (n > 0) healHero(h, n, 0, 'the DM'); else { logS(`The DM deals ${-n} damage to ${h.name}.`, 'bad'); hurtHero(h, -n, 0); } },
  monHp(mid, n) { const m = monById(mid); if (!m) return; if (n > 0) { m.hp = Math.min(monMax(m), m.hp + n); fx({ k: 'heal', x: m.x, y: m.y, n, d: 0 }); } else hurtMonster(m, -n, false, 0, null); },
  full(hid) { const h = heroById(hid); if (!h) return; if (h.dead) DM.raise(hid); healHero(h, h.hpMax, 0, 'a moment of rest'); },
  raise(hid) { const h = heroById(hid); if (!h || !h.dead) return; h.dead = false; h.down = false; h.stable = false; h.hp = 1; h.ds = { s: 0, f: 0 }; logS(`By the DM's will, ${h.name} returns to life with 1 HP.`, 'dm'); fx({ k: 'boom', x: h.x, y: h.y, c: '#fff1b0', n: 24, d: 0 }); },
  give(hid, spec, nm, rar) {
    const h = heroById(hid); if (!h) return;
    if (spec.startsWith('w:')) { if (WEAPONS[spec.slice(2)]) giveWeapon(h, spec.slice(2), h.x, h.y, 0); }
    else if (spec.startsWith('a:')) { const k = spec.slice(2); if (ARMOR[k] || k === 'shield') giveArmor(h, k, h.x, h.y, 0); }
    else if (spec === 'potion') { h.pot++; logS(`The DM gives ${h.name} a potion of healing.`, 'loot'); fx({ k: 'text', x: h.x, y: h.y, t: '+POTION', c: '#e0445a', d: 0 }); }
    else if (spec === 'pg' || spec === 'ps') { h.cons[spec]++; logS(`The DM gives ${h.name} a ${CONS[spec].nm.toLowerCase()}.`, 'loot'); fx({ k: 'text', x: h.x, y: h.y, t: '+POTION', c: rarCol(CONS[spec].rar), d: 0 }); }
    else if (spec.startsWith('i:')) { if (ITEMS[spec.slice(2)]) giveItem(h, spec.slice(2), h.x, h.y, 0); }
    else if (spec.startsWith('coin:')) { const [, c, v] = spec.split(':'); const n = Math.max(0, Math.min(100000, +v | 0)); if (h.coins[c] != null) { h.coins[c] += n; logS(`${h.name} receives ${n} ${c}.`, 'loot'); } }
    else if (spec.startsWith('gold:')) { const g = Math.max(0, Math.min(100000, +spec.slice(5) | 0)); h.gold += g; logS(`${h.name} receives ${g} gold.`, 'loot'); fx({ k: 'text', x: h.x, y: h.y, t: `+${g} GP`, c: '#f2c14e', d: 0 }); }
    else if (spec.startsWith('xp:')) { const n = Math.max(0, Math.min(400000, +spec.slice(3) | 0)); logS(`The DM awards ${h.name} ${n} XP.`, 'loot'); gainXp(h, n, 0); }
    else if (spec === 'level') { if (h.lvl < 20) { logS(`The DM raises ${h.name} to level ${h.lvl + 1}.`, 'loot'); gainXp(h, Math.max(0, XPT[h.lvl] - h.xp), 0); } }
    else if (spec === 'treasure') { const t = clean(nm, 30) || 'A curious trinket', r = RARITY[rar] ? rar : 'rare'; h.items.push({ nm: t, rar: r }); logS(`${h.name} receives: ${t} (${RARITY[r].nm.toLowerCase()}).`, 'loot'); fx({ k: 'text', x: h.x, y: h.y, t: 'TREASURE', c: RARITY[r].col, d: 0 }); }
  },
  levelAll() { for (const h of S.heroes) if (!h.dead && h.lvl < 20) gainXp(h, Math.max(0, XPT[h.lvl] - h.xp), 0); logS('Milestone! The DM levels up the party.', 'loot'); fx({ k: 'banner', t: 'LEVEL UP', d: 0 }); },
  // ask: { ab | sk, save, dc, why, secret }
  ask(hids, q) {
    const sk = SKILLS[q.sk] ? q.sk : null, ab = ABIL.includes(q.ab) ? q.ab : 'wis', dc = Math.max(1, Math.min(30, q.dc | 0));
    for (const hid of hids) {
      const h = heroById(hid); if (!h || h.dead) continue;
      S.asks.push({ id: nid(), h: hid, ab: sk ? SKILLS[sk][1] : ab, sk: q.save ? null : sk, save: !!q.save, dc, why: clean(q.why, 60), secret: !!q.secret });
    }
    const what = q.save ? `${ABN[ab]} saving throw` : sk ? `${SKILLS[sk][0]} check` : `${ABN[ab]} check`;
    logS(`The DM calls for a ${what}${q.secret ? '' : ` (DC ${dc})`}${q.why ? `: ${clean(q.why, 60)}` : ''}.`, 'dm');
  },
  kick(hid) {
    const h = heroById(hid); if (!h) return;
    S.heroes = S.heroes.filter(o => o !== h);
    S.asks = S.asks.filter(a => a.h !== hid);
    const idx = S.order.findIndex(e => e.k === 'h' && e.id === hid);
    if (idx >= 0) { const wasCur = idx === S.cur; S.order.splice(idx, 1); if (idx < S.cur) S.cur--; if (wasCur) { S.cur--; advance(); } }
    logS(`${h.name} leaves the party.`);
  },
  cond(kind, id, k, rounds, on) {
    const e = kind === 'h' ? heroById(id) : monById(id); if (!e || !COND[k]) return false;
    if (on) { addCond(e, { k, r: Math.max(1, Math.min(9999, rounds | 0)) || 10, by: 0, src: 'dm' }); logS(`${entName(e)} is ${COND[k].nm.toLowerCase()} (the DM).`, 'dm'); fx({ k: 'text', x: e.x, y: e.y, t: COND[k].nm.toUpperCase(), c: COND[k].col, d: 0 }); }
    else { delCond(e, k); logS(`${entName(e)} is no longer ${COND[k].nm.toLowerCase()}.`, 'dm'); }
    return true;
  },
  clearConds(kind, id) { const e = kind === 'h' ? heroById(id) : monById(id); if (!e) return; e.cond = []; if (isHero(e)) endConc(e); logS(`The DM clears every condition on ${entName(e)}.`, 'dm'); },
  pause(on) { S.paused = !!on; logS(on ? 'The DM pauses the game.' : 'The game resumes.', 'dm'); fx({ k: 'banner', t: on ? 'PAUSED' : 'RESUME', d: 0 }); },
  say(t) { t = clean(t, 200); if (t) chatLine('DM', t, 'dm', -1); },
  startLevel(n) { S.startLvl = Math.max(1, Math.min(20, n | 0)); logS(`New heroes now start at level ${S.startLvl}.`, 'dm'); },
  rest(kind) {
    if (S.mode === 'combat') return false;
    S.rest = { k: kind === 'long' ? 'long' : 'short' };
    logS(kind === 'long' ? 'The party settles in for a long rest (8 hours).' : 'The party takes a short rest (1 hour). Spend hit dice to heal.', 'dm');
    fx({ k: 'banner', t: kind === 'long' ? 'LONG REST' : 'SHORT REST', d: 0 });
    return true;
  },
  finishRest() {
    if (!S.rest) return;
    const k = S.rest.k; S.rest = null;
    for (const h of S.heroes) {
      if (h.dead) continue;
      h.cd = 0;
      for (const c in CLASSES) { if (CLASSES[c].ab.rest === 'short' || k === 'long') delete h.used[c]; for (const f of CLASSES[c].feats || []) if (f.rest === 'short' || k === 'long') delete h.used[f.k]; }
      if (CLASSES[h.cls].cast === 'pact') h.su[0] = 0;
      if (k === 'long') {
        if (!h.down) h.hp = h.hpMax;
        h.hd = Math.min(h.lvl, h.hd + Math.max(1, Math.floor(h.lvl / 2)));
        if (h.aid) { h.hpMax -= h.aid; h.hp = Math.min(h.hp, h.hpMax); h.aid = 0; }
        if (!h.down) h.hp = h.hpMax;
        h.su = Array(9).fill(0); h.used = {}; h.loh = 5 * h.lvl; h.relent = false;
        h.cond = []; h.conc = null; h.wild = 0; h.tmp = 0; h.insp = 0;
      }
    }
    logS(k === 'long' ? 'Morning comes. Hit points, spell slots and features are restored.' : 'The short rest ends. Short-rest features and pact slots are back.', 'good');
  },
  questAdd(q) {
    const steps = (q.steps || []).map(st => typeof st === 'string' ? { t: st, trig: { k: 'dm' } } : st).map(st => ({ t: clean(st.t, 80), done: false, trig: cleanTrig(st.trig) })).filter(st => st.t).slice(0, 12);
    const name = clean(q.name, 50); if (!name) return false;
    S.quests.push({ id: nid(), name, sum: clean(q.sum, 240), giver: clean(q.giver, 40), vis: q.vis !== false, st: 'active', steps,
      xp: Math.max(0, Math.min(100000, q.xp | 0)), gold: Math.max(0, Math.min(100000, q.gold | 0)),
      auto: q.auto !== false, narr: clean(q.narr, 600), next: S.quests.some(x => x.id === +q.next) ? +q.next : null });
    questTick();
    if (q.vis !== false) { logS(`New quest: ${name}.`, 'loot'); fx({ k: 'banner', t: 'NEW QUEST', d: 0 }); }
    return true;
  },
  questStep(id, i) { const q = S.quests.find(x => x.id === id); if (!q || !q.steps[i]) return; q.steps[i].done = !q.steps[i].done; if (q.vis && q.steps[i].done) logS(`Quest step done: ${q.steps[i].t}`, 'loot'); questTick(); },
  questDone(id, failed) {
    const q = S.quests.find(x => x.id === id); if (!q || q.st !== 'active') return;
    q.st = failed ? 'failed' : 'done';
    if (failed) { logS(`Quest failed: ${q.name}.`, 'bad'); return; }
    logS(`Quest complete: ${q.name}!${q.xp ? ` ${q.xp} XP each.` : ''}${q.gold ? ` ${q.gold} gold each.` : ''}`, 'loot');
    fx({ k: 'banner', t: 'QUEST COMPLETE', d: 0 });
    for (const h of S.heroes) { if (h.dead) continue; if (q.gold) h.gold += q.gold; if (q.xp) gainXp(h, q.xp, 300); }
    if (q.narr) { S.scene = { title: q.name, text: q.narr }; logS(`${q.name}: ${q.narr}`, 'dm'); }
    const nx = q.next && S.quests.find(x => x.id === q.next && x.st === 'active');
    if (nx && !nx.vis) { nx.vis = true; logS(`New quest: ${nx.name}.`, 'loot'); fx({ k: 'banner', t: 'NEW QUEST', d: 1800 }); }
  },
  questVis(id) { const q = S.quests.find(x => x.id === id); if (q) q.vis = !q.vis; },
  questDel(id) { S.quests = S.quests.filter(x => x.id !== id); },
  // enc = { name, mons: [[type, n]], title, text, fight }
  launch(enc, spot) {
    const list = (enc.mons || []).filter(p => MON[p[0]] && p[1] > 0).slice(0, 12);
    if (!list.length) return 0;
    let c = spot && walk(spot[0], spot[1]) ? spot : null;
    if (!c) {
      const lead = conscious().find(h => h.x >= 0) || { x: S.spawn[0], y: S.spawn[1] };
      let best = null;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (tile(x, y) !== '.' || occupied(x, y)) continue;
        const dd = cheb({ x, y }, lead); if (dd < 4 || dd > 9 || !los(lead.x, lead.y, x, y)) continue;
        const score = Math.abs(dd - 6) + rnd(3);
        if (!best || score < best.s) best = { x, y, s: score };
      }
      c = best ? [best.x, best.y] : freeSpotNear(lead.x + 5, lead.y);
    }
    if (!c) return 0;
    if (enc.title || enc.text) DM.narrate(enc.title || enc.name || '', enc.text || '');
    let n = 0;
    for (const [type, cnt] of list) for (let i = 0; i < Math.min(20, cnt); i++) {
      const p = freeSpotNear(c[0], c[1]); if (!p) break;
      const m = addMon(type, p[0], p[1], {}); m.awake = true; n++;
      fx({ k: 'boom', x: p[0], y: p[1], c: MON[type].col, n: 10, d: 80 * n });
    }
    logS(`${enc.name ? enc.name + ': ' : ''}${n} foe${n === 1 ? '' : 's'} appear!`, 'bad');
    updateVision();
    if (enc.fight !== false && conscious().length) { if (S.mode === 'combat') logS('They join the fight!', 'bad'); else startCombat(); }
    return n;
  },
  boardSave(enc) {
    const e = { id: nid(), name: clean(enc.name, 40) || 'Encounter', mons: (enc.mons || []).filter(p => MON[p[0]] && p[1] > 0).slice(0, 12).map(p => [p[0], Math.min(20, p[1] | 0)]), title: clean(enc.title, 60), text: clean(enc.text, 600), fight: enc.fight !== false };
    if (!e.mons.length) return false;
    S.board.push(e); if (S.board.length > 12) S.board.shift();
    return true;
  },
  boardDel(id) { S.board = S.board.filter(e => e.id !== id); },
  // custom monster from the Enemy creator. c = { id?, base, name, hp, ac, atk, dmg:[n,s,b], dt, sp, r, xp, cr, col, undead, hum, regen, leg, phases }
  bestiarySave(c) {
    if (!MON[c.base] || MON[c.base].custom) return null;
    const num = (v, lo, hi, def) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def; };
    const B = MON[c.base];
    const k = c.id && S.bestiary[c.id] ? c.id : 'c_' + nid();
    const phases = (c.phases || []).slice(0, 3).map(p => ({ at: Math.max(0.05, Math.min(0.95, Number(p.at) || 0.5)), banner: clean(p.banner, 40), atk: num(p.atk, 0, 10, 0), heal: num(p.heal, 0, 999, 0), summon: MON[p.summon] && !MON[p.summon].custom ? p.summon : null, n: num(p.n, 0, 6, 0) }));
    S.bestiary[k] = { base: c.base, name: clean(c.name, 30) || B.name, hp: num(c.hp, 1, 999, B.hp), ac: num(c.ac, 1, 30, B.ac), atk: num(c.atk, -5, 20, B.atk),
      dmg: [num(c.dmg && c.dmg[0], 1, 20, B.dmg[0]), [4, 6, 8, 10, 12].includes(+(c.dmg && c.dmg[1])) ? +c.dmg[1] : B.dmg[1], num(c.dmg && c.dmg[2], -5, 30, B.dmg[2])],
      dt: ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'].includes(c.dt) ? c.dt : B.dt,
      sp: num(c.sp, 0, 16, B.sp), r: num(c.r, 0, 30, B.r || 0), xp: num(c.xp, 0, 100000, B.xp), cr: clean(c.cr, 5) || B.cr, col: /^#[0-9a-f]{6}$/i.test(c.col || '') ? c.col : B.col,
      undead: !!c.undead, hum: !!c.hum, regen: num(c.regen, 0, 50, 0), leg: num(c.leg, 0, 3, 0), phases };
    syncCustom();
    logS(`The DM adds ${S.bestiary[k].name} to the bestiary.`, 'dm');
    return k;
  },
  bestiaryDel(k) { if (!S.bestiary[k] || S.mons.some(m => m.type === k)) return false; delete S.bestiary[k]; return true; },
  forgeSave(c) {
    if (!WEAPONS[c.base] || BASE_W.indexOf(c.base) < 0 || WEAPONS[c.base].spell || WEAPONS[c.base].magic || c.base === 'fists' || c.base === 'claws') return null;
    const k = 'f_' + nid();
    const plus = Math.max(0, Math.min(3, Math.round(+c.plus || 0)));
    const ex = c.exN > 0 ? [Math.max(1, Math.min(4, Math.round(+c.exN))), [4, 6, 8, 10].includes(+c.exS) ? +c.exS : 6, ['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'].includes(c.exT) ? c.exT : 'fire'] : null;
    S.forge[k] = { base: c.base, name: clean(c.name, 30) || 'Forged ' + WEAPONS[c.base].name, plus, extra: ex, rar: RARITY[c.rar] ? c.rar : 'rare', desc: clean(c.desc, 160) };
    syncCustom();
    logS(`The DM forges ${S.forge[k].name}.`, 'dm');
    return k;
  },
  recap(t) { t = clean(t, 1000); if (!t) return; S.recaps.unshift({ at: Date.now(), t }); if (S.recaps.length > 20) S.recaps.length = 20; logS('The DM wrote a session recap.', 'dm'); },
};

// rough rarity a forged weapon's power fits (house rule)
function forgeTier(plus, ex) { const score = plus * 2 + (ex ? ex[0] * (ex[1] + 1) / 2 / 3.5 : 0); return score <= 2 ? 'uncommon' : score <= 4.5 ? 'rare' : score <= 7 ? 'veryrare' : 'legendary'; }
/* ---------- quest triggers ---------- */
const TRIGS = { dm: 'The DM ticks it', area: 'A hero reaches a place', defeat: 'Defeat monsters', clear: 'Clear the map of monsters', obtain: 'Someone gets an item', gold: 'The party holds gold', level: 'A hero reaches a level', check: 'Succeed at a check' };
function cleanTrig(t) {
  t = t && typeof t === 'object' ? t : {};
  const k = TRIGS[t.k] ? t.k : 'dm', n = v => Math.max(0, Math.min(100000, Math.round(+v) || 0));
  if (k === 'area') return { k, x: Math.max(0, Math.min(W - 1, n(t.x))), y: Math.max(0, Math.min(H - 1, n(t.y))), r: Math.max(0, Math.min(10, n(t.r))) };
  if (k === 'defeat') { const key = t.name ? 'n:' + clean(t.name, 30).toLowerCase() : MON[t.type] ? t.type : '*'; return { k, key, label: t.name ? clean(t.name, 30) : MON[t.type] ? MON[t.type].name : 'any monster', n: Math.max(1, Math.min(50, n(t.n) || 1)), base: (S.kills || {})[key] || 0 }; }
  if (k === 'clear') return { k, base: (S.kills || {})['*'] || 0 };
  if (k === 'obtain') return { k, item: clean(t.item, 30) };
  if (k === 'gold') return { k, n: Math.max(1, n(t.n)) };
  if (k === 'level') return { k, n: Math.max(2, Math.min(20, n(t.n) || 2)) };
  if (k === 'check') { const key = SKILLS[t.key] || ABIL.includes(t.key) ? t.key : 'perception'; return { k, key, base: (S.okc || {})[key] || 0 }; }
  return { k: 'dm' };
}
function trigText(t) {
  switch (t.k) {
    case 'area': return `reach the marked spot${t.r ? ` (within ${t.r * 5} ft)` : ''}`;
    case 'defeat': return `defeat ${t.n > 1 ? t.n + ' × ' : ''}${t.label}`;
    case 'clear': return 'defeat every monster here';
    case 'obtain': return `get ${t.item}`;
    case 'gold': return `gather ${t.n} gold`;
    case 'level': return `reach level ${t.n}`;
    case 'check': return `succeed at ${SKILLS[t.key] ? SKILLS[t.key][0] : ABN[t.key]}`;
    default: return '';
  }
}
function partyHas(txt) {
  txt = (txt || '').toLowerCase(); if (!txt) return false;
  return S.heroes.some(h => !h.dead && (h.inv.some(k => WEAPONS[k] && WEAPONS[k].name.toLowerCase().includes(txt)) || h.arms.some(k => ARMOR[k] && ARMOR[k].name.toLowerCase().includes(txt))
    || h.items.some(it => ((it.k && ITEMS[it.k] ? ITEMS[it.k].nm : it.nm) || '').toLowerCase().includes(txt)) || (txt.includes('shield') && h.shield) || (txt.includes('potion') && (h.pot || h.cons.pg || h.cons.ps))));
}
function trigMet(t) {
  const K = S.kills || {}, alive = S.heroes.filter(h => !h.dead && h.x >= 0);
  switch (t.k) {
    case 'area': return alive.some(h => cheb(h, t) <= t.r);
    case 'defeat': return (K[t.key] || 0) - t.base >= t.n;
    case 'clear': return (K['*'] || 0) > t.base && !S.mons.length;
    case 'obtain': return partyHas(t.item);
    case 'gold': return S.heroes.reduce((a, h) => a + (h.dead ? 0 : wealth(h)), 0) >= t.n;
    case 'level': return S.heroes.some(h => h.lvl >= t.n);
    case 'check': return ((S.okc || {})[t.key] || 0) > t.base;
    default: return false;
  }
}
// the host calls this after every change: finish steps whose trigger is met, and quests whose steps are all done
function questTick() {
  if (!S || !S.quests) return;
  for (const q of S.quests) {
    if (q.st !== 'active') continue;
    let changed = false;
    for (const st of q.steps) if (!st.done && st.trig && st.trig.k !== 'dm' && trigMet(st.trig)) {
      st.done = true; changed = true;
      if (q.vis) { logS(`Quest step done: ${st.t}`, 'loot'); fx({ k: 'banner', t: 'OBJECTIVE COMPLETE', d: 900 }); }
    }
    if (q.auto && q.steps.length && q.steps.every(st => st.done) && (changed || q.vis)) DM.questDone(q.id);
  }
}

/* ---------- encounter difficulty (house rule) ---------- */
// per-hero budget for a medium fight, scaled from level 1 = 50 XP. easy 0.5x, hard 1.5x, deadly 2.2x.
const encBudget = lvl => Math.round(50 * Math.pow(lvl, 1.35));
const encMult = n => n <= 1 ? 1 : n === 2 ? 1.5 : n <= 6 ? 2 : n <= 10 ? 2.5 : n <= 14 ? 3 : 4;
function encRate(mons) {
  const party = S.heroes.filter(h => !h.dead);
  let base = 0, n = 0; for (const [t, c] of mons) if (MON[t]) { base += MON[t].xp * c; n += c; }
  const adj = Math.round(base * encMult(n));
  const med = party.reduce((t, h) => t + encBudget(h.lvl), 0) || 1;
  const th = { easy: med * 0.5, medium: med, hard: med * 1.5, deadly: med * 2.2 };
  const label = adj >= th.deadly ? 'Deadly' : adj >= th.hard ? 'Hard' : adj >= th.medium ? 'Medium' : adj >= th.easy ? 'Easy' : 'Trivial';
  return { base, adj, n, th, label, frac: Math.min(1, adj / (th.deadly * 1.2)) };
}
