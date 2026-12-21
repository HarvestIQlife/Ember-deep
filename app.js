"use strict";
/* =====================================================================
   App: roles, networking, screens, input and drawing.
   The DM's device is the table's host: it applies every action and saves
   the shared state to the db document campaign/main. Players subscribe to
   that document and send their actions to the host over the room.
   ===================================================================== */
const $ = id => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NET = { db: null, room: null, user: null, me: null, peer: null, canEdit: false, remote: null, remoteKnown: false, dmOnline: false, players: 0, ready: false };
let role = 'none';            // none | host | player | local
let hostTag = null;           // { id, at } while this device hosts
let actAs = null;             // hero id, or 'mons' for the DM controlling monsters
let selMon = null, selMove = null, targeting = null;
let VIS = new Uint8Array(W * H);
let lastFx = -1, lastMs = {}, firstApply = true;
let draft = { name: '', cls: 'fighter', race: 'human', method: 'array', vals: [15, 14, 13, 12, 10, 8], base: null, w: null, mode: 'player' };
let restore = null;

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) if (c != null) e.append(c);
  return e;
}
function heroCanvas(h, px) {
  const c = el('canvas', { width: DOLL_W, height: DOLL_H, class: 'doll' });
  c.getContext('2d').drawImage(heroDoll(h).idle0.c, 0, 0);
  if (px) c.style.width = c.style.height = px + 'px';
  return c;
}
function spriteCanvas(key, px) {
  const c = el('canvas', { width: 16, height: 16 });
  const g = c.getContext('2d'); g.drawImage(SPR[key].f[0], 0, 0);
  if (px) c.style.width = c.style.height = px + 'px';
  return c;
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
const copy = o => JSON.parse(JSON.stringify(o));

/* ================= Screens ================= */
function show(screen) {
  $('lobby').hidden = screen !== 'lobby';
  $('creator').hidden = screen !== 'creator';
  $('game').hidden = screen !== 'game';
  const chip = $('roleChip');
  chip.hidden = role === 'none';
  chip.textContent = { host: 'Dungeon Master', player: 'Player', local: 'One screen' }[role] || '';
  $('btnLeave').hidden = role === 'none';
  $('tabDm').hidden = !(role === 'host' || role === 'local');
  if (screen === 'lobby') renderLobby();
  renderNetLine();
}
function renderNetLine() {
  let t = '';
  if (role === 'host') t = `${NET.players} player${NET.players === 1 ? '' : 's'} connected`;
  else if (role === 'player') t = NET.dmOnline ? 'The DM is at the table' : 'Waiting for the DM to connect';
  else if (role === 'local') t = 'Everything stays on this device';
  $('netLine').textContent = t;
}

/* ---------- lobby ---------- */
let confirmNew = false;
function renderLobby() {
  const R = NET.remote;
  const dmNote = $('dmNote'), pNote = $('playerNote');
  const resume = $('btnDmResume'), fresh = $('btnDmNew'), go = $('btnPlayerGo');
  if (!NET.ready) { dmNote.textContent = pNote.textContent = 'Connecting…'; fresh.disabled = go.disabled = true; resume.hidden = true; return; }
  if (!NET.db || !NET.room) {
    dmNote.textContent = pNote.textContent = 'Playing together needs this page open on claude.ai while signed in. One screen still works.';
    fresh.disabled = go.disabled = true; resume.hidden = true; return;
  }
  if (!NET.canEdit) { dmNote.textContent = 'Only people who can edit this page can be the DM.'; fresh.disabled = true; resume.hidden = true; }
  else if (!NET.remoteKnown) { dmNote.textContent = 'Checking for a saved campaign…'; fresh.disabled = true; resume.hidden = true; }
  else {
    fresh.disabled = false;
    resume.hidden = !R;
    if (R) resume.textContent = `Resume campaign (${R.heroes.length} hero${R.heroes.length === 1 ? '' : 'es'})`;
    fresh.textContent = confirmNew ? 'Click again to replace the saved campaign' : 'New campaign';
    dmNote.textContent = R ? `Saved campaign: “${R.scene.title || 'Untitled'}”.` : 'No campaign saved yet.';
  }
  if (!NET.remoteKnown) { pNote.textContent = 'Looking for the DM\'s campaign…'; go.disabled = true; return; }
  if (!R) { pNote.textContent = 'No campaign yet. Ask the DM to start one, then come back.'; go.disabled = true; go.textContent = 'Create your hero'; return; }
  const mine = NET.me && R.heroes.find(h => h.owner === NET.me);
  pNote.textContent = (NET.dmOnline ? 'The DM is at the table. ' : 'The DM is away right now. ') + `${R.heroes.length} of ${MAX_HEROES} seats taken.`;
  if (mine) { go.disabled = false; go.textContent = `Continue as ${mine.name}`; }
  else if (R.heroes.length >= MAX_HEROES) { go.disabled = true; go.textContent = 'The table is full'; }
  else { go.disabled = !NET.me; go.textContent = 'Create your hero'; }
}
$('btnDmNew').addEventListener('click', () => {
  if (NET.remote && !confirmNew) { confirmNew = true; renderLobby(); return; }
  confirmNew = false; becomeHost(false);
});
$('btnDmResume').addEventListener('click', () => becomeHost(true));
$('btnPlayerGo').addEventListener('click', () => becomePlayer());
$('btnLocal').addEventListener('click', () => {
  role = 'local';
  if (!S || S.hostId) { S = newCampaign(); firstApply = true; lastFx = -1; lastMs = {}; }
  enterGame();
  if (!S.heroes.length) openCreator('local');
});
$('btnLeave').addEventListener('click', () => {
  if (role === 'host' && NET.room) NET.room.presence({ role: null }).catch(() => {});
  if (role === 'player' && NET.room) NET.room.presence({ role: null }).catch(() => {});
  role = 'none'; hostTag = null; actAs = null; targeting = null;
  if (NET.remote) S = null;
  show('lobby');
});

function newCampaign() {
  const prev = S;
  S = blankState();
  S.theme = 0; S.depth = 1;
  genMap('random', true);
  S.log = [];
  logS('A new campaign begins.', 'dm');
  logS(`${S.scene.title}: ${S.scene.text}`, 'dm');
  const fresh = S; S = prev; return fresh;
}
function becomeHost(resume) {
  role = 'host';
  hostTag = { id: Math.random().toString(36).slice(2, 10), at: Date.now() };
  S = resume && NET.remote ? migrate(copy(NET.remote)) : newCampaign();
  S.hostId = hostTag.id; S.hostAt = hostTag.at;
  firstApply = true; lastFx = -1; lastMs = {};
  NET.room.presence({ role: 'dm', at: hostTag.at }).catch(() => {});
  actAs = S.heroes.find(h => h.owner === 'local') ? S.heroes.find(h => h.owner === 'local').id : 'mons';
  enterGame();
  commit();
}
function becomePlayer() {
  if (!NET.remote) return;
  role = 'player';
  S = migrate(copy(NET.remote));
  firstApply = true; lastFx = -1; lastMs = {};
  NET.room.presence({ role: 'player' }).catch(() => {});
  const mine = S.heroes.find(h => h.owner === NET.me);
  if (mine) enterGame(); else openCreator('player');
}
function enterGame() {
  show('game');
  onState();
  syncDmControls(true);
}

/* ================= Character creator ================= */
const PB_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
const QUICK_RACE = { barbarian: 'halforc', bard: 'halfelf', cleric: 'dwarf', druid: 'elf', fighter: 'human', monk: 'elf', paladin: 'dragonborn', ranger: 'elf', rogue: 'halfling', sorcerer: 'tiefling', warlock: 'tiefling', wizard: 'gnome' };
const QUICK_NAMES = ['Brakka', 'Ilsa Vane', 'Pip Tallow', 'Mother Ve', 'Lute', 'Orrin Ash', 'Sela Moss', 'Kael Brand', 'Tamsin Reed', 'Dorn Ironfoot', 'Vex', 'Wren'];
function openCreator(mode) {
  draft.mode = mode;
  if (!CLASSES[draft.cls]) draft.cls = 'fighter';
  if (!RACES[draft.race]) draft.race = 'human';
  if (!draft.base) setArray();
  if (!draft.w || !CLASSES[draft.cls].kit.includes(draft.w)) draft.w = CLASSES[draft.cls].kit[0];
  $('btnCreate').textContent = mode === 'player' ? 'Join the table' : 'Add hero';
  $('heroName').value = draft.name;
  show('creator');
  renderCreator();
}
function assignByPrim(vals) { const prim = CLASSES[draft.cls].prim, ab = {}; prim.forEach((k, i) => { ab[k] = vals[i]; }); return ab; }
function setArray() { draft.method = 'array'; draft.vals = [15, 14, 13, 12, 10, 8]; draft.base = assignByPrim(draft.vals); }
function draftAbilities() { return { ...draft.base }; }
const pbSpent = () => ABIL.reduce((t, k) => t + (PB_COST[draft.base[k]] ?? 99), 0);
function renderCreator() {
  const C = CLASSES[draft.cls], R = RACES[draft.race];
  const grid = $('classGrid');
  if (!grid.children.length) {
    for (const k in CLASSES) {
      const b = el('button', { type: 'button', class: 'class-btn', 'data-cls': k, onclick: () => { draft.cls = k; draft.w = CLASSES[k].kit[0]; if (draft.method !== 'point') draft.base = assignByPrim(draft.vals); renderCreator(); } },
        spriteCanvas(k), el('span', { text: CLASSES[k].name }));
      grid.append(b);
    }
    const rs = $('heroRace'); for (const k in RACES) rs.append(el('option', { value: k, text: RACES[k].name }));
  }
  for (const b of grid.children) { const on = b.dataset.cls === draft.cls; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  $('heroRace').value = draft.race;
  $('raceTrait').textContent = `${Object.entries(R.bonus).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(', ')}${R.plus2 ? ', +1 to two others' : ''}. Speed ${R.speed * 5} ft. ${R.trait}`;
  const sc = $('crSprite').getContext('2d'); sc.imageSmoothingEnabled = false; sc.clearRect(0, 0, 48, 48);
  const dk = { cls: draft.cls, race: draft.race, armor: C.armor, eq: C.kit.find(k => !WEAPONS[k].spell) || draft.w, off: C.shield ? 'shield' : '', shield: C.shield, seat: 0 };
  sc.drawImage(heroDoll(dk).idle0.c, 0, 0, DOLL_W, DOLL_H, 2, 0, 46, 46);
  $('crClass').textContent = `${R.name} ${C.name}`;
  $('crBlurb').textContent = C.blurb;
  for (const [id, m] of [['btnArray', 'array'], ['btnRoll', 'roll'], ['btnPoint', 'point']]) $(id).classList.toggle('on', draft.method === m);
  const base = draftAbilities(), fin = racialScores(base, draft.race), A = $('crAbil'); A.textContent = '';
  for (const k of ABIL) {
    const box = el('div', { class: 'abil', title: ABN[k] }, el('b', { text: k.toUpperCase() }), el('big', { text: String(fin[k]) }), el('i', { text: sign(mod(fin[k])) }));
    if (fin[k] !== base[k]) box.append(el('small', { text: `${base[k]} ${sign(fin[k] - base[k])}` }));
    if (draft.method === 'point') {
      const row = el('div', { class: 'pb' },
        el('button', { class: 'btn tiny', type: 'button', text: '−', 'aria-label': `Lower ${ABN[k]}`, disabled: base[k] <= 8, onclick: () => { draft.base[k]--; renderCreator(); } }),
        el('button', { class: 'btn tiny', type: 'button', text: '+', 'aria-label': `Raise ${ABN[k]}`, disabled: base[k] >= 15 || pbSpent() - PB_COST[base[k]] + PB_COST[base[k] + 1] > 27, onclick: () => { draft.base[k]++; renderCreator(); } }));
      box.append(row);
    }
    A.append(box);
  }
  $('pbNote').textContent = draft.method === 'point' ? `Point buy: ${27 - pbSpent()} of 27 points left. Scores run from 8 to 15 before race.` : draft.method === 'roll' ? 'Rolled scores go into your class\'s most important abilities first.' : 'The standard array (15, 14, 13, 12, 10, 8) goes into your class\'s most important abilities first.';
  const ws = $('heroWeapon'); ws.textContent = '';
  for (const w of C.kit) ws.append(el('option', { value: w, text: `${WEAPONS[w].name} (${WEAPONS[w].dice[0]}d${WEAPONS[w].dice[1]}${isRanged(WEAPONS[w]) ? `, range ${WEAPONS[w].r * 5} ft` : ''}${wProps(WEAPONS[w]) ? `, ${wProps(WEAPONS[w])}` : ''})` }));
  ws.value = draft.w;
  const fake = { ab: fin, lvl: 1, cls: draft.cls, race: draft.race, armor: C.armor, shield: C.shield, eq: draft.w, cond: [], wild: 0, sk: [...new Set([...C.skills, ...(R.skills || [])])] };
  const w = WEAPONS[draft.w];
  const D = $('crDerived'); D.textContent = '';
  const row = (k, v) => { D.append(el('dt', { text: k }), el('dd', { text: v })); };
  row('Hit points', String(Math.max(1, C.hd + mod(fin.con) + hpPerLevel(draft.cls, draft.race))));
  row('Armor class', `${heroAC(fake)} (${ARMOR[C.armor].name}${C.shield && !w.two ? ' + shield' : ''})`);
  row('Speed', `${heroSpeed(fake) * 5} ft (${heroSpeed(fake)} squares)`);
  row('Attack', `${w.name}: ${sign(toHit(fake, w))} to hit, ${dmgText(fake, w)} ${w.dt}`);
  row('Saves', C.saves.map(k => k.toUpperCase()).join(', '));
  row('Skills', fake.sk.map(k => SKILLS[k][0]).join(', '));
  $('crAbility').textContent = `${C.ab.nm}: ${C.ab.desc} ${C.passive}`;
  const known = C.cast ? SPELL_ORDER.filter(k => SPELLS[k].cls.includes(draft.cls)) : [];
  $('crSpells').textContent = known.length ? `Spells as you level: ${known.map(k => `${SPELLS[k].nm} (${ord(SPELLS[k].lv)})`).join(', ')}.` : '';
}
$('heroName').addEventListener('input', e => { draft.name = e.target.value; });
$('heroRace').addEventListener('change', e => { draft.race = e.target.value; renderCreator(); });
$('heroWeapon').addEventListener('change', e => { draft.w = e.target.value; renderCreator(); });
$('btnRoll').addEventListener('click', () => {
  draft.method = 'roll';
  draft.vals = Array.from({ length: 6 }, () => { const r = [d(6), d(6), d(6), d(6)].sort((a, b) => a - b); return r[1] + r[2] + r[3]; }).sort((a, b) => b - a);
  draft.base = assignByPrim(draft.vals);
  renderCreator();
});
$('btnArray').addEventListener('click', () => { setArray(); renderCreator(); });
$('btnPoint').addEventListener('click', () => { draft.method = 'point'; draft.base = assignByPrim([15, 15, 13, 10, 8, 8]); renderCreator(); });
$('btnQuick').addEventListener('click', () => {
  draft.race = QUICK_RACE[draft.cls] || 'human';
  if (!draft.name.trim()) { draft.name = pick(QUICK_NAMES); $('heroName').value = draft.name; }
  setArray(); renderCreator();
  toast(`Quick build: ${RACES[draft.race].name} ${CLASSES[draft.cls].name} with the standard array. Press ${$('btnCreate').textContent} when ready.`);
});
$('btnCrBack').addEventListener('click', () => {
  if (draft.mode === 'player') { role = 'none'; show('lobby'); }
  else if (S && S.heroes.length) show('game');
  else { role = 'none'; show('lobby'); }
});
$('btnCreate').addEventListener('click', () => {
  const a = { k: 'join', name: clean(draft.name, 20) || CLASSES[draft.cls].name, cls: draft.cls, race: draft.race, ab: draftAbilities(), w: draft.w };
  if (draft.mode === 'player') {
    if (!NET.dmOnline) toast('The DM isn\'t at the table yet. Your hero will join as soon as they connect.');
    pendingJoin = a; sendJoin();
    show('game'); onState();
  } else {
    if (S.heroes.length >= MAX_HEROES) { toast('The table is full: five heroes at most.'); return; }
    if (hostAct(a, 'local')) { actAs = S.heroes[S.heroes.length - 1].id; commit(); }
    draft.name = '';
    show('game');
  }
});
let pendingJoin = null, joinTimer = 0;
function sendJoin() {
  clearTimeout(joinTimer);
  if (!pendingJoin || role !== 'player') return;
  if (S && S.heroes.some(h => h.owner === NET.me)) { pendingJoin = null; return; }
  if (NET.dmOnline) NET.room.emit('act', pendingJoin).catch(() => {});
  joinTimer = setTimeout(sendJoin, 3000);
}

/* ================= State flow ================= */
function commit() {
  if (role === 'host' || role === 'local') questTick();
  S.rev++;
  onState();
  if (role === 'host') save();
}
let saving = false, dirty = false;
async function save() {
  if (role !== 'host' || !NET.db) return;
  if (saving) { dirty = true; return; }
  saving = true; dirty = false;
  try { await NET.db.doc('campaign/main').set(copy(S)); }
  catch (e) { toast('The table could not be saved: ' + (e && (e.message || e.code) || 'unknown error')); }
  saving = false;
  if (dirty && role === 'host') save();
}
function onRemote(data) {
  NET.remote = data; NET.remoteKnown = true;
  if (role === 'host' && data && hostTag && data.hostId !== hostTag.id && data.hostAt > hostTag.at) {
    role = 'none'; hostTag = null;
    toast('The table is now being run from another tab or device.');
    show('lobby'); return;
  }
  if (role === 'player' && data) {
    S = migrate(copy(data));
    if ($('creator').hidden) onState();
  }
  if (role === 'player' && !data) { role = 'none'; S = null; show('lobby'); toast('The DM closed the campaign.'); return; }
  if (role === 'none') renderLobby();
  if (restore && restore.role && role === 'none') tryRestore();
}

function onState() {
  if (!S) return;
  syncCustom(S);
  const now = performance.now();
  VIS = partyVis();
  // tween anything that moved
  for (const list of [['h', S.heroes], ['m', S.mons]]) for (const e of list[1]) {
    const key = list[0] + e.id;
    if (e.ms && e.ms !== lastMs[key] && !firstApply && e.mv && e.mv.length > 1) ent(key).path = { pts: e.mv, t0: now + (e.md || 0) };
    lastMs[key] = e.ms;
  }
  // effects
  if (firstApply || S.fxs < lastFx) lastFx = S.fxs;
  else { for (const ev of S.fx) if (ev.s > lastFx) playFx(ev, now); lastFx = S.fxs; }
  firstApply = false;
  // who this device acts as
  if (role === 'host' || role === 'local') {
    const e = S.mode === 'combat' ? S.order[S.cur] : null;
    if (e && e.k === 'h') { const h = heroById(e.id); if (h && (role === 'local' || h.owner === 'local')) actAs = h.id; }
    if (e && e.k === 'm' && !S.autoMon && role === 'host') actAs = 'mons';
    if (actAs !== 'mons' && !heroById(actAs)) actAs = S.heroes.length ? S.heroes[0].id : 'mons';
    if (role === 'local' && actAs === 'mons' && S.heroes.length && !(e && e.k === 'm')) actAs = S.heroes[0].id;
  }
  if (selMon && !monById(selMon)) selMon = null;
  if (pendingJoin && S.heroes.some(h => h.owner === NET.me)) pendingJoin = null;
  reachCache = null;
  renderHUD();
}

/* ================= HUD ================= */
function actingHero() {
  if (!S) return null;
  if (role === 'player') return S.heroes.find(h => h.owner === NET.me) || null;
  if (actAs === 'mons') return null;
  return heroById(actAs) || null;
}
const canDm = () => role === 'host' || role === 'local';
function renderHUD() {
  if ($('game').hidden) return;
  $('scTitle').textContent = S.scene.title || '';
  $('scText').textContent = S.scene.text || '';
  $('sceneBox').hidden = !S.scene.title && !S.scene.text;
  renderTurn();
  renderAsks();
  renderActions();
  renderSheet();
  renderParty();
  renderLog();
  if (canDm()) renderDm();
  renderNetLine();
}
function renderTurn() {
  const tt = $('turnText'), tr = $('tracker');
  tr.textContent = '';
  const me = actingHero();
  if (S.mode !== 'combat') {
    tt.textContent = role === 'player' && !me ? (pendingJoin ? 'Waiting for the DM to seat your hero…' : 'Watching') : 'Exploring: move freely';
    return;
  }
  const e = S.order[S.cur];
  const who = !e ? '' : e.k === 'm' ? 'Monsters' : (heroById(e.id) || {}).name;
  const mine = e && e.k === 'h' && me && me.id === e.id;
  tt.textContent = `Round ${S.round} · ${mine ? 'Your turn' : who + '\'s turn'}`;
  S.order.forEach((o, i) => {
    const h = o.k === 'h' ? heroById(o.id) : null;
    if (o.k === 'h' && !h) return;
    const c = h ? heroCanvas(h) : spriteCanvas((S.mons.find(m => m.awake) || { type: 'goblin' }).type);
    const chip = el('div', { class: 'tk' + (i === S.cur ? ' now' : '') + (h && h.down ? ' down' : ''), title: `Initiative ${o.i}` }, c, el('span', { text: h ? h.name : 'Monsters' }));
    if (h) chip.style.borderLeftColor = SEAT_COL[h.seat];
    tr.append(chip);
  });
}
function renderAsks() {
  const bar = $('askBar'); bar.textContent = '';
  for (const a of S.asks) {
    const h = heroById(a.h); if (!h) continue;
    const mineAsk = role === 'player' ? h.owner === NET.me : true;
    if (!mineAsk) continue;
    const who = role === 'player' ? 'The DM asks you' : `The DM asks ${h.name}`;
    const what = a.save ? `${ABN[a.ab]} saving throw` : a.sk && SKILLS[a.sk] ? `${SKILLS[a.sk][0]} check` : `${ABN[a.ab]} check`;
    const m = a.save ? saveMod(h, a.ab) : a.sk && SKILLS[a.sk] ? skillMod(h, a.sk) : mod(h.ab[a.ab]);
    bar.append(el('div', { class: 'ask' },
      el('p', { text: `${who} for a ${what}${a.secret ? ' (the DM keeps the result secret)' : ` (DC ${a.dc})`}${a.why ? `: ${a.why}` : ''}. Your modifier ${sign(m)}.` }),
      el('button', { class: 'btn primary', type: 'button', text: role === 'player' ? 'Roll d20' : `Roll for ${h.name}`, onclick: () => request({ k: 'check', h: h.id, ask: a.id }) })));
  }
}
function renderActions() {
  const h = actingHero();
  const as = $('actAs');
  as.hidden = !canDm();
  if (canDm()) {
    const want = [...S.heroes.map(x => [String(x.id), `Acting as ${x.name}`]), ...(role === 'host' || S.mode === 'combat' ? [['mons', 'Monsters (DM)']] : [])];
    if (as.options.length !== want.length || want.some((w, i) => as.options[i].value !== w[0] || as.options[i].text !== w[1])) {
      as.textContent = ''; for (const [v, t] of want) as.append(el('option', { value: v, text: t }));
    }
    as.value = String(actAs);
  }
  const eq = $('equipSel');
  eq.hidden = !h;
  if (h) {
    eq.textContent = '';
    for (const k of h.inv) { const w = WEAPONS[k]; eq.append(el('option', { value: k, text: `${w.name} · ${sign(toHit(h, w))} · ${dmgText(h, w)}${isRanged(w) ? ` · ${w.r * 5} ft` : w.r > 1 ? ' · reach' : ''}` })); }
    eq.value = h.eq;
  }
  const C = h ? CLASSES[h.cls] : null;
  const bA = $('btnAbility'), bD = $('btnDash'), bP = $('btnPotion'), bE = $('btnEnd'), bS = $('btnSpells'), bX = $('btnDeath'), bH = $('btnHitDie');
  for (const b of [bA, bD, bP, bE, bS]) b.hidden = !h;
  if (!h) { $('btnActs').hidden = true; $('actMenu').hidden = true; }
  bX.hidden = !(h && h.down && !h.dead && !h.stable && S.mode === 'combat' && isTurn(h) && !(h.t && h.t.ds));
  bH.hidden = !(h && S.rest && S.rest.k === 'short');
  if (h) { bH.textContent = `Spend a hit die (${h.hd} left)`; bH.disabled = !!whyNot(h, { k: 'hitdie', h: h.id }); }
  if (!h) $('spellMenu').hidden = true;
  const hint = $('hint');
  if (!h) {
    if (canDm() && actAs === 'mons') {
      const m = selMon && monById(selMon);
      hint.textContent = m ? `${monName(m)} selected (${m.hp}/${monMax(m)} HP, AC ${monAC(m)}). Click a square to move it, or a hero to attack.` : 'Click a monster to select it.';
      if (S.mode === 'combat' && S.order[S.cur] && S.order[S.cur].k === 'm') hint.textContent += ' Press Next turn in the DM Combat tools when the monsters are done.';
    } else if (role === 'player') hint.textContent = pendingJoin ? 'Your hero will appear as soon as the DM seats them.' : 'You have no hero at this table.';
    else hint.textContent = 'Add a hero from the DM tab, Heroes tools.';
    return;
  }
  const turn = isTurn(h), inCombat = S.mode === 'combat';
  bA.textContent = `${C.ab.nm}${h.cd > 0 ? ` (${h.cd})` : C.ab.rest && h.used[h.cls] ? ' (used)' : C.ab.pool ? ` (${h.loh})` : ''}`;
  bA.title = C.ab.desc;
  bA.disabled = h.down || !turn || h.cd > 0 || !!(C.ab.rest && h.used[h.cls]);
  bS.hidden = !C.cast; bS.disabled = h.down || h.dead;
  bS.classList.toggle('on', !$('spellMenu').hidden || !!(targeting && targeting.kind === 'spell'));
  if (!C.cast) $('spellMenu').hidden = true;
  bA.classList.toggle('on', !!(targeting && targeting.kind === 'ability'));
  bD.hidden = true;
  $('btnActs').hidden = h.down || h.dead; $('btnActs').classList.toggle('on', !$('actMenu').hidden || !!(targeting && ['help', 'off', 'feat'].includes(targeting.kind)));
  const potN = h.pot + ((h.cons && h.cons.pg) || 0) + ((h.cons && h.cons.ps) || 0);
  bP.textContent = `Potion (${potN})`; bP.disabled = !turn || !potN || h.down || actionUsed(h);
  bP.classList.toggle('on', !!(targeting && targeting.kind === 'potion'));
  bE.hidden = !inCombat; bE.disabled = !turn || (h.down && !(h.t && h.t.ds) && !h.stable);
  bP.hidden = h.down;
  const w = WEAPONS[h.eq];
  if (targeting) hint.textContent = targeting.kind === 'potion' ? 'Click yourself or a hero next to you to give the potion. Esc cancels.' : targeting.kind === 'spell' ? `${SPELLS[targeting.sp].nm}${targeting.lv ? ` (${ord(targeting.lv)} level)` : ''}: click ${targeting.tgt === 'enemy' ? 'a monster' : targeting.tgt === 'ally' ? 'a hero' : targeting.tgt === 'line' ? 'a direction' : 'a square'} within ${targeting.r} squares. Esc cancels.` : targeting.kind === 'help' ? 'Click an ally next to you to help them. Esc cancels.' : targeting.kind === 'off' ? 'Click a monster next to you for your off-hand attack. Esc cancels.' : targeting.kind === 'feat' ? `${(featOf(h, targeting.f) || {}).nm}: click a monster in reach. Esc cancels.` : `Choose a target for ${C.ab.nm} (range ${C.ab.r * 5} ft). Esc cancels.`;
  else if (S.paused) hint.textContent = 'The DM has paused the game.';
  else if (h.dead) hint.textContent = `${h.name} has died. Revivify or the DM can bring them back.`;
  else if (h.down && h.stable) hint.textContent = `${h.name} is stable but unconscious at 0 HP. Healing wakes them.`;
  else if (h.down) hint.textContent = `${h.name} is dying (${h.ds.s} successes, ${h.ds.f} failures). ${inCombat && turn ? 'Roll your death save.' : 'Roll a death save on your turn, or get healed.'}`;
  else if (S.rest) hint.textContent = S.rest.k === 'short' ? 'Short rest: spend hit dice to heal. The DM ends the rest.' : 'Long rest: everything comes back when the DM ends the rest.';
  else if (noAct(h)) hint.textContent = `${h.name} is ${condNames(h)} and can't act this turn.`;
  else if (inCombat && !turn) hint.textContent = 'Wait for your turn. You can still change your weapon.';
  else if (inCombat) hint.textContent = `Movement left ${h.t.mv * 5} ft · Action ${h.t.act ? (h.t.atk > 0 ? `${h.t.atk} attack${h.t.atk > 1 ? 's' : ''} left` : 'used') : `ready (${attacksPer(h, heroWeapon(h))} attack${attacksPer(h, heroWeapon(h)) > 1 ? 's' : ''})`} · Bonus ${h.t.bonus ? 'used' : 'ready'} · Reaction ${h.ra ? 'used' : 'ready'}${h.quick ? ' · next spell quickened' : ''}. Click a square to move, a monster to attack with your ${heroWeapon(h).name}.`;
  else hint.textContent = `Click a square to walk there, or a monster to attack with your ${heroWeapon(h).name}. Arrow keys or WASD step; C opens spells.`;
}
$('actAs').addEventListener('change', e => { actAs = e.target.value === 'mons' ? 'mons' : +e.target.value; selMon = null; targeting = null; reachCache = null; renderHUD(); });
$('equipSel').addEventListener('change', e => { const h = actingHero(); if (h) request({ k: 'equip', h: h.id, w: e.target.value }); });
$('btnAbility').addEventListener('click', () => abilityPressed());
$('btnPotion').addEventListener('click', () => potionPressed());
$('btnDash').addEventListener('click', () => { const h = actingHero(); if (h) request({ k: 'dash', h: h.id }); });
$('btnEnd').addEventListener('click', () => { const h = actingHero(); if (h) request({ k: 'end', h: h.id }); });
$('btnDeath').addEventListener('click', () => { const h = actingHero(); if (h) request({ k: 'death', h: h.id }); });
$('btnHitDie').addEventListener('click', () => { const h = actingHero(); if (h) request({ k: 'hitdie', h: h.id }); });
$('btnSpells').addEventListener('click', () => toggleSpellMenu());

function abilityPressed() {
  const h = actingHero(); if (!h) return;
  const ab = CLASSES[h.cls].ab;
  if (targeting && targeting.kind === 'ability') { targeting = null; renderActions(); return; }
  if (ab.tgt === 'self') { request({ k: 'ability', h: h.id }); return; }
  if (h.cd > 0 || !isTurn(h) || (ab.rest && h.used[h.cls]) || (ab.pool && h.loh <= 0)) { toast(whyNot(h, { k: 'ability', h: h.id }) || 'Not now.'); return; }
  targeting = { kind: 'ability', tgt: ab.tgt, r: ab.r, rad: ab.rad };
  renderActions();
}
function potionPressed() {
  const h = actingHero(); if (!h) return;
  if (targeting && targeting.kind === 'potion') { targeting = null; renderActions(); return; }
  const p = h.pot ? 'pot' : h.cons && h.cons.pg ? 'pg' : 'ps';
  const others = S.heroes.filter(o => o !== h && !o.dead && cheb(o, h) <= 1 && (o.down || o.hp < o.hpMax));
  if (!others.length) { request({ k: 'potion', h: h.id, t: h.id, p }); return; }
  targeting = { kind: 'potion', tgt: 'ally', r: 1, p };
  renderActions();
}

function request(a) {
  if (!S) return;
  const h = heroById(a.h);
  const why = whyNot(h, a);
  if (why) { toast(why); return; }
  targeting = null; $('spellMenu').hidden = true; $('actMenu').hidden = true;
  if (role === 'player') {
    if (!NET.dmOnline) { toast('The DM isn\'t connected, so the game is paused.'); return; }
    NET.room.emit('act', a).catch(e => toast('Could not reach the table: ' + (e && e.code || 'error')));
    renderActions();
  } else if (hostAct(a, 'host')) commit();
}

/* ---------- character sheet ---------- */
let sheetHero = null;
function renderSheet() {
  const P = $('tab-sheet'); P.textContent = '';
  const h = actingHero() || heroById(sheetHero) || (canDm() ? null : null);
  if (!h) {
    if (canDm() && selMon && monById(selMon)) {
      const m = monById(selMon), M = MON[m.type];
      P.append(el('div', { class: 'sheet-head' }, spriteCanvas(m.type), el('div', {}, el('h2', { text: monName(m) }), el('p', { class: 'muted', text: m.nm ? M.name : (M.undead ? 'Undead' : 'Monster') }))));
      const dl = el('dl', { class: 'kv' });
      const row = (k, v) => dl.append(el('dt', { text: k }), el('dd', { text: v }));
      row('Hit points', `${m.hp} / ${monMax(m)}`); row('Armor class', String(monAC(m))); row('Attack', `${sign(M.atk)} to hit, ${M.dmg[0]}d${M.dmg[1]}${sign(M.dmg[2])} ${M.dt}${M.r ? `, range ${M.r * 5} ft` : ''}`);
      row('Speed', `${M.sp * 5} ft`); row('XP', String(M.xp)); row('Status', m.awake ? 'Hunting the party' : 'Unaware');
      P.append(dl);
      return;
    }
    P.append(el('p', { class: 'muted', text: role === 'player' ? 'Your hero will show here once the DM seats them.' : 'Choose a hero in the acting-as menu, or add one from the DM tab.' }));
    return;
  }
  const C = CLASSES[h.cls], w = WEAPONS[h.eq], R = RACES[h.race] || RACES.human;
  const pic = heroCanvas(h); pic.style.borderColor = SEAT_COL[h.seat];
  const status = [h.dead ? 'dead' : h.down ? (h.stable ? 'stable at 0 HP' : 'dying') : '', h.rage ? 'raging' : '', h.wild ? 'beast form' : '', h.insp ? 'inspired' : '', h.conc ? `concentrating on ${SPELLS[h.conc.sp] ? SPELLS[h.conc.sp].nm : ''}` : ''].filter(Boolean);
  P.append(el('div', { class: 'sheet-head' }, pic, el('div', {}, el('h2', { text: h.name }), el('p', { text: `Level ${h.lvl} ${R.name} ${C.name}` }), status.length ? el('p', { class: 'small warn', text: status.join(' · ') }) : null)));
  P.append(el('div', { text: `HP ${h.hp} / ${h.hpMax}${h.tmp ? ` (+${h.tmp} temporary)` : ''}` }), el('div', { class: 'bar' }, barFill(h.hp / h.hpMax)));
  if (h.down && !h.dead) P.append(el('p', { class: 'deathsaves', text: `Death saves: ${'●'.repeat(h.ds.s)}${'○'.repeat(3 - h.ds.s)} successes · ${'✖'.repeat(h.ds.f)}${'○'.repeat(3 - Math.min(3, h.ds.f))} failures` }));
  P.append(el('div', { text: h.lvl >= 20 ? `XP ${h.xp} (max level)` : `XP ${h.xp} / ${xpNeed(h)}` }), el('div', { class: 'bar xp' }, barFill(h.lvl >= 20 ? 1 : (h.xp - XPT[h.lvl - 1]) / (xpNeed(h) - XPT[h.lvl - 1]))));
  const st = el('div', { class: 'statline' });
  const cell = (k, v) => st.append(el('div', {}, el('span', { text: k }), el('span', { text: v })));
  cell('AC', String(heroAC(h))); cell('Speed', `${heroSpeed(h) * 5} ft`); cell('Prof', sign(prof(h)));
  cell('Init', sign(mod(h.ab.dex))); cell('Hit dice', `${h.hd}/${h.lvl} d${C.hd}`); cell('Passive Perc.', String(10 + skillMod(h, 'perception')));
  cell('Potions', String(h.pot)); cell('Gold', String(h.gold)); cell('Spell DC', C.cast ? String(spellDC(h)) : '—');
  P.append(st);
  if (h.cond && h.cond.length) {
    const cl = el('div', { class: 'conds' });
    for (const c of h.cond) { const M = COND[c.k] || { nm: c.k, col: '#999', desc: '' }; const t = el('span', { class: 'cond', title: M.desc, text: `${M.nm}${c.r < 100 ? ` · ${c.r} rd` : ''}` }); t.style.borderColor = M.col; cl.append(t); }
    P.append(cl);
  }
  const A = el('div', { class: 'abil-grid' });
  for (const k of ABIL) A.append(el('div', { class: 'abil' + (saveProf(h, k) ? ' prof' : ''), title: `${ABN[k]}. Save ${sign(saveMod(h, k))}${saveProf(h, k) ? ' (proficient)' : ''}` }, el('b', { text: k.toUpperCase() }), el('big', { text: String(h.ab[k]) }), el('i', { text: sign(mod(h.ab[k])) }), el('small', { text: `save ${sign(saveMod(h, k))}` })));
  P.append(A);
  if (C.cast) {
    P.append(el('h3', { text: 'Spell slots' }));
    const sl = el('div', { class: 'slots' });
    if (C.cast === 'pact') { const pc = pact(h); sl.append(el('span', { text: `Pact ${ord(pc.lv)}: ${'◆'.repeat(slotsLeft(h, pc.lv))}${'◇'.repeat(pc.n - slotsLeft(h, pc.lv))}` })); }
    else { const t = slotTable(h); if (!t.length) sl.append(el('span', { class: 'muted', text: 'Spellcasting starts at level 2.' })); t.forEach((n, i) => sl.append(el('span', { text: `${ord(i + 1)}: ${'◆'.repeat(slotsLeft(h, i + 1))}${'◇'.repeat(n - slotsLeft(h, i + 1))}` }))); }
    P.append(sl);
  }
  P.append(el('h3', { text: 'Skills' }));
  const sk = el('ul', { class: 'skills' });
  for (const k of Object.keys(SKILLS)) sk.append(el('li', { class: h.sk.includes(k) ? 'prof' : '' }, el('span', { text: SKILLS[k][0] }), el('span', { text: sign(skillMod(h, k)) })));
  P.append(sk);
  const mine = role !== 'player' || h.owner === NET.me;
  P.append(el('h3', { text: 'Weapons and cantrips' }));
  const wl = el('ul', { class: 'list' });
  for (const k of h.inv) {
    const W2 = WEAPONS[k];
    const nm = el('span', { text: `${W2.name} · ${sign(toHit(h, W2))} · ${dmgText(h, W2)} ${W2.dt}${isRanged(W2) ? ` · ${W2.r * 5} ft` : ''}${wProps(W2) ? ` · ${wProps(W2)}` : ''}` });
    if (W2.rar) { nm.style.color = RARITY[W2.rar].col; nm.title = RARITY[W2.rar].nm; }
    wl.append(el('li', {}, nm, k === h.eq ? el('span', { class: 'eq', text: 'Equipped' }) : mine ? el('button', { class: 'btn small', type: 'button', text: 'Equip', onclick: () => request({ k: 'equip', h: h.id, w: k }) }) : null));
  }
  P.append(wl);
  P.append(el('h3', { text: 'Armor' }));
  const al = el('ul', { class: 'list' });
  for (const k of h.arms) {
    const nm = el('span', { text: ARMOR[k].name }); if (ARMOR[k].rar) nm.style.color = RARITY[ARMOR[k].rar].col;
    al.append(el('li', {}, nm, k === h.armor ? el('span', { class: 'eq', text: 'Worn' }) : mine ? el('button', { class: 'btn small', type: 'button', text: 'Wear', onclick: () => request({ k: 'wear', h: h.id, a: k }) }) : null));
  }
  if (h.shield) al.append(el('li', {}, el('span', { text: 'Shield' }), el('span', { class: w.two ? 'muted' : 'eq', text: w.two ? 'Unused (two-handed weapon)' : '+2 AC' })));
  P.append(al);
  if (h.items.length) {
    P.append(el('h3', { text: 'Treasure and wondrous items (see the Bag tab)' }));
    const tl = el('ul', { class: 'list' });
    for (const t of h.items) { const it = typeof t === 'string' ? { nm: t, rar: 'rare' } : t; const s2 = el('span', { text: `${it.k && ITEMS[it.k] ? ITEMS[it.k].nm : it.nm} · ${(RARITY[it.rar] || RARITY.rare).nm}${it.k && h.att && h.att.includes(it.uid) ? ' · attuned' : ''}` }); s2.style.color = (RARITY[it.rar] || RARITY.rare).col; tl.append(el('li', {}, s2)); }
    P.append(tl);
  }
  P.append(el('h3', { text: C.ab.nm }), el('p', { class: 'small', text: `${C.ab.desc}${C.ab.bonus ? ' Bonus action.' : ''}${C.ab.cd ? ` Recharges after ${C.ab.cd} turns.` : ''}${C.ab.pool ? ` Pool left: ${h.loh} HP.` : ''}` }));
  P.append(el('h3', { text: 'Class and race' }), el('p', { class: 'small', text: `${C.passive} ${R.trait}` }));
}
function barFill(f) { const i = el('i'); i.style.width = Math.max(0, Math.min(1, f)) * 100 + '%'; return i; }
function renderParty() {
  const P = $('tab-party'); P.textContent = '';
  if (!S.heroes.length) { P.append(el('p', { class: 'muted', text: 'No heroes at the table yet.' })); return; }
  for (const h of S.heroes) {
    const pic = heroCanvas(h); pic.style.borderColor = SEAT_COL[h.seat];
    const who = h.owner === 'local' ? (role === 'local' ? 'this device' : 'played by the DM') : (role === 'player' && h.owner === NET.me ? 'you' : 'player');
    const tags = [`AC ${heroAC(h)}`, heroWeapon(h).name, `${h.pot} potion${h.pot === 1 ? '' : 's'}`];
    if (h.dead) tags.unshift('DEAD'); else if (h.down) tags.unshift(h.stable ? 'STABLE' : `DYING ${h.ds.s}✓ ${h.ds.f}✖`);
    if (h.rage) tags.push('raging'); if (h.insp) tags.push('inspired'); if (h.wild) tags.push('beast form');
    if (h.conc) tags.push(`concentrating: ${SPELLS[h.conc.sp] ? SPELLS[h.conc.sp].nm : ''}`);
    for (const c of h.cond || []) if (COND[c.k]) tags.push(COND[c.k].nm.toLowerCase());
    P.append(el('div', { class: 'pcard' }, pic,
      el('div', { class: 'who' }, el('strong', { text: h.name }), el('span', { class: 'muted', text: `Lv ${h.lvl} ${(RACES[h.race] || RACES.human).name} ${CLASSES[h.cls].name} · ${who}` })),
      el('div', {}, el('div', { text: `HP ${h.hp}/${h.hpMax}` }), el('div', { class: 'bar' }, barFill(h.hp / h.hpMax)), el('div', { class: 'tags', text: tags.join(' · ') }))));
  }
}
let logLen = -1, logLast = '';
function renderLog() {
  const L = $('log');
  const last = S.log.length ? S.log[S.log.length - 1].t : '';
  if (S.log.length === logLen && last === logLast) return;
  logLen = S.log.length; logLast = last;
  L.textContent = '';
  for (const e of S.log) L.append(el('li', { class: ['good', 'bad', 'loot', 'you', 'dm', 'turn'].includes(e.c) ? e.c : '', text: e.t }));
  const P = $('tab-log'); P.scrollTop = P.scrollHeight;
}

/* ---------- side tabs ---------- */
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => openTab(t.dataset.tab)));
function openTab(name) {
  document.querySelectorAll('.tab').forEach(t => { t.classList.toggle('on', t.dataset.tab === name); t.setAttribute('aria-selected', t.dataset.tab === name); });
  document.querySelectorAll('.tabpanel').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
  if (name === 'log') { const P = $('tab-log'); P.scrollTop = P.scrollHeight; }
}
let dmSub = 'scene';
document.querySelectorAll('.sub').forEach(b => b.addEventListener('click', () => {
  dmSub = b.dataset.sub;
  document.querySelectorAll('.sub').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.dm-pane').forEach(p => { p.hidden = p.id !== 'dm-' + dmSub; });
}));

/* ================= DM screen ================= */
const TOOLS = [['play', 'Play'], ['move', 'Move token'], ['erase', 'Erase'], ['.', 'Floor'], ['#', 'Wall'], ['+', 'Door'], ['~', 'Water'], ['^', 'Lava'], ['>', 'Stairs'], ['prop', 'Prop'], ['trap', 'Trap'], ['spawn', 'Party start'], ['mon', 'Monster'], ['item', 'Item']];
let tool = 'play';
(function buildDm() {
  const g = $('toolGrid');
  for (const [k, label] of TOOLS) g.append(el('button', { class: 'btn' + (k === 'play' ? ' on' : ''), type: 'button', 'data-tool': k, text: label, onclick: () => setTool(k) }));
  const mt = $('monType');
  for (const k in MON) mt.append(el('option', { value: k, text: `${MON[k].name} · CR ${MON[k].cr} · HP ${MON[k].hp} · AC ${MON[k].ac}` }));
  const it = $('itemType');
  const opt = (parent, v, t) => parent.append(el('option', { value: v, text: t }));
  opt(it, 'potion', 'Potion of healing'); opt(it, 'gold', 'Pile of gold'); opt(it, 'chest', 'Treasure chest (random)'); opt(it, 'treasure', 'Custom treasure (name below)');
  const gw = el('optgroup', { label: 'Weapons' }); for (const k of MUNDANE_LOOT) opt(gw, 'w:' + k, WEAPONS[k].name); it.append(gw);
  const gm = el('optgroup', { label: 'Magic weapons' }); for (const k of MAGIC_LOOT) opt(gm, 'w:' + k, WEAPONS[k].name); it.append(gm);
  const ga = el('optgroup', { label: 'Armor' }); for (const k of ARMOR_LOOT.concat(MAGIC_ARMOR)) opt(ga, 'a:' + k, ARMOR[k].name); opt(ga, 'a:shield', 'Shield'); it.append(ga);
  const gs = $('giveSel');
  const gg = el('optgroup', { label: 'Rewards' });
  opt(gg, 'potion', 'Potion of healing'); opt(gg, 'gold:25', '25 gold'); opt(gg, 'gold:100', '100 gold'); opt(gg, 'gold:300', '300 gold'); opt(gg, 'xp:100', '100 XP'); opt(gg, 'xp:300', '300 XP'); opt(gg, 'level', 'One level (milestone)'); opt(gg, 'treasure', 'Custom treasure (name and rarity below)');
  const gi = el('optgroup', { label: 'Wondrous items' }); for (const k in ITEMS) opt(gi, 'i:' + k, `${ITEMS[k].nm} (${RARITY[ITEMS[k].rar].nm})`);
  const gp = el('optgroup', { label: 'Potions and coins' }); opt(gp, 'pg', CONS.pg.nm); opt(gp, 'ps', CONS.ps.nm); opt(gp, 'coin:sp:50', '50 silver'); opt(gp, 'coin:pp:10', '10 platinum'); opt(gp, 'coin:cp:100', '100 copper');
  gs.append(gg, gp, gi, gw.cloneNode(true), gm.cloneNode(true), ga.cloneNode(true));
  const gi2 = gi.cloneNode(true); it.append(gi2); opt(it, 'pg', CONS.pg.nm); opt(it, 'ps', CONS.ps.nm);
  const ab = $('askAb');
  const gA = el('optgroup', { label: 'Abilities' }); for (const k of ABIL) opt(gA, k, ABN[k]);
  const gS = el('optgroup', { label: 'Skills' }); for (const k of Object.keys(SKILLS)) opt(gS, 'sk:' + k, `${SKILLS[k][0]} (${SKILLS[k][1].toUpperCase()})`);
  ab.append(gS, gA); ab.value = 'sk:perception';
  for (const id of ['giveRar', 'itemRar']) { const r = $(id); if (r) { for (const k in RARITY) opt(r, k, RARITY[k].nm); r.value = 'rare'; } }
  const pt = $('propType'); for (const k in PROPS) opt(pt, k, PROPS[k].nm);
  const tt = $('trapType'); for (const k in TRAPS) opt(tt, k, `${TRAPS[k].nm} (DC ${TRAPS[k].dc})`);
  const propInfo = () => { const P = PROPS[pt.value]; $('propInfo').textContent = [P.block ? 'blocks movement' : 'walkable', P.tall ? 'blocks sight' : '', P.diff ? 'difficult terrain' : '', P.light ? `light ${Math.round(P.light * 5)} ft` : ''].filter(Boolean).join(', ') + '.'; };
  pt.addEventListener('change', propInfo); propInfo();
  tt.addEventListener('change', () => { $('trapDc').value = TRAPS[tt.value].dc; }); $('trapDc').value = TRAPS[tt.value].dc;
  monInfo();
})();
function setTool(k) {
  tool = k; selMove = null;
  document.querySelectorAll('#toolGrid .btn').forEach(b => b.classList.toggle('on', b.dataset.tool === k));
  $('monOpts').hidden = k !== 'mon'; $('itemOpts').hidden = k !== 'item'; $('propOpts').hidden = k !== 'prop'; $('trapOpts').hidden = k !== 'trap';
  if (k !== 'play') { targeting = null; }
}
function monInfo() { const M = MON[$('monType').value]; $('monInfo').textContent = `${sign(M.atk)} to hit, ${M.dmg[0]}d${M.dmg[1]}${sign(M.dmg[2])} ${M.dt}${M.r ? `, range ${M.r}` : ''}, speed ${M.sp}, ${M.xp} XP${M.undead ? ', undead' : ''}${M.regen ? ', regenerates unless burned' : ''}${M.breath ? ', fire breath' : ''}.`; }
$('monType').addEventListener('change', monInfo);
const activeTool = () => (canDm() && !$('tab-dm').hidden && dmSub === 'build') ? tool : 'play';

function syncDmControls(force) {
  if (!canDm() || !S) return;
  const setIf = (id, prop, v) => { const e = $(id); if (force || document.activeElement !== e) e[prop] = v; };
  setIf('dmFog', 'checked', S.fog); setIf('dmAutoCombat', 'checked', S.autoCombat); setIf('dmAutoMon', 'checked', S.autoMon);
  setIf('dmTheme', 'value', String(S.theme)); setIf('dmDepth', 'value', String(Math.min(6, S.depth))); setIf('dmAmb', 'value', String(S.amb || 0));
  if (force) { $('dmTitle').value = S.scene.title || ''; $('dmText').value = S.scene.text || ''; }
}
function renderMapList() {
  const L = $('mapList'), ids = Object.keys(S.maps || {});
  const sig = ids.map(k => k + S.maps[k].nm + S.maps[k].at).join();
  if (L.dataset.sig === sig) return; L.dataset.sig = sig; L.textContent = '';
  if (!ids.length) L.append(el('li', { class: 'muted small', text: 'No saved maps yet.' }));
  for (const k of ids) { const M = S.maps[k]; let armed = false; const del = el('button', { class: 'btn small', type: 'button', text: 'Delete' }); del.addEventListener('click', () => { if (!armed) { armed = true; del.textContent = 'Sure?'; setTimeout(() => { armed = false; del.textContent = 'Delete'; }, 3000); return; } dmDo(() => DM.mapDel(k)); });
    L.append(el('li', {}, el('span', { text: `${M.nm} · ${(M.mons || []).length} monsters, ${(M.traps || []).length} traps` }), el('span', {}, el('button', { class: 'btn small primary', type: 'button', text: 'Load', onclick: () => dmDo(() => DM.mapLoad(k)) }), del))); }
}
function renderDm() {
  syncDmControls(false);
  renderMapList();
  renderDmExtra();
  const hs = $('dmHero'), keep = hs.value;
  const want = S.heroes.map(h => [String(h.id), `${h.name} (${CLASSES[h.cls].name}, ${h.hp}/${h.hpMax} HP)`]);
  if (hs.options.length !== want.length || want.some((w, i) => hs.options[i].value !== w[0] || hs.options[i].text !== w[1])) {
    hs.textContent = ''; for (const [v, t] of want) hs.append(el('option', { value: v, text: t }));
    if (want.some(w => w[0] === keep)) hs.value = keep;
  }
  const e = S.mode === 'combat' ? S.order[S.cur] : null;
  $('dmFightState').textContent = S.mode === 'combat' ? `Round ${S.round}. ${e ? (e.k === 'm' ? 'Monsters\' turn.' : `${(heroById(e.id) || {}).name}'s turn.`) : ''} ${S.mons.filter(m => m.awake).length} monsters in the fight.` : `Exploring. ${S.mons.length} monsters on the map, ${S.mons.filter(m => m.awake).length} aware of the party.`;
  $('btnStartCombat').disabled = S.mode === 'combat';
  $('btnNextTurn').disabled = $('btnEndCombat').disabled = S.mode !== 'combat';
  $('btnAddHero').disabled = S.heroes.length >= MAX_HEROES;
  $('btnStartCombat').disabled = S.mode === 'combat' || !!S.rest;
}
const dmDo = fn => { if (!canDm() || !S) return; fxDelay = 0; fn(); commit(); };
$('btnNarrate').addEventListener('click', () => {
  const t = $('dmTitle').value, x = $('dmText').value;
  if (!t.trim() && !x.trim()) { toast('Write a title or some narration first.'); return; }
  dmDo(() => DM.narrate(t, x));
});
const genWith = kind => dmDo(() => { DM.gen(kind, $('dmPopulate').checked && kind !== 'blank', +$('dmTheme').value, +$('dmDepth').value); });
$('btnGenRandom').addEventListener('click', () => genWith('random'));
$('btnGenHall').addEventListener('click', () => genWith('hall'));
$('btnGenCave').addEventListener('click', () => genWith('cave'));
$('dmAmb').addEventListener('change', e => dmDo(() => DM.ambient(+e.target.value)));
$('btnGather').addEventListener('click', () => dmDo(() => DM.gather()));
$('btnMapSave').addEventListener('click', () => { let id = null; dmDo(() => { id = DM.mapSave($('mapName').value); }); if (!id) toast('The library holds 8 maps. Delete one first.'); else { toast('Map saved.'); $('mapName').value = ''; } });
$('btnGenBlank').addEventListener('click', () => { genWith('blank'); toast('Pick a tool in Build to draw your map.'); });
$('dmTheme').addEventListener('change', e => dmDo(() => { S.theme = +e.target.value; }));
$('dmDepth').addEventListener('change', e => dmDo(() => { S.depth = +e.target.value; }));
$('dmFog').addEventListener('change', e => dmDo(() => { S.fog = e.target.checked; }));
$('dmAutoCombat').addEventListener('change', e => dmDo(() => { S.autoCombat = e.target.checked; }));
$('dmAutoMon').addEventListener('change', e => dmDo(() => { S.autoMon = e.target.checked; }));
let seeAll = true;
$('dmSeeAll').checked = seeAll;
$('dmSeeAll').addEventListener('change', e => { seeAll = e.target.checked; });
$('btnStartCombat').addEventListener('click', () => dmDo(() => { if (!S.heroes.some(h => !h.down)) return toast('No hero is standing.'); S.mons.forEach(m => { if (VIS[m.y * W + m.x] === 1) m.awake = true; }); if (!S.mons.some(m => m.awake)) logS('The DM calls for initiative, though no foe is in sight.', 'dm'); startCombat(); }));
$('btnNextTurn').addEventListener('click', () => dmDo(() => advance()));
$('btnEndCombat').addEventListener('click', () => dmDo(() => endCombat()));
$('btnRunMon').addEventListener('click', () => dmDo(() => {
  const was = S.mons.filter(m => m.awake).length;
  if (!was) return toast('No monster is aware of the party yet.');
  logS('The monsters act!', 'turn'); runMonsters();
  const e = S.order[S.cur]; if (S.mode === 'combat' && e && e.k === 'm') advance();
}));
$('btnAddHero').addEventListener('click', () => openCreator('local'));
const dmHero = () => +$('dmHero').value;
document.querySelectorAll('[data-hp]').forEach(b => b.addEventListener('click', () => { const id = dmHero(); if (id) dmDo(() => DM.hp(id, +b.dataset.hp)); }));
$('btnRevive').addEventListener('click', () => { const id = dmHero(); if (id) dmDo(() => DM.full(id)); });
$('btnGive').addEventListener('click', () => {
  const id = dmHero(); if (!id) return toast('Choose a hero first.');
  const spec = $('giveSel').value;
  if (spec === 'treasure' && !$('giveName').value.trim()) return toast('Name the treasure first.');
  dmDo(() => DM.give(id, spec, $('giveName').value, $('giveRar').value));
  if (spec === 'treasure') $('giveName').value = '';
});
$('btnAsk').addEventListener('click', () => {
  const ids = $('askAll').checked ? S.heroes.map(h => h.id) : [dmHero()].filter(Boolean);
  if (!ids.length) return toast('Choose a hero first.');
  const v = $('askAb').value;
  dmDo(() => DM.ask(ids, { ab: v.startsWith('sk:') ? SKILLS[v.slice(3)][1] : v, sk: v.startsWith('sk:') ? v.slice(3) : null, save: $('askSave').checked, dc: +$('askDc').value, why: $('askWhy').value, secret: $('askSecret').checked }));
});
let kickArmed = 0;
$('btnKick').addEventListener('click', () => {
  const id = dmHero(); if (!id) return;
  const h = heroById(id);
  if (kickArmed !== id) { kickArmed = id; $('btnKick').textContent = `Click again to remove ${h.name}`; setTimeout(() => { kickArmed = 0; $('btnKick').textContent = 'Remove hero from the table'; }, 3000); return; }
  kickArmed = 0; $('btnKick').textContent = 'Remove hero from the table';
  dmDo(() => DM.kick(id));
});

/* ================= Canvas input ================= */
const cv = $('view'), ctx = cv.getContext('2d');
const ZOOMS = [1, 2, 3];
let zoomIdx = 1, cam = { x: 0, y: 0 }, freeCam = false, hover = null;
$('btnZoomIn').addEventListener('click', () => { zoomIdx = Math.min(2, zoomIdx + 1); });
$('btnZoomOut').addEventListener('click', () => { zoomIdx = Math.max(0, zoomIdx - 1); });
$('btnFollow').addEventListener('click', () => { freeCam = false; });
function tileFromEvent(e) {
  const r = cv.getBoundingClientRect(), z = ZOOMS[zoomIdx];
  const px = (e.clientX - r.left) * CW / r.width, py = (e.clientY - r.top) * CH / r.height;
  const wx = cam.x + px / z, wy = cam.y + py / z;
  return { x: Math.floor(wx / T), y: Math.floor(wy / T) };
}
let ptr = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!S) return;
  cv.setPointerCapture(e.pointerId);
  const t = tileFromEvent(e);
  ptr = { x0: e.clientX, y0: e.clientY, cx: cam.x, cy: cam.y, pan: e.button === 2 || e.button === 1 || e.shiftKey, moved: false, paint: false };
  const tl = activeTool();
  if (!ptr.pan && e.button === 0 && ['.', '#', '+', '~', '^', '>', 'erase'].includes(tl)) { pushUndo(); ptr.paint = true; paintAt(t, tl); }
});
cv.addEventListener('pointermove', e => {
  if (!S) return;
  hover = tileFromEvent(e);
  if (!ptr) return;
  const dx = e.clientX - ptr.x0, dy = e.clientY - ptr.y0;
  if (Math.hypot(dx, dy) > 8) ptr.moved = true;
  if (ptr.paint) { paintAt(hover, activeTool()); return; }
  if (ptr.moved) {
    const r = cv.getBoundingClientRect(), z = ZOOMS[zoomIdx];
    cam.x = ptr.cx - dx * CW / r.width / z; cam.y = ptr.cy - dy * CH / r.height / z; freeCam = true;
  }
});
cv.addEventListener('pointerup', e => {
  if (!S || !ptr) return;
  const p = ptr; ptr = null;
  if (p.paint) { flushPaint(); return; }
  if (!p.moved && !p.pan && e.button === 0) clickTile(tileFromEvent(e));
});
cv.addEventListener('pointerleave', () => { hover = null; });
let paintDirty = false;
function paintAt(t, tl) {
  if (!canDm()) return;
  let ok = false;
  const b = +$('brushSize').value === 3 && tl !== '>' ? 1 : 0;
  for (let dy = -b; dy <= b; dy++) for (let dx = -b; dx <= b; dx++) {
    if (tl === 'erase') ok = DM.erase(t.x + dx, t.y + dy) || ok;
    else ok = DM.paint(t.x + dx, t.y + dy, tl) || ok;
  }
  if (ok) { paintDirty = true; VIS = partyVis(); }
}
const undoStack = [];
function pushUndo() { if (!S) return; undoStack.push({ map: S.map, props: S.props, traps: S.traps, items: S.items.slice(), mons: S.mons.slice() }); if (undoStack.length > 15) undoStack.shift(); }
$('btnUndo').addEventListener('click', () => {
  const u = undoStack.pop(); if (!u) return toast('Nothing to undo.');
  dmDo(() => { S.map = u.map; S.props = u.props; S.traps = u.traps; S.items = u.items; S.mons = u.mons.filter(m => S.mons.includes(m) || true); updateVision(); });
});
function flushPaint() { if (paintDirty) { paintDirty = false; updateVision(); commit(); } }

function clickTile(t) {
  if (t.x < 0 || t.y < 0 || t.x >= W || t.y >= H) return;
  if (typeof qPick !== 'undefined' && qPick >= 0 && canDm()) { const r = qRows[qPick]; qPick = -1; if (r && walk(t.x, t.y)) { r.x = t.x; r.y = t.y; toast('Spot picked.'); } renderQRows(); return; }
  if (encPicking && canDm()) { encPicking = false; encSpot = walk(t.x, t.y) ? [t.x, t.y] : null; renderDmExtra(); toast(encSpot ? 'Spot picked. Foes will appear around it.' : 'Pick a floor square.'); return; }
  const tl = activeTool();
  const m = monAt(t.x, t.y), h2 = heroAt(t.x, t.y);
  if (tl === 'prop') { pushUndo(); dmDo(() => { if (!DM.prop(t.x, t.y, $('propType').value)) toast('Props go on an empty floor square.'); }); return; }
  if (tl === 'trap') { pushUndo(); dmDo(() => { if (DM.trap(t.x, t.y, $('trapType').value)) { const tr = S.traps[S.traps.length - 1]; const dc = +$('trapDc').value; if (dc >= 5 && dc <= 25) tr.dc = dc; } else toast('Traps go on a floor square.'); }); return; }
  if (tl === 'spawn') { dmDo(() => { if (DM.spawnAt(t.x, t.y)) toast('Party start point set. Use "Bring the party to the start point" in Scene to move everyone.'); else toast('Pick an open floor square.'); }); return; }
  if (tl === 'mon') { pushUndo(); dmDo(() => { if (!DM.placeMon(t.x, t.y, $('monType').value, { nm: $('monName').value, hp: +$('monHp').value, ac: +$('monAc').value })) toast('Place monsters on an empty floor square.'); }); return; }
  if (tl === 'item') {
    pushUndo();
    const spec = $('itemType').value;
    if (spec === 'treasure' && !$('itemName').value.trim()) { toast('Name the treasure first.'); return; }
    dmDo(() => { if (!DM.placeItem(t.x, t.y, spec, $('itemName').value, $('itemRar') ? $('itemRar').value : 'rare')) toast('Place items on an empty floor square.'); });
    return;
  }
  if (tl === 'move') {
    if (!selMove) { if (h2) selMove = { k: 'h', id: h2.id }; else if (m) selMove = { k: 'm', id: m.id }; else toast('Click a hero or monster to pick it up.'); return; }
    const sm = selMove; selMove = null;
    dmDo(() => { if (!DM.teleport(sm.k, sm.id, t.x, t.y)) toast('That square is blocked.'); });
    return;
  }
  // play
  if (canDm() && actAs === 'mons') {
    if (m) { selMon = m.id; renderHUD(); return; }
    const sm = selMon && monById(selMon);
    if (!sm) { if (h2) { actAs = h2.id; renderHUD(); } return; }
    if (h2) { dmDo(() => DM.monAttack(sm.id, h2.id)); return; }
    dmDo(() => { if (!DM.teleport('m', sm.id, t.x, t.y)) toast('That square is blocked.'); });
    return;
  }
  const h = actingHero();
  if (!h) { if (canDm() && h2) { actAs = h2.id; renderHUD(); } return; }
  const seenMon = m && (canDm() || !S.fog || VIS[m.y * W + m.x] === 1);
  if (targeting) {
    const tg = targeting;
    if (tg.kind === 'potion') { if (h2) request({ k: 'potion', h: h.id, t: h2.id, p: tg.p }); else toast('Click a hero.'); return; }
    if (tg.kind === 'help') { if (h2 && h2 !== h) request({ k: 'help', h: h.id, t: h2.id }); else toast('Click an ally next to you.'); return; }
    if (tg.kind === 'off' || tg.kind === 'feat') { if (!seenMon) { toast('Click a monster.'); return; } request(tg.kind === 'off' ? { k: 'off', h: h.id, t: m.id } : { k: 'feat', h: h.id, f: tg.f, t: m.id }); return; }
    if (tg.kind === 'spell') {
      const a = { k: 'cast', h: h.id, sp: tg.sp, lv: tg.lv };
      if (tg.tgt === 'enemy') { if (!seenMon) { toast('Click a monster.'); return; } a.t = m.id; }
      else if (tg.tgt === 'ally') { if (!h2) { toast('Click a hero.'); return; } a.t = h2.id; }
      else { a.x = t.x; a.y = t.y; }
      request(a); return;
    }
    if (tg.tgt === 'enemy') { if (seenMon) request({ k: 'ability', h: h.id, t: m.id }); else toast('Click a monster.'); return; }
    if (tg.tgt === 'ally') { if (h2) request({ k: 'ability', h: h.id, t: h2.id }); else toast('Click a hero.'); return; }
    if (tg.tgt === 'tile') { request({ k: 'ability', h: h.id, x: t.x, y: t.y }); return; }
  }
  if (seenMon) { request({ k: 'atk', h: h.id, t: m.id }); return; }
  if (h2) { if (canDm() && h2 !== h) { actAs = h2.id; renderHUD(); } return; }
  if (t.x === h.x && t.y === h.y) return;
  request({ k: 'move', h: h.id, x: t.x, y: t.y });
}
addEventListener('keydown', e => {
  if (!S || $('game').hidden) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[k];
  if (k === 'Escape') { targeting = null; selMove = null; encPicking = false; $('spellMenu').hidden = true; $('actMenu').hidden = true; renderActions(); return; }
  const h = actingHero();
  if (dir) {
    e.preventDefault();
    if (!h || activeTool() !== 'play') { cam.x += dir[0] * T * 3; cam.y += dir[1] * T * 3; freeCam = true; return; }
    const x = h.x + dir[0], y = h.y + dir[1], m = monAt(x, y);
    if (m && (canDm() || !S.fog || VIS[m.y * W + m.x] === 1)) request({ k: 'atk', h: h.id, t: m.id });
    else request({ k: 'move', h: h.id, x, y });
    freeCam = false;
    return;
  }
  if (!h) return;
  if (k === ' ') { e.preventDefault(); abilityPressed(); }
  else if (k === 'q') potionPressed();
  else if (k === 'e' && S.mode === 'combat') request({ k: 'end', h: h.id });
  else if (k === 'c' && CLASSES[h.cls].cast) toggleSpellMenu();
  else if (k === 'x') toggleActMenu();
});

/* ================= Effects ================= */
const FX = { ent: {}, floaters: [], parts: [], shots: [], shake: 0, banner: null };
const ent = key => FX.ent[key] || (FX.ent[key] = {});
function burst(x, y, color, n, t0, spread) {
  if (reduceMotion) n = Math.min(n, 4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = 20 + Math.random() * (spread ? 90 : 50);
    FX.parts.push({ x: x * T + 8 + (spread ? (Math.random() - .5) * 40 : 0), y: y * T + 8 + (spread ? (Math.random() - .5) * 40 : 0), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, color, t0, life: 300 + Math.random() * 350 });
  }
}
function playFx(ev, now) {
  const t0 = now + (ev.d || 0);
  switch (ev.k) {
    case 'roll': setTimeout(() => onRollFx(ev), ev.d || 0); break;
    case 'hit':
      FX.floaters.push({ x: ev.x, y: ev.y, text: (ev.crit ? 'CRIT ' : '') + ev.n, color: ev.hero ? '#e0445a' : ev.crit ? '#f2c14e' : '#ffffff', t0 });
      ent(ev.id).ft = t0; burst(ev.x, ev.y, ev.c || '#fff', ev.crit ? 12 : 6, t0);
      if (ev.crit || ev.hero) FX.shake = Math.max(FX.shake, t0 + (ev.crit ? 180 : 110));
      break;
    case 'text': FX.floaters.push({ x: ev.x, y: ev.y, text: ev.t, color: ev.c, t0 }); break;
    case 'heal': FX.floaters.push({ x: ev.x, y: ev.y, text: '+' + ev.n, color: '#6fcf7a', t0 }); burst(ev.x, ev.y, '#6fcf7a', 10, t0); break;
    case 'lunge': { const e = ent(ev.id); e.lx = ev.dx; e.ly = ev.dy; e.lt = t0; if (ev.id[0] === 'h') e.pose = { p: 'atk', t0 }; break; }
    case 'pose': ent(ev.id).pose = { p: ev.p, t0 }; break;
    case 'shot': FX.shots.push({ x0: ev.x0, y0: ev.y0, x1: ev.x1, y1: ev.y1, t0, dur: ev.fat ? 260 : 160, color: ev.c, fat: ev.fat }); break;
    case 'boom': burst(ev.x, ev.y, ev.c, ev.n || 12, t0, !!ev.r); break;
    case 'die': burst(ev.x, ev.y, ev.c, ev.big ? 60 : 18, t0, ev.big); burst(ev.x, ev.y, '#ffffff', 6, t0); break;
    case 'shake': if (!reduceMotion) FX.shake = Math.max(FX.shake, t0 + ev.ms); break;
    case 'banner': FX.banner = { t: ev.t, t0 }; break;
    case 'turn': {
      const h = heroById(ev.id);
      const mine = h && (role === 'player' ? h.owner === NET.me : (role === 'local' || h.owner === 'local'));
      if (mine) { FX.banner = { t: role === 'player' ? 'YOUR TURN' : `${h.name.toUpperCase()}'S TURN`, t0 }; freeCam = false; }
      break;
    }
  }
}
let dieTimer = 0;
function showRoll(n, kind, who) {
  const e = $('die'); clearInterval(dieTimer);
  e.className = 'rolling'; e.title = `${who} rolled ${n}`; e.setAttribute('aria-label', `${who} rolled ${n} on the d20`);
  const end = performance.now() + 280;
  const settle = () => { e.textContent = n; e.className = kind; };
  if (reduceMotion) return settle();
  dieTimer = setInterval(() => { if (performance.now() >= end) { clearInterval(dieTimer); settle(); } else e.textContent = d(20); }, 40);
}

/* ================= Tiles ================= */
const THEMES = [
  { floor: '#3b3a4d', fl2: '#454459', fl3: '#31303f', brick: '#5b5670', mortar: '#2a2738', top: '#1c1a28', cap: '#7a7592' },
  { floor: '#34443c', fl2: '#3d5045', fl3: '#2a3831', brick: '#51665a', mortar: '#22302a', top: '#16201b', cap: '#6f8a78' },
  { floor: '#4a3230', fl2: '#573b37', fl3: '#3c2826', brick: '#744238', mortar: '#30191a', top: '#200f12', cap: '#a05a44' },
  { floor: '#3c5a2e', fl2: '#4a6a36', fl3: '#2e4a24', brick: '#2a4a2a', mortar: '#1a2e1a', top: '#142414', cap: '#4f7a3a' },
  { floor: '#5a5650', fl2: '#68645c', fl3: '#4a4640', brick: '#8a5a3a', mortar: '#3a2a20', top: '#2a221c', cap: '#a8742f' },
];
const hash = (x, y, f) => { let n = (x * 73856093) ^ (y * 19349663) ^ (f * 83492791); n = (n ^ (n >>> 13)) * 1274126177; return (n ^ (n >>> 16)) >>> 0; };
const TILESETS = THEMES.map(th => {
  const mk = fn => { const c = document.createElement('canvas'); c.width = c.height = T; fn(c.getContext('2d')); return c; };
  const floors = [0, 1, 2, 3].map(v => mk(g => {
    g.fillStyle = th.floor; g.fillRect(0, 0, T, T);
    for (let i = 0; i < 9; i++) { const n = hash(i, v, 7); g.fillStyle = n & 1 ? th.fl2 : th.fl3; g.fillRect(n % 15, (n >> 4) % 15, 1 + ((n >> 8) & 1), 1); }
    g.fillStyle = th.fl3; g.fillRect(0, 15, T, 1); g.fillRect(15, 0, 1, T);
    if (v === 3) { g.fillRect(4, 5, 5, 1); g.fillRect(8, 6, 1, 4); g.fillRect(9, 9, 3, 1); }
  }));
  const face = mk(g => {
    g.fillStyle = th.mortar; g.fillRect(0, 0, T, T); g.fillStyle = th.brick;
    for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; for (let x = -8; x < T; x += 8) g.fillRect(x + off + 1, r * 4 + 1, 7, 3); }
    g.fillStyle = th.cap; g.fillRect(0, 0, T, 2); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 14, T, 2);
  });
  const top = mk(g => { g.fillStyle = th.top; g.fillRect(0, 0, T, T); g.fillStyle = th.mortar; g.fillRect(3, 4, 3, 1); g.fillRect(10, 11, 2, 1); });
  const stairs = mk(g => {
    g.fillStyle = th.floor; g.fillRect(0, 0, T, T);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgb(${60 - i * 12},${55 - i * 11},${75 - i * 14})`; g.fillRect(2 + i, 2 + i * 2.4 | 0, 12 - i, 3); }
    g.fillStyle = '#05030a'; g.fillRect(7, 12, 7, 3); g.strokeStyle = th.cap; g.strokeRect(1.5, 1.5, 13, 13);
  });
  const door = mk(g => {
    g.drawImage(floors[0], 0, 0);
    g.fillStyle = '#4a2e18'; g.fillRect(2, 1, 12, 14); g.fillStyle = '#8a5a2b'; g.fillRect(3, 2, 10, 12);
    g.fillStyle = '#6b4220'; for (let x = 5; x < 13; x += 3) g.fillRect(x, 2, 1, 12);
    g.fillStyle = '#2a2738'; g.fillRect(3, 5, 10, 1); g.fillRect(3, 11, 10, 1); g.fillStyle = '#f2c14e'; g.fillRect(11, 8, 1, 1);
  });
  const liquid = (base, light, dark) => [0, 1].map(f => mk(g => {
    g.fillStyle = base; g.fillRect(0, 0, T, T);
    g.fillStyle = dark; g.fillRect(0, 0, T, 1);
    g.fillStyle = light; for (let i = 0; i < 4; i++) { const x = (i * 5 + f * 3) % 14, y = 3 + i * 3; g.fillRect(x, y, 3, 1); g.fillRect(x + 1 + f, y + 1, 2, 1); }
  }));
  return { floors, face, top, stairs, door, water: liquid('#24467a', '#5a8fd0', '#162c50'), lava: liquid('#b8341a', '#ffb347', '#6a1a10') };
});
let torchCache = { map: null, list: [] };
function torches() {
  if (torchCache.map === S.map && torchCache.props === S.props) return torchCache.list;
  const list = [];
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
    if (tile(x, y) === '#' && walk(x, y + 1) && hash(x, y, 3) % 6 === 0) list.push({ x, y: y + 0.6, k: 'torch', tx: x, ty: y });
    if (tile(x, y) === '^') list.push({ x, y, k: 'lava' });
  }
  for (const pr of S.props || []) if (PROPS[pr.k] && PROPS[pr.k].light) list.push({ x: pr.x, y: pr.y, k: 'prop', R: PROPS[pr.k].light });
  torchCache = { map: S.map, props: S.props, list };
  return list;
}

/* ================= Drawing ================= */
let reachCache = null;
function reach(h) {
  if (reachCache && reachCache.id === h.id && reachCache.rev === S.rev) return reachCache.P;
  const P = paths(h.x, h.y, moveBudget(h), 'h');
  reachCache = { id: h.id, rev: S.rev, P };
  return P;
}
function entPos(key, x, y, now) {
  const e = FX.ent[key]; let px = x * T, py = y * T;
  if (e) {
    if (e.path && !reduceMotion) {
      const p = e.path.pts, t = (now - e.path.t0) / 90;
      if (t < 0) { px = p[0][0] * T; py = p[0][1] * T; }
      else if (t < p.length - 1) { const i = Math.floor(t), f = t - i; px = (p[i][0] + (p[i + 1][0] - p[i][0]) * f) * T; py = (p[i][1] + (p[i + 1][1] - p[i][1]) * f) * T - Math.sin(f * Math.PI) * 2; }
      else e.path = null;
    }
    if (e.lt != null) { const t = (now - e.lt) / 170; if (t > 0 && t < 1 && !reduceMotion) { const k = Math.sin(t * Math.PI) * 6; px += e.lx * k; py += e.ly * k; } }
  }
  return { px, py };
}
function drawEnt(spr, key, x, y, face, now, scale, phase, down) {
  const { px, py } = entPos(key, x, y, now);
  const e = FX.ent[key], flashing = e && e.ft != null && now - e.ft > 0 && now - e.ft < 120;
  const frame = reduceMotion || down ? 0 : Math.floor((now + phase * 137) / 380) % 2;
  const img = (flashing ? spr.w : spr.f)[frame];
  const s = scale || 1, w = 16 * s, dx = Math.round(px - (w - 16) / 2), dy = Math.round(py - (w - 16));
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(dx + 3 * s, dy + 14 * s, 10 * s, 2 * s);
  ctx.save();
  if (down) { ctx.globalAlpha = .7; ctx.translate(dx + 8, dy + 12); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, -8, -8); }
  else { ctx.translate(dx + (face < 0 ? w : 0), dy); ctx.scale(face < 0 ? -s : s, s); ctx.drawImage(img, 0, 0); }
  ctx.restore();
  return { dx, dy, w, px, py };
}
function drawHero(h, now) {
  const key = 'h' + h.id, { px, py } = entPos(key, h.x, h.y, now), e = FX.ent[key], D = heroDoll(h);
  let pose = 'idle' + (reduceMotion ? 0 : Math.floor((now + h.seat * 137) / 450) % 2);
  if (e && e.path && !reduceMotion) pose = 'walk' + (Math.floor(now / 110) % 4);
  if (e && e.pose) { const t = now - e.pose.t0; if (t >= 0 && t < 420) pose = e.pose.p === 'cast' ? 'cast' + (Math.floor(t / 140) % 2) : 'atk' + Math.min(2, Math.floor(t / 120)); }
  const flashing = e && e.ft != null && now - e.ft > 0 && now - e.ft < 120;
  const img = flashing ? D[pose].w : D[pose].c;
  const dx = Math.round(px), dy = Math.round(py);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(dx + 3, dy + 14, 10, 2);
  ctx.save();
  if (h.down) { ctx.globalAlpha *= .8; ctx.translate(dx + 8, dy + 11); ctx.rotate(-Math.PI / 2); ctx.drawImage(D.idle0.c, -DOLL_W / 2, -DOLL_H / 2 - 2); }
  else { ctx.translate(dx + 8, dy - 4); ctx.scale(h.face < 0 ? -1 : 1, 1); ctx.drawImage(img, -DOLL_W / 2, 0); }
  ctx.restore();
  return { dx, dy: dy - 2, w: 16, px, py };
}
const BIG_MON = new Set(['ogre', 'troll', 'owlbear', 'minotaur', 'ettin', 'hillgiant', 'brownbear', 'gelcube', 'gargoyle']);
function focusPoint(now) {
  const h = actingHero();
  if (h && h.x >= 0) return entPos('h' + h.id, h.x, h.y, now);
  const m = selMon && monById(selMon);
  if (m) return entPos('m' + m.id, m.x, m.y, now);
  const e = S.mode === 'combat' ? S.order[S.cur] : null;
  const ch = e && e.k === 'h' && heroById(e.id);
  if (ch) return entPos('h' + ch.id, ch.x, ch.y, now);
  if (S.heroes[0] && S.heroes[0].x >= 0) return entPos('h' + S.heroes[0].id, S.heroes[0].x, S.heroes[0].y, now);
  return { px: S.spawn[0] * T, py: S.spawn[1] * T };
}
function render(now) {
  requestAnimationFrame(render);
  drawLobbySprites(now);
  if (!S || $('game').hidden || !S.map) return;
  const z = ZOOMS[zoomIdx], vw = CW / z, vh = CH / z;
  if (!freeCam) { const f = focusPoint(now); cam.x = f.px + 8 - vw / 2; cam.y = f.py + 8 - vh / 2; }
  cam.x = vw >= W * T ? (W * T - vw) / 2 : Math.max(0, Math.min(W * T - vw, cam.x));
  cam.y = vh >= H * T ? (H * T - vh) / 2 : Math.max(0, Math.min(H * T - vh, cam.y));
  let cx = Math.round(cam.x * z) / z, cy = Math.round(cam.y * z) / z;
  if (now < FX.shake) { cx += (rnd(5) - 2) / z * 1.5; cy += (rnd(5) - 2) / z * 1.5; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, CW, CH);
  ctx.setTransform(z, 0, 0, z, -Math.round(cx * z), -Math.round(cy * z));
  const TS = TILESETS[S.theme] || TILESETS[0];
  const dmView = canDm() && seeAll;
  const fogOn = S.fog;
  const seenAt = (x, y) => !fogOn || dmView || S.seen[y * W + x] === '1';
  const visAt = (x, y) => !fogOn || VIS[y * W + x] > 0;
  const x0 = Math.max(0, Math.floor(cx / T) - 1), x1 = Math.min(W - 1, Math.ceil((cx + vw) / T) + 1);
  const y0 = Math.max(0, Math.floor(cy / T) - 1), y1 = Math.min(H - 1, Math.ceil((cy + vh) / T) + 1);
  const fr = reduceMotion ? 0 : Math.floor(now / 420) % 2;
  const lights = torches();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!seenAt(x, y)) continue;
    const t = tile(x, y), px = x * T, py = y * T;
    if (t === '>') ctx.drawImage(TS.stairs, px, py);
    else if (t === '+') ctx.drawImage(TS.door, px, py);
    else if (t === '~') ctx.drawImage(TS.water[(fr + x + y) & 1], px, py);
    else if (t === '^') ctx.drawImage(TS.lava[(fr + x) & 1], px, py);
    else if (t === '.') ctx.drawImage(TS.floors[hash(x, y, 1) % 11 === 0 ? 3 : hash(x, y, 1) % 3], px, py);
    else if (walk(x, y + 1)) {
      ctx.drawImage(TS.face, px, py);
      if (hash(x, y, 3) % 6 === 0) {
        const f = reduceMotion ? 0 : Math.floor(now / 130 + x) % 3;
        ctx.fillStyle = '#6b4a2b'; ctx.fillRect(px + 7, py + 8, 2, 5);
        ctx.fillStyle = '#ff8a3d'; ctx.fillRect(px + 6, py + 4 + (f === 1), 4, 4 - (f === 1));
        ctx.fillStyle = '#f2c14e'; ctx.fillRect(px + 7, py + 5 + (f === 2), 2, 3 - (f === 2));
      }
    } else ctx.drawImage(TS.top, px, py);
  }
  // props
  for (const pr of S.props || []) { if (pr.x < x0 - 1 || pr.x > x1 + 1 || pr.y < y0 - 1 || pr.y > y1 + 1 || !seenAt(pr.x, pr.y)) continue; const sp = SPR['p_' + pr.k]; if (sp) ctx.drawImage(sp.f[0], pr.x * T, pr.y * T); }
  // traps: everyone sees found ones, the DM sees all
  for (const tr of S.traps || []) {
    if (!(tr.found || (canDm() && seeAll))) continue;
    if (!seenAt(tr.x, tr.y)) continue;
    const col = tr.spent ? '#5a5466' : TRAPS[tr.k].col;
    ctx.strokeStyle = col; ctx.lineWidth = 1; if (!tr.found) ctx.setLineDash([2, 2]);
    ctx.strokeRect(tr.x * T + 2.5, tr.y * T + 2.5, T - 5, T - 5); ctx.setLineDash([]);
    if (!tr.spent) { ctx.fillStyle = col; ctx.fillRect(tr.x * T + 5, tr.y * T + 7, 6, 2); ctx.fillRect(tr.x * T + 7, tr.y * T + 5, 2, 6); }
  }
  for (const q of S.quests || []) {
    if (q.st !== 'active' || !(q.vis || canDm())) continue;
    for (const st of q.steps) {
      if (st.done || !st.trig || st.trig.k !== 'area') continue;
      const t = st.trig, pulse = reduceMotion ? 0 : Math.sin(now / 250) * .25;
      ctx.strokeStyle = q.vis ? '#f2c14e' : 'rgba(242,193,78,.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
      ctx.strokeRect((t.x - t.r) * T + .5, (t.y - t.r) * T + .5, (2 * t.r + 1) * T - 1, (2 * t.r + 1) * T - 1); ctx.setLineDash([]);
      const cx = t.x * T + 8, cy = t.y * T + 8;
      ctx.fillStyle = `rgba(242,193,78,${.75 + pulse})`; ctx.beginPath(); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx + 4, cy); ctx.lineTo(cx, cy + 5); ctx.lineTo(cx - 4, cy); ctx.closePath(); ctx.fill();
    }
  }
  if (canDm() && activeTool() !== 'play') { ctx.strokeStyle = '#6fcf7a'; ctx.lineWidth = 1; ctx.strokeRect(S.spawn[0] * T + .5, S.spawn[1] * T + .5, T - 1, T - 1); ctx.fillStyle = 'rgba(111,207,122,.25)'; ctx.fillRect(S.spawn[0] * T, S.spawn[1] * T, T, T); }
  // movement range and targeting overlays
  const me = actingHero();
  if (me && !me.down && me.x >= 0 && S.mode === 'combat' && isTurn(me) && me.t && me.t.mv > 0 && !targeting && activeTool() === 'play') {
    const P = reach(me);
    ctx.fillStyle = 'rgba(90,184,255,.13)';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (P.dist[y * W + x] !== Infinity && !(x === me.x && y === me.y)) ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
  }
  if (me && targeting) {
    ctx.fillStyle = 'rgba(242,193,78,.10)';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (cheb(me, { x, y }) <= targeting.r && walk(x, y)) ctx.fillRect(x * T, y * T, T, T);
    if (hover && targeting.rad && targeting.tgt !== 'aura') { const rr = targeting.rad; ctx.fillStyle = 'rgba(255,138,61,.14)'; ctx.fillRect((hover.x - rr) * T, (hover.y - rr) * T, T * (2 * rr + 1), T * (2 * rr + 1)); ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 1; ctx.strokeRect((hover.x - rr) * T + .5, (hover.y - rr) * T + .5, T * (2 * rr + 1) - 1, T * (2 * rr + 1) - 1); }
    if (targeting.tgt === 'aura') { const rr = targeting.rad; ctx.strokeStyle = '#ff8a3d'; ctx.strokeRect((me.x - rr) * T + .5, (me.y - rr) * T + .5, T * (2 * rr + 1) - 1, T * (2 * rr + 1) - 1); }
    if (hover && targeting.tgt === 'line' && !(hover.x === me.x && hover.y === me.y)) { ctx.fillStyle = 'rgba(191,228,255,.25)'; for (const [lx, ly] of lineCells(me.x, me.y, hover.x, hover.y, targeting.r)) ctx.fillRect(lx * T, ly * T, T, T); }
  }
  // items
  for (const it of S.items) {
    if (!(visAt(it.x, it.y) || dmView)) continue;
    const bob = it.type === 'chest' || reduceMotion ? 0 : Math.round(Math.sin(now / 300 + it.id));
    ctx.globalAlpha = visAt(it.x, it.y) ? 1 : .5;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(it.x * T + 4, it.y * T + 14, 8, 1);
    if ((it.type === 'weapon' && WEAPONS[it.w] && WEAPONS[it.w].magic) || it.type === 'treasure' || it.type === 'wond') { ctx.fillStyle = `rgba(90,215,255,${.15 + .1 * Math.sin(now / 200)})`; ctx.fillRect(it.x * T + 2, it.y * T + 2, 12, 12); }
    ctx.drawImage(SPR[{ wond: 'treasure', pg: 'potion', ps: 'potion', coin: 'gold' }[it.type] || it.type].f[0], it.x * T, it.y * T - 1 + bob);
  }
  ctx.globalAlpha = 1;
  // monsters
  for (const m of S.mons.slice().sort((a, b) => a.y - b.y)) {
    const seen = visAt(m.x, m.y);
    if (!seen && !dmView) continue;
    const M = MON[m.type];
    ctx.globalAlpha = seen ? 1 : .45;
    if (selMon === m.id) ring(m, now, '#e0445a');
    const r = drawEnt(SPR[m.type] || SPR.goblin, 'm' + m.id, m.x, m.y, m.face, now, M.boss ? 2 : BIG_MON.has(MON[m.type].base || m.type) ? 1.5 : 1, m.id);
    if (m.hp < monMax(m)) { ctx.fillStyle = '#120c18'; ctx.fillRect(r.dx + 1, r.dy - 3, r.w - 2, 3); ctx.fillStyle = '#e0445a'; ctx.fillRect(r.dx + 2, r.dy - 2, Math.max(1, Math.round((r.w - 4) * m.hp / monMax(m))), 1); }
    if (m.hex) { ctx.fillStyle = '#b56cff'; ctx.fillRect(r.dx + r.w - 4, r.dy + 1, 2, 2); }
    condPips(m, r, now);
    if (!m.awake && !reduceMotion) { ctx.fillStyle = '#9a8fb0'; const zy = r.dy - 2 - (Math.floor(now / 400) % 3); ctx.fillRect(r.dx + r.w - 5, zy, 3, 1); ctx.fillRect(r.dx + r.w - 4, zy + 1, 1, 1); ctx.fillRect(r.dx + r.w - 5, zy + 2, 3, 1); }
  }
  ctx.globalAlpha = 1;
  // heroes
  const curE = S.mode === 'combat' ? S.order[S.cur] : null;
  for (const h of S.heroes.slice().sort((a, b) => a.y - b.y)) {
    if (h.x < 0) continue;
    ring(h, now, SEAT_COL[h.seat], me && me.id === h.id);
    if (h.dead) ctx.globalAlpha = .45;
    const r = h.wild ? drawEnt(SPR.brownbear, 'h' + h.id, h.x, h.y, h.face, now, 1, h.seat, h.down) : drawHero(h, now);
    ctx.globalAlpha = 1;
    condPips(h, r, now);
    if (h.wild) { ctx.fillStyle = `rgba(125,211,106,${.2 + .1 * Math.sin(now / 150)})`; ctx.fillRect(r.dx + 2, r.dy + 2, 12, 13); }
    if (h.down && !h.dead && !h.stable) { for (let i = 0; i < 3; i++) { ctx.fillStyle = i < h.ds.s ? '#6fcf7a' : '#3a2d55'; ctx.fillRect(r.dx + 2 + i * 3, r.dy - 4, 2, 2); ctx.fillStyle = i < h.ds.f ? '#e0445a' : '#3a2d55'; ctx.fillRect(r.dx + 2 + i * 3, r.dy - 1, 2, 2); } }
    if (h.rage) { ctx.fillStyle = `rgba(224,68,90,${.25 + .15 * Math.sin(now / 90)})`; ctx.fillRect(r.dx + 2, r.dy + 2, 12, 13); }
    if (curE && curE.k === 'h' && curE.id === h.id) {
      const b = reduceMotion ? 0 : Math.round(Math.sin(now / 160) * 1.5);
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(r.dx + 6, r.dy - 6 + b, 5, 1); ctx.fillRect(r.dx + 7, r.dy - 5 + b, 3, 1); ctx.fillRect(r.dx + 8, r.dy - 4 + b, 1, 1);
    }
  }
  // light: darkness grows with distance from the nearest hero; torches and lava warm it
  const flick = reduceMotion ? 1 : .85 + .15 * Math.sin(now / 90) * Math.sin(now / 53);
  const hpos = S.heroes.filter(h => h.x >= 0).map(h => { const p = entPos('h' + h.id, h.x, h.y, now); return [p.px / T, p.py / T]; });
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!seenAt(x, y)) continue;
    let a, warm = 0;
    const visible = visAt(x, y);
    if (!visible) a = dmView && S.seen[y * W + x] !== '1' && fogOn ? .55 : .72;
    else {
      let dmin = 99; for (const [hx, hy] of hpos) dmin = Math.min(dmin, Math.hypot(x - hx, y - hy));
      a = fogOn ? Math.min(.7, Math.max(0, (dmin - 2.5) / 7)) : Math.min(.35, Math.max(0, (dmin - 4) / 12));
      a *= [1, .55, .12][S.amb || 0];
      for (const L of lights) { const dd = Math.hypot(x - L.x, y - L.y), R = L.R || (L.k === 'lava' ? 2.2 : 3.2); if (dd < R) warm = Math.max(warm, (1 - dd / R) * flick); }
      a = Math.max(0, a - warm * .45);
    }
    if (a > .02) { ctx.fillStyle = `rgba(8,4,16,${a})`; ctx.fillRect(x * T, y * T, T, T); }
    if (warm > .05 && visible) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,30,${warm * .13})`; ctx.fillRect(x * T, y * T, T, T); ctx.globalCompositeOperation = 'source-over'; }
  }
  // hover
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < W && hover.y < H) {
    const tl = activeTool();
    ctx.strokeStyle = tl !== 'play' ? '#5ab8ff' : targeting ? '#ff8a3d' : 'rgba(239,230,210,.6)'; ctx.lineWidth = 1;
    ctx.strokeRect(hover.x * T + .5, hover.y * T + .5, T - 1, T - 1);
  }
  // shots and particles
  FX.shots = FX.shots.filter(s => now < s.t0 + s.dur);
  for (const s of FX.shots) {
    const t = (now - s.t0) / s.dur; if (t < 0) continue;
    for (let i = 0; i < (s.fat ? 6 : 3); i++) {
      const tt = Math.max(0, t - i * .06), x = (s.x0 + (s.x1 - s.x0) * tt) * T + 8, y = (s.y0 + (s.y1 - s.y0) * tt) * T + 8, r = (s.fat ? 4 : 2) - i * .5;
      ctx.fillStyle = i === 0 ? '#fff1b0' : s.color; ctx.fillRect(Math.round(x - r), Math.round(y - r), Math.ceil(r * 2), Math.ceil(r * 2));
    }
  }
  FX.parts = FX.parts.filter(q => now < q.t0 + q.life);
  for (const q of FX.parts) {
    const t = (now - q.t0) / 1000; if (t < 0) continue;
    ctx.fillStyle = q.color; ctx.globalAlpha = 1 - (now - q.t0) / q.life;
    ctx.fillRect(Math.round(q.x + q.vx * t), Math.round(q.y + q.vy * t + 90 * t * t), 1, 1);
  }
  ctx.globalAlpha = 1;
  // screen-space text
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const sx = wx => (wx - cx) * z, sy = wy => (wy - cy) * z;
  ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#120c18';
  if (hover && activeTool() === 'play') {
    const m = monAt(hover.x, hover.y), h = heroAt(hover.x, hover.y);
    let label = null;
    const cn = e2 => (e2.cond || []).length ? ` · ${condNames(e2)}` : '';
    if (m && (visAt(m.x, m.y) || dmView)) label = `${monName(m)}${canDm() ? ` ${m.hp}/${monMax(m)}` : m.hp < monMax(m) / 2 ? ' (bloodied)' : ''}${cn(m)}`;
    else if (h) label = `${h.name} ${h.hp}/${h.hpMax}${h.dead ? ' (dead)' : h.down ? ' (dying)' : ''}${cn(h)}`;
    if (label) { ctx.font = '20px "VT323", monospace'; const lx = sx(hover.x * T + 8), ly = sy(hover.y * T) - 14; ctx.strokeText(label, lx, ly); ctx.fillStyle = '#efe6d2'; ctx.fillText(label, lx, ly); }
  }
  ctx.font = '12px "Press Start 2P", monospace';
  FX.floaters = FX.floaters.filter(f => now < f.t0 + 1000);
  for (const f of FX.floaters) {
    const t = (now - f.t0) / 1000; if (t < 0) continue;
    const x = sx(f.x * T + 8), y = sy(f.y * T - 2) - (reduceMotion ? 12 : t * 40);
    ctx.globalAlpha = t > .7 ? (1 - t) / .3 : 1;
    ctx.strokeText(f.text, x, y); ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
  if (FX.banner) {
    const t = (now - FX.banner.t0) / (FX.banner.big ? 2400 : 1600);
    if (t > 1) FX.banner = null;
    else if (t >= 0) {
      ctx.globalAlpha = t < .1 ? t / .1 : t > .8 ? (1 - t) / .2 : 1;
      const big = FX.banner.big, sc = big && !reduceMotion ? 1 + .25 * Math.max(0, 1 - t * 6) : 1;
      ctx.fillStyle = 'rgba(10,6,16,.75)'; ctx.fillRect(0, CH / 2 - (big ? 50 : 34), CW, big ? 92 : 60);
      ctx.font = `${Math.round((big ? 34 : 18) * sc)}px "Press Start 2P", monospace`; ctx.fillStyle = FX.banner.c || '#f2c14e'; ctx.strokeText(FX.banner.t, CW / 2, CH / 2 + (big ? 14 : 4)); ctx.fillText(FX.banner.t, CW / 2, CH / 2 + (big ? 14 : 4));
      ctx.globalAlpha = 1;
    }
  }
}
function condPips(e, r, now) {
  const list = (e.cond || []).filter(c => COND[c.k]);
  list.slice(0, 5).forEach((c, i) => { ctx.fillStyle = COND[c.k].col; ctx.fillRect(r.dx + 1 + i * 3, r.dy + r.w - 2, 2, 2); });
  if (e.conc) { ctx.fillStyle = '#5ab8ff'; ctx.fillRect(r.dx + r.w - 3, r.dy + r.w - 6, 2, 2); }
  if (hasCond(e, 'asleep') && !reduceMotion) { ctx.fillStyle = '#efe6d2'; const zy = r.dy - 2 - (Math.floor(now / 400) % 3); ctx.fillRect(r.dx + 2, zy, 3, 1); ctx.fillRect(r.dx + 3, zy + 1, 1, 1); ctx.fillRect(r.dx + 2, zy + 2, 3, 1); }
}
function ring(e, now, col, strong) {
  const p = entPos((e.seat != null ? 'h' : 'm') + e.id, e.x, e.y, now);
  ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.globalAlpha = strong ? 1 : .6;
  ctx.beginPath(); ctx.ellipse(p.px + 8, p.py + 14.5, 6.5, 2.5, 0, 0, 6.283); ctx.stroke();
  ctx.globalAlpha = 1;
}
const lobbyCanvases = [...document.querySelectorAll('canvas[data-sprite]')];
function drawLobbySprites(now) {
  if ($('lobby').hidden) return;
  lobbyCanvases.forEach((c, i) => {
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 32, 32);
    const frame = reduceMotion ? 0 : Math.floor((now + i * 190) / 380) % 2;
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(6, 28, 20, 3);
    g.drawImage(SPR[c.dataset.sprite].f[frame], 0, 0, 16, 16, 0, 0, 32, 32);
  });
}

/* ================= Networking ================= */
async function initNet() {
  const cl = window.claude;
  if (!cl || typeof cl.use !== 'function') { NET.ready = true; renderLobby(); return; }
  const [db, room, user] = await Promise.all([cl.use('db').catch(() => null), cl.use('room').catch(() => null), cl.use('user').catch(() => null)]);
  NET.db = db; NET.room = room; NET.user = user;
  if (user) { NET.canEdit = await user.canEdit(); const id = await user.id(); if (id) NET.me = id; }
  NET.ready = true;
  if (room) {
    room.onPeers(ch => {
      const mine = ch.peers.find(p => p.sameTab);
      if (mine) { NET.peer = mine.peer; if (!NET.me) NET.me = 'peer:' + mine.peer; }
      const others = ch.peers.filter(p => !p.sameTab);
      const wasOnline = NET.dmOnline;
      NET.dmOnline = others.some(p => p.presence && p.presence.role === 'dm');
      NET.players = others.filter(p => p.presence && p.presence.role === 'player').length;
      if (role === 'none') renderLobby();
      else { renderNetLine(); if (role === 'player') renderActions(); }
      if (!wasOnline && NET.dmOnline && pendingJoin) sendJoin();
    });
    room.on('act', msg => {
      if (role !== 'host' || !msg || !msg.data) return;
      const by = msg.by || ('peer:' + msg.peer);
      if (hostAct(msg.data, by)) commit();
    });
  }
  if (db) {
    let timer = setTimeout(() => { if (!NET.remoteKnown) { NET.remoteKnown = true; renderLobby(); } }, 10000);
    db.doc('campaign/main').onSnapshot(snap => {
      clearTimeout(timer);
      if (snap.metadata && snap.metadata.fromCache && !snap.exists) return;
      onRemote(snap.exists ? copy(snap.data()) : null);
    }, () => { clearTimeout(timer); NET.remoteKnown = true; renderLobby(); });
  }
  renderLobby();
  tryRestore();
}
function tryRestore() {
  if (!restore || role !== 'none') return;
  const r = restore;
  if (r.role === 'host' && NET.canEdit && NET.remoteKnown && NET.remote && r.hostId === NET.remote.hostId) {
    restore = null; becomeHost(true);
  } else if (r.role === 'player' && NET.remoteKnown && NET.remote && NET.me) {
    restore = null; becomePlayer();
  } else if (NET.remoteKnown) restore = null;
}

