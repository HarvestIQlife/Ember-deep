"use strict";
/* =====================================================================
   Table features: sound, dice tray, spells, chat and whispers, journal,
   and the DM's encounter, quest, campaign and condition tools.
   Loaded after app.js; it boots the page at the bottom.
   ===================================================================== */

/* ================= Sound ================= */
let soundOn = true;
try { soundOn = localStorage.getItem('emberdeep_sound') !== 'off'; } catch (e) { /* storage blocked */ }
let actx = null;
function audio(force) {
  if (!soundOn && !force) return null;
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
function tone(freq, t0, dur, type, vol, slideTo, force) {
  const a = audio(force); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, a.currentTime + t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + t0 + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.12, a.currentTime + t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
const SFX = {
  dice() { for (let i = 0; i < 4; i++) tone(500 + Math.random() * 900, i * 0.045, 0.04, 'square', 0.035); },
  nat20() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.35, 'triangle', 0.13)); tone(1568, 0.5, 0.6, 'sine', 0.08); },
  nat1() { [392, 370, 349].forEach((f, i) => tone(f, i * 0.28, 0.26, 'sawtooth', 0.06)); tone(330, 0.84, 0.7, 'sawtooth', 0.06, 260); },
  turn() { tone(659, 0, 0.12, 'triangle', 0.08); tone(880, 0.1, 0.18, 'triangle', 0.08); },
};
function renderSoundBtn() { const b = $('btnSound'); b.textContent = soundOn ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', soundOn); }
$('btnSound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('emberdeep_sound', soundOn ? 'on' : 'off'); } catch (e) { /* ignore */ } renderSoundBtn(); if (soundOn) SFX.turn(); });
renderSoundBtn();

/* ================= Dice tray ================= */
const trayLog = [];
const RES_TXT = { crit: 'CRITICAL', fumble: 'NATURAL 1', hit: 'HIT', miss: 'MISS', pass: 'SUCCESS', fail: 'FAILURE', heal: 'HEAL', secret: 'SECRET' };
function onRollFx(ev) {
  const kind = { pass: 'hit', fail: 'miss', heal: 'check', secret: 'check' }[ev.res] || ev.res || 'check';
  if (ev.res !== 'secret') showRoll(ev.n, kind, ev.who);
  trayLog.unshift(ev); if (trayLog.length > 6) trayLog.length = 6;
  renderTray();
  const d20 = ev.dice && ev.dice.length && ev.res !== 'heal' && ev.res !== 'secret';
  if (ev.hero && d20 && ev.n === 20) {
    FX.banner = { t: 'NAT 20!', t0: performance.now(), c: '#f2c14e', big: 1 };
    const now = performance.now();
    for (const c of ['#f2c14e', '#ff8a3d', '#6fcf7a', '#5ab8ff', '#b57bff', '#ffffff']) burst(ev.x, ev.y, c, 12, now, true);
    if (!reduceMotion) FX.shake = Math.max(FX.shake, now + 220);
    SFX.nat20();
  } else if (ev.hero && d20 && ev.n === 1) {
    FX.banner = { t: 'NAT 1', t0: performance.now(), c: '#e0445a' };
    SFX.nat1();
  } else if (ev.hero) SFX.dice();
}
function rollCard(ev, big) {
  const card = el('div', { class: 'rollcard ' + (ev.res || '') + (big ? ' big' : '') });
  card.append(el('div', { class: 'rc-head' }, el('strong', { text: ev.who }), el('span', { class: 'muted', text: ev.lbl || '' })));
  if (ev.res === 'secret') { card.append(el('p', { class: 'small muted', text: 'The DM is keeping this roll secret.' })); return card; }
  const line = el('div', { class: 'rc-line' });
  if (ev.dice && ev.dice.length) {
    const kept = ev.dice.length > 1 ? ev.dice.indexOf(ev.n) : 0;
    ev.dice.forEach((n, i) => line.append(el('span', { class: 'chipdie' + (i === kept ? '' : ' dropped') + (n === 20 && ev.res !== 'heal' ? ' twenty' : '') + (n === 1 && ev.res !== 'heal' ? ' one' : ''), text: String(n), title: i === kept ? 'kept' : 'dropped' })));
    if (ev.mode) line.append(el('span', { class: 'small muted', text: ev.mode === 'adv' ? 'advantage' : 'disadvantage' }));
  }
  for (const [k, v] of ev.mods || []) if (v) line.append(el('span', { class: 'mod', text: `${v < 0 ? '−' : '+'} ${k} ${Math.abs(v)}` }));
  line.append(el('span', { class: 'eqs', text: `= ${ev.tot}` }));
  if (ev.vs) line.append(el('span', { class: 'muted', text: `vs ${ev.vs}` }));
  card.append(line);
  card.append(el('div', { class: 'rc-res', text: RES_TXT[ev.res] || '' }));
  return card;
}
function renderTray() {
  const T2 = $('tray'); T2.textContent = '';
  if (!trayLog.length) { T2.append(el('p', { class: 'muted small', text: 'Rolls show here: every die, every modifier, the target and the result.' })); return; }
  T2.append(rollCard(trayLog[0], true));
  const hist = el('ol', { class: 'rc-hist' });
  for (const ev of trayLog.slice(1, 5)) hist.append(el('li', { class: ev.res || '', text: ev.res === 'secret' ? `${ev.who}: ${ev.lbl}` : `${ev.who}: ${ev.lbl} · ${ev.dice && ev.dice.length ? `d20 ${ev.dice.length > 1 ? `[${ev.dice.join(', ')}] → ` : ''}${ev.n}` : ev.n}${(ev.mods || []).filter(m => m[1]).map(m => ` ${m[1] < 0 ? '−' : '+'} ${Math.abs(m[1])}`).join('')} = ${ev.tot}${ev.vs ? ` vs ${ev.vs}` : ''} · ${RES_TXT[ev.res] || ''}` }));
  T2.append(hist);
}

/* ================= Spell menu ================= */
function toggleSpellMenu(force) {
  const M = $('spellMenu');
  const h = actingHero();
  if (!h || !CLASSES[h.cls].cast) { M.hidden = true; return; }
  if (targeting && targeting.kind === 'spell') { targeting = null; renderActions(); }
  M.hidden = force === undefined ? !M.hidden : !force;
  if (!M.hidden) { $('actMenu').hidden = true; renderSpellMenu(); }
  renderActions();
}
function renderSpellMenu() {
  const M = $('spellMenu'), h = actingHero();
  if (M.hidden || !h) return;
  M.textContent = '';
  const C = CLASSES[h.cls];
  M.append(el('div', { class: 'sm-head' }, el('strong', { text: `${h.name}'s spells` }), el('span', { class: 'muted small', text: `Save DC ${spellDC(h)} · spell attack ${sign(spellAtk(h))}${h.conc ? ` · concentrating on ${SPELLS[h.conc.sp].nm}` : ''}` }),
    el('button', { class: 'btn tiny', type: 'button', text: 'Close', onclick: () => toggleSpellMenu(false) })));
  const cant = h.inv.filter(k => WEAPONS[k].spell);
  if (cant.length) M.append(el('p', { class: 'small', text: `Cantrips (no slot, equip and click a monster): ${cant.map(k => `${WEAPONS[k].name} ${dmgText(h, WEAPONS[k])} ${WEAPONS[k].dt}${k === h.eq ? ' (equipped)' : ''}`).join(' · ')}` }));
  const list = spellsFor(h);
  if (!list.length) { M.append(el('p', { class: 'muted small', text: C.cast === 'half' ? 'Half casters get spell slots at level 2.' : 'No spells yet.' })); return; }
  for (const k of list) {
    const sp = SPELLS[k], lvls = castLevels(h, k);
    const why = !lvls.length ? `No slots for ${sp.nm}. Rest to recover them.` : (S.mode === 'combat' && h.t && ((sp.cast === 'b' || h.quick) ? h.t.bonus : h.t.act)) ? ((sp.cast === 'b' || h.quick) ? 'Bonus action used.' : 'Action used.') : !isTurn(h) ? 'Wait for your turn.' : '';
    const row = el('div', { class: 'sm-row' + (why ? ' off' : '') },
      el('div', {}, el('b', { text: sp.nm }), el('span', { class: 'muted small', text: ` ${ord(sp.lv)} · ${sp.sch} · ${sp.cast === 'b' ? 'bonus action' : 'action'}${sp.conc ? ' · concentration' : ''}${sp.r ? ` · ${sp.r * 5} ft` : ' · self'}` }), el('p', { class: 'small', text: sp.desc })));
    const bs = el('div', { class: 'sm-cast' });
    if (lvls.length) for (const lv of lvls) bs.append(el('button', { class: 'btn small' + (lv === sp.lv ? ' primary' : ''), type: 'button', text: `Cast ${ord(lv)}`, title: `${slotsLeft(h, lv)} ${ord(lv)}-level slot${slotsLeft(h, lv) === 1 ? '' : 's'} left`, disabled: !!why, onclick: () => pickSpell(k, lv) }));
    else bs.append(el('span', { class: 'muted small', text: 'no slots' }));
    row.append(bs);
    M.append(row);
  }
}
function pickSpell(k, lv) {
  const h = actingHero(); if (!h) return;
  const sp = SPELLS[k];
  if (sp.tgt === 'party' || sp.tgt === 'aura' || sp.tgt === 'self') { request({ k: 'cast', h: h.id, sp: k, lv }); return; }
  targeting = { kind: 'spell', sp: k, lv, tgt: sp.tgt, r: sp.r, rad: sp.rad };
  $('spellMenu').hidden = true;
  renderActions();
}

/* ================= Actions menu ================= */
const BASIC = [
  ['dash', 'Dash', 'Double your movement this turn.', 1],
  ['disengage', 'Disengage', 'Your movement doesn\'t provoke opportunity attacks this turn.', 1],
  ['dodge', 'Dodge', 'Until your next turn, attacks against you have disadvantage and you have advantage on DEX saves.', 0],
  ['help', 'Help', 'Give an ally next to you advantage on their next attack.', 0],
  ['hide', 'Hide', 'Stealth check against the watching monsters\' passive Perception. Hidden: your next attack has advantage.', 1],
  ['search', 'Search', 'Perception check to find hidden traps within 20 ft.', 0],
  ['disarm', 'Disarm trap', 'Sleight of Hand check against a found trap next to you. Fail by 5 or more and it goes off.', 0],
];
function toggleActMenu(force) {
  const M = $('actMenu'), h = actingHero();
  if (!h) { M.hidden = true; return; }
  if (targeting && ['help', 'off', 'feat'].includes(targeting.kind)) { targeting = null; }
  M.hidden = force === undefined ? !M.hidden : !force;
  if (!M.hidden) { $('spellMenu').hidden = true; renderActMenu(); }
  renderActions();
}
function renderActMenu() {
  const M = $('actMenu'), h = actingHero();
  if (M.hidden || !h) return;
  M.textContent = '';
  const w = heroWeapon(h), n = attacksPer(h, w);
  M.append(el('div', { class: 'sm-head' }, el('strong', { text: `${h.name}'s actions` }), el('span', { class: 'muted small', text: `Attack: ${n} attack${n > 1 ? 's' : ''} with ${w.name}${wProps(w) ? ` (${wProps(w)})` : ''}. Click a monster to attack.` }),
    el('button', { class: 'btn tiny', type: 'button', text: 'Close', onclick: () => toggleActMenu(false) })));
  const rogueBonus = h.cls === 'rogue' && h.lvl >= 2;
  const add = (nm, desc, buttons) => { const r = el('div', { class: 'sm-row' }, el('div', {}, el('b', { text: nm }), el('p', { class: 'small', text: desc }))); const bs = el('div', { class: 'sm-cast' }); for (const b of buttons) bs.append(b); r.append(bs); M.append(r); };
  const btn = (label, a, target) => { const why = whyNot(h, { ...a, h: h.id, t: a.t || (target === 'ally' ? (S.heroes.find(o => o !== h && !o.down && !o.dead && cheb(o, h) <= 1) || {}).id : target === 'enemy' ? (S.mons.find(m => cheb(m, h) <= (a.r || 1)) || {}).id : undefined) }); return el('button', { class: 'btn small', type: 'button', text: label, title: why || '', disabled: !!why && !(target && /Choose|Click/.test(why)), onclick: () => {
    if (target === 'ally') { targeting = { kind: 'help', tgt: 'ally', r: 1 }; $('actMenu').hidden = true; renderActions(); return; }
    if (target === 'enemy') { targeting = { kind: a.k === 'off' ? 'off' : 'feat', f: a.f, tgt: 'enemy', r: a.r || 1 }; $('actMenu').hidden = true; renderActions(); return; }
    request({ ...a, h: h.id });
  } }); };
  for (const [k, nm, desc, cunning] of BASIC) {
    const bs = [btn('Action', { k }, k === 'help' ? 'ally' : null)];
    if (cunning && rogueBonus) bs.push(btn('Bonus', { k, b: 1 }));
    add(nm, desc + (cunning && rogueBonus ? ' Cunning Action lets you do it as a bonus action.' : ''), bs);
  }
  const off = offhandWeapon(h);
  if (off) add('Off-hand attack', `Bonus action after you take the Attack action: hit with your ${off.name} (no ability bonus to damage).`, [btn('Bonus', { k: 'off' }, 'enemy')]);
  for (const F of CLASSES[h.cls].feats || []) {
    if (h.lvl < F.lvl) continue;
    add(F.nm, F.desc + (F.rest ? (h.used[F.k] ? ' Used: back after a rest.' : '') : ''), [btn(F.bonus ? 'Bonus' : F.free ? 'Use' : 'Action', { k: 'feat', f: F.k, r: F.r }, F.tgt === 'enemy' ? 'enemy' : null)]);
  }
}
$('btnActs').addEventListener('click', () => toggleActMenu());

/* ================= Chat and whispers ================= */
// Party chat lives in the shared table (S.chat). A whisper to the DM goes in the player's own
// database document (whisper/<their id>), which only the DM can read. DM replies travel live.
const WHIS = { mine: [], inbox: {}, replies: [], seen: 0 };
function whisperDocOk() { return NET.db && NET.me && !String(NET.me).startsWith('peer:'); }
async function sendWhisper(t) {
  const h = actingHero();
  const msg = { t, at: Date.now() };
  WHIS.mine.push(msg); if (WHIS.mine.length > 30) WHIS.mine.splice(0, WHIS.mine.length - 30);
  renderChat();
  if (whisperDocOk()) {
    try { await NET.db.doc('whisper/' + NET.me).set({ from: NET.me, name: h ? h.name : 'A player', msgs: WHIS.mine.slice(-30) }); return; }
    catch (e) { /* fall back to the live channel */ }
  }
  if (NET.room) NET.room.emit('act', { k: 'whisper', name: h ? h.name : 'A player', t }).catch(() => toast('The whisper could not be sent.'));
}
function addInbox(from, name, msgs) {
  const cur = WHIS.inbox[from] || { name, msgs: [] };
  cur.name = name || cur.name;
  const have = new Set(cur.msgs.map(m => m.at + '|' + m.t));
  for (const m of msgs) if (m && typeof m.t === 'string' && !have.has(m.at + '|' + m.t)) cur.msgs.push({ t: clean(m.t, 200), at: +m.at || Date.now() });
  cur.msgs.sort((a, b) => a.at - b.at); if (cur.msgs.length > 40) cur.msgs.splice(0, cur.msgs.length - 40);
  WHIS.inbox[from] = cur;
  renderChat();
  const tab = $('tabChat'); if (tab && !tab.classList.contains('on') && canDm()) tab.classList.add('ping');
}
function renderChat() {
  if (!S || $('game').hidden) return;
  const L = $('chatList'); L.textContent = '';
  const items = [];
  for (const c of S.chat || []) items.push({ at: c.at || 0, w: c.w, t: c.t, cls: c.c === 'dm' ? 'dm' : '', s: c.s });
  if (role === 'player') {
    for (const m of WHIS.mine) items.push({ at: m.at, w: 'You → DM', t: m.t, cls: 'whisper' });
    for (const m of WHIS.replies) items.push({ at: m.at, w: 'DM → you', t: m.t, cls: 'whisper dm' });
  }
  if (role === 'host') {
    for (const id in WHIS.inbox) for (const m of WHIS.inbox[id].msgs) items.push({ at: m.at, w: `${WHIS.inbox[id].name} → you`, t: m.t, cls: 'whisper' });
    for (const m of WHIS.replies) items.push({ at: m.at, w: `You → ${m.toName}`, t: m.t, cls: 'whisper dm' });
  }
  items.sort((a, b) => a.at - b.at);
  if (!items.length) L.append(el('li', { class: 'muted', text: 'No messages yet.' }));
  for (const it of items.slice(-80)) {
    const who = el('b', { text: it.w + ': ' }); if (it.s >= 0 && SEAT_COL[it.s]) who.style.color = SEAT_COL[it.s];
    L.append(el('li', { class: it.cls }, who, document.createTextNode(it.t)));
  }
  L.scrollTop = L.scrollHeight;
  const P = $('tab-chat'); if (!P.hidden) P.scrollTop = P.scrollHeight;
  // channel list
  const sel = $('chatTo'), keep = sel.value;
  const want = [['party', 'Everyone']];
  if (role === 'player') want.push(['dm', 'Whisper to the DM']);
  if (role === 'host') { for (const h of S.heroes) if (h.owner !== 'local') want.push(['w:' + h.owner, `Whisper to ${h.name}`]); }
  if (sel.options.length !== want.length || want.some((w, i) => sel.options[i].value !== w[0] || sel.options[i].text !== w[1])) {
    sel.textContent = ''; for (const [v, t] of want) sel.append(el('option', { value: v, text: t }));
    if (want.some(w => w[0] === keep)) sel.value = keep;
  }
  $('chatNote').textContent = role === 'player' ? 'Whispers to the DM are private. Discord is still the place to talk.' : role === 'host' ? 'Players\' whispers show here in purple. Your replies reach only that player\'s screen.' : '';
}
function sendChat() {
  const inp = $('chatText'), t = clean(inp.value, 200);
  if (!t || !S) return;
  const to = $('chatTo').value;
  if (role === 'player') {
    if (to === 'dm') { sendWhisper(t); inp.value = ''; return; }
    const h = actingHero(); if (!h) { toast('Your hero needs a seat at the table before you can chat.'); return; }
    if (!NET.dmOnline) { toast('The DM isn\'t connected, so chat is paused.'); return; }
    NET.room.emit('act', { k: 'chat', h: h.id, t }).catch(() => toast('Could not reach the table.'));
  } else if (canDm()) {
    if (to.startsWith('w:')) {
      const owner = to.slice(2), h = S.heroes.find(x => x.owner === owner);
      WHIS.replies.push({ t, at: Date.now(), to: owner, toName: h ? h.name : 'player' });
      if (NET.room) NET.room.emit('dm', { to: owner, t, at: Date.now() }).catch(() => toast('Could not reach that player.'));
      renderChat();
    } else dmDo(() => DM.say(t));
  }
  inp.value = '';
}
$('btnChat').addEventListener('click', sendChat);
$('chatText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
document.querySelector('.tab[data-tab=chat]').addEventListener('click', () => { $('tabChat').classList.remove('ping'); renderChat(); });

/* ================= Journal ================= */
function renderJournal() {
  const P = $('tab-journal'); if (!P || !S) return;
  P.textContent = '';
  const qs = (S.quests || []).filter(q => q.vis || canDm());
  P.append(el('h3', { text: 'Quests' }));
  if (!qs.length) P.append(el('p', { class: 'muted small', text: 'No quests yet.' }));
  for (const q of qs) {
    const box = el('div', { class: 'quest ' + q.st });
    box.append(el('div', { class: 'q-head' }, el('strong', { text: q.name }), el('span', { class: 'small ' + (q.st === 'done' ? 'good' : q.st === 'failed' ? 'bad' : 'muted'), text: q.st === 'done' ? 'Complete' : q.st === 'failed' ? 'Failed' : q.vis ? 'Active' : 'Hidden from players' })));
    if (q.sum) box.append(el('p', { class: 'small', text: q.sum }));
    const ul = el('ul', { class: 'steps' });
    for (const st of q.steps) ul.append(el('li', { class: st.done ? 'done' : '', text: st.t + (st.trig && st.trig.k !== 'dm' && !st.done ? ` — ${trigText(st.trig)}` : '') }));
    box.append(ul);
    if (q.xp || q.gold) box.append(el('p', { class: 'small muted', text: `Reward: ${[q.xp ? `${q.xp} XP` : '', q.gold ? `${q.gold} gold` : ''].filter(Boolean).join(' and ')} each.` }));
    P.append(box);
  }
  P.append(el('h3', { text: 'Session recaps' }));
  if (!(S.recaps || []).length) P.append(el('p', { class: 'muted small', text: 'The DM hasn\'t written a recap yet.' }));
  for (const r of (S.recaps || []).slice(0, 6)) P.append(el('div', { class: 'recap' }, el('span', { class: 'small muted', text: new Date(r.at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) }), el('p', { class: 'small', text: r.t })));
}

/* ================= DM: extra panes ================= */
let encList = [], encSpot = null, encPicking = false, encT0 = 0, secretRolls = [];
(function buildDmExtra() {
  const em = $('encMon'), dc = $('dmCond');
  for (const k in MON) em.append(el('option', { value: k, text: `${MON[k].name} · CR ${MON[k].cr} · ${MON[k].xp} XP` }));
  em.value = 'goblin';
  for (const k in COND) dc.append(el('option', { value: k, text: COND[k].nm }));
})();
document.querySelector('.sub[data-sub=enc]').addEventListener('click', () => { if (!encT0) encT0 = performance.now(); });
function whoSel() { const v = $('dmWho').value || ''; const [k, id] = v.split(':'); return { k, id: +id }; }
function renderDmExtra() {
  if (!canDm() || !S) return;
  // creatures
  const ws = $('dmWho'), keep = selMon && monById(selMon) && dmSub === 'fight' ? 'm:' + selMon : ws.value;
  const want = [...S.heroes.map(h => ['h:' + h.id, `${h.name} (${h.hp}/${h.hpMax})`]), ...S.mons.map(m => ['m:' + m.id, `${monName(m)} (${m.hp}/${monMax(m)})${m.awake ? '' : ', unaware'}`])];
  if (ws.options.length !== want.length || want.some((w, i) => ws.options[i].value !== w[0] || ws.options[i].text !== w[1])) {
    ws.textContent = ''; for (const [v, t] of want) ws.append(el('option', { value: v, text: t }));
  }
  if (want.some(w => w[0] === keep)) ws.value = keep;
  const w = whoSel(), e = w.k === 'h' ? heroById(w.id) : monById(w.id);
  $('dmWhoInfo').textContent = e ? `${entName(e)}: ${e.hp}/${isHero(e) ? e.hpMax : monMax(e)} HP, AC ${isHero(e) ? heroAC(e) : monAC(e)}. ${e.cond && e.cond.length ? 'Conditions: ' + e.cond.map(c => `${COND[c.k] ? COND[c.k].nm : c.k} (${c.r} rd)`).join(', ') + '.' : 'No conditions.'}` : 'Pick a hero or monster.';
  // secret results
  while (DM_PRIVATE.length) secretRolls.unshift(DM_PRIVATE.shift());
  secretRolls = secretRolls.slice(0, 8);
  const sl = $('secretList'); sl.textContent = '';
  for (const t of secretRolls) sl.append(el('li', { text: t }));
  // encounter
  const L = $('encList'); L.textContent = '';
  for (const [t, n] of encList) L.append(el('li', {}, el('span', { text: `${n} × ${MON[t].name} (${MON[t].xp * n} XP)` }), el('button', { class: 'btn small', type: 'button', text: 'Remove', onclick: () => { encList = encList.filter(p => p[0] !== t); renderDmExtra(); } })));
  const R = encRate(encList);
  $('encMeter').firstChild.style.width = (R.frac * 100) + '%';
  $('encMeter').className = 'meter ' + R.label.toLowerCase();
  $('encRate').textContent = encList.length ? `${R.label}: ${R.base} XP × ${encMult(R.n)} for ${R.n} foe${R.n === 1 ? '' : 's'} = ${R.adj}. Party budget: easy ${Math.round(R.th.easy)}, medium ${Math.round(R.th.medium)}, hard ${Math.round(R.th.hard)}, deadly ${Math.round(R.th.deadly)} (house rule).` : 'Add monsters to see how hard the fight is.';
  $('encSpot').firstChild.textContent = encPicking ? 'Click a square on the map… ' : encSpot ? `Foes appear around square ${encSpot[0]}, ${encSpot[1]}. ` : 'Foes appear in sight of the party, about 6 squares away. ';
  $('btnEncGo').disabled = !encList.length; $('btnEncSave').disabled = !encList.length;
  const B = $('boardList'); B.textContent = '';
  if (!(S.board || []).length) B.append(el('li', { class: 'muted small', text: 'Save encounters here before the session, then launch each in one click.' }));
  for (const b of S.board || []) {
    const r = encRate(b.mons);
    B.append(el('li', {}, el('span', { text: `${b.name}: ${b.mons.map(p => `${p[1]} ${MON[p[0]] ? MON[p[0]].name : p[0]}`).join(', ')} · ${r.label}` }),
      el('span', {}, el('button', { class: 'btn small primary', type: 'button', text: 'Launch', onclick: () => launchEnc(b) }), el('button', { class: 'btn small', type: 'button', text: 'Delete', onclick: () => dmDo(() => DM.boardDel(b.id)) }))));
  }
  // quests
  const Q = $('qList'); Q.textContent = '';
  for (const q of S.quests || []) {
    const box = el('div', { class: 'quest ' + q.st });
    box.append(el('div', { class: 'q-head' }, el('strong', { text: q.name }), el('span', { class: 'small muted', text: q.st === 'active' ? (q.vis ? 'Visible' : 'Hidden') : q.st })));
    q.steps.forEach((st, i) => {
      const id = `qs${q.id}_${i}`;
      const cb = el('input', { type: 'checkbox', id, checked: st.done, disabled: q.st !== 'active' });
      cb.addEventListener('change', () => dmDo(() => DM.questStep(q.id, i)));
      box.append(el('label', { class: 'check', for: id }, cb, document.createTextNode(' ' + st.t + (st.trig && st.trig.k !== 'dm' ? ` (auto: ${trigText(st.trig)})` : ''))));
    });
    if (q.st === 'active') box.append(el('div', { class: 'row' },
      el('button', { class: 'btn small primary', type: 'button', text: 'Complete and reward', onclick: () => dmDo(() => DM.questDone(q.id)) }),
      el('button', { class: 'btn small', type: 'button', text: q.vis ? 'Hide' : 'Show players', onclick: () => dmDo(() => DM.questVis(q.id)) }),
      el('button', { class: 'btn small', type: 'button', text: 'Fail', onclick: () => dmDo(() => DM.questDone(q.id, true)) })));
    else box.append(el('button', { class: 'btn small', type: 'button', text: 'Delete', onclick: () => dmDo(() => DM.questDel(q.id)) }));
    Q.append(box);
  }
  renderQNext();
  // campaign
  $('restNote').textContent = S.rest ? `A ${S.rest.k} rest is under way. ${S.rest.k === 'short' ? 'Players spend hit dice, then you finish it.' : 'Finish it to restore everyone.'}` : S.mode === 'combat' ? 'No resting during combat.' : 'Start a rest, then finish it when the party is done.';
  $('btnShortRest').disabled = $('btnLongRest').disabled = !!S.rest || S.mode === 'combat';
  $('btnFinishRest').disabled = !S.rest;
  $('btnPause').textContent = S.paused ? 'Resume game' : 'Pause game';
  if (document.activeElement !== $('startLvl')) $('startLvl').value = String(S.startLvl || 1);
  const sec = encT0 ? Math.floor((performance.now() - encT0) / 1000) : 0;
  $('encTimer').textContent = encT0 ? `Timer ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : '';
}
setInterval(() => { if (canDm() && S && !$('game').hidden && dmSub === 'enc') renderDmExtra(); }, 1000);
$('dmWho').addEventListener('change', () => { const w = whoSel(); selMon = w.k === 'm' ? w.id : null; renderDmExtra(); });
const condWho = fn => { const w = whoSel(); if (!w.k) return toast('Pick a creature first.'); fn(w); };
$('btnCondAdd').addEventListener('click', () => condWho(w => dmDo(() => DM.cond(w.k, w.id, $('dmCond').value, +$('dmCondR').value, true))));
$('btnCondDel').addEventListener('click', () => condWho(w => dmDo(() => DM.cond(w.k, w.id, $('dmCond').value, 0, false))));
$('btnCondClear').addEventListener('click', () => condWho(w => dmDo(() => DM.clearConds(w.k, w.id))));
document.querySelectorAll('[data-whp]').forEach(b => b.addEventListener('click', () => condWho(w => dmDo(() => { const n = +b.dataset.whp; if (w.k === 'h') DM.hp(w.id, n); else DM.monHp(w.id, n); }))));
$('btnSecret').addEventListener('click', () => {
  const m = /^\s*(\d{0,2})d(\d{1,3})\s*([+-]\s*\d{1,3})?\s*$/i.exec($('secretDice').value);
  if (!m) return toast('Write dice like 1d20+3 or 2d6.');
  const n = Math.min(20, +(m[1] || 1)), s = Math.min(100, +m[2]), b = m[3] ? +m[3].replace(/\s/g, '') : 0;
  const rolls = Array.from({ length: n }, () => d(s)), tot = rolls.reduce((a, c) => a + c, 0) + b;
  secretRolls.unshift(`Secret ${n}d${s}${b ? sign(b) : ''}: [${rolls.join(', ')}]${b ? ` ${sign(b)}` : ''} = ${tot}`);
  renderDmExtra();
});
// encounter
$('btnEncAdd').addEventListener('click', () => {
  if (!encT0) encT0 = performance.now();
  const t = $('encMon').value, n = Math.max(1, Math.min(20, +$('encN').value || 1));
  const cur = encList.find(p => p[0] === t);
  if (cur) cur[1] = Math.min(20, cur[1] + n); else encList.push([t, n]);
  renderDmExtra();
});
$('btnEncSpot').addEventListener('click', () => { encPicking = true; renderDmExtra(); toast('Click a square on the map.'); });
function encSpec() { return { name: $('encName').value || 'Encounter', mons: encList.map(p => p.slice()), title: $('encTitle').value, text: $('encText').value, fight: $('encFight').checked }; }
function launchEnc(spec) {
  if (!canDm() || !S) return;
  if (S.rest) return toast('Finish the rest before starting a fight.');
  let n = 0;
  dmDo(() => { n = DM.launch(spec, encSpot); });
  if (!n) return toast('There was no room to place the monsters. Pick a spot on the map.');
  const sec = encT0 ? Math.round((performance.now() - encT0) / 1000) : 0;
  toast(`Launched ${n} foe${n === 1 ? '' : 's'}${sec ? ` (built in ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')})` : ''}.`);
  encT0 = 0; encSpot = null;
}
$('btnEncGo').addEventListener('click', () => launchEnc(encSpec()));
$('btnEncSave').addEventListener('click', () => { const spec = encSpec(); dmDo(() => { if (!DM.boardSave(spec)) toast('Add monsters first.'); else toast(`${spec.name} saved to the session board.`); }); });
$('btnEncClear').addEventListener('click', () => { encList = []; encSpot = null; encT0 = 0; for (const id of ['encName', 'encTitle', 'encText']) $(id).value = ''; renderDmExtra(); });
// quests
let qRows = [], qPick = -1;
function qRowEl(r, i) {
  const box = el('div', { class: 'qrow' });
  const t = el('input', { type: 'text', maxlength: '80', value: r.t, placeholder: `Step ${i + 1}`, 'aria-label': `Step ${i + 1} text` }); t.addEventListener('input', () => { r.t = t.value; });
  const k = el('select', { 'aria-label': `Step ${i + 1} trigger` }); for (const key in TRIGS) k.append(el('option', { value: key, text: TRIGS[key] })); k.value = r.k;
  k.addEventListener('change', () => { r.k = k.value; renderQRows(); });
  const del = el('button', { class: 'btn tiny', type: 'button', text: '×', 'aria-label': `Remove step ${i + 1}`, onclick: () => { qRows.splice(i, 1); renderQRows(); } });
  box.append(el('div', { class: 'qtop' }, t, del), k);
  const params = el('div', { class: 'qparams' });
  const num = (key, label, min, max) => { const inp = el('input', { type: 'number', min: String(min), max: String(max), value: String(r[key] ?? min), class: 'narrow', 'aria-label': label }); inp.addEventListener('input', () => { r[key] = +inp.value; }); params.append(el('span', { class: 'small', text: label }), inp); };
  if (r.k === 'area') {
    params.append(el('span', { class: 'small', text: r.x != null ? `Spot ${r.x}, ${r.y}` : 'No spot yet' }), el('button', { class: 'btn tiny', type: 'button', text: qPick === i ? 'Click the map…' : 'Pick on map', onclick: () => { qPick = i; encPicking = false; renderQRows(); toast('Click the square the party must reach.'); } }));
    num('r', 'within (squares)', 0, 10);
  } else if (r.k === 'defeat') {
    const ms = el('select', { 'aria-label': 'Monster' }); ms.append(el('option', { value: '', text: 'A named monster…' })); for (const mk in MON) ms.append(el('option', { value: mk, text: MON[mk].name }));
    ms.value = r.type || ''; ms.addEventListener('change', () => { r.type = ms.value; renderQRows(); });
    params.append(ms);
    if (!r.type) { const nm = el('input', { type: 'text', maxlength: '30', value: r.name || '', placeholder: 'Name, e.g. Gorbag', 'aria-label': 'Monster name' }); nm.addEventListener('input', () => { r.name = nm.value; }); params.append(nm); }
    num('n', 'how many', 1, 50);
  } else if (r.k === 'obtain') { const it = el('input', { type: 'text', maxlength: '30', value: r.item || '', placeholder: 'Item name, e.g. Ember Crown', 'aria-label': 'Item name' }); it.addEventListener('input', () => { r.item = it.value; }); params.append(it); }
  else if (r.k === 'gold') num('n', 'gold', 1, 100000);
  else if (r.k === 'level') num('n', 'level', 2, 20);
  else if (r.k === 'check') { const cs = el('select', { 'aria-label': 'Skill' }); for (const sk of Object.keys(SKILLS)) cs.append(el('option', { value: sk, text: SKILLS[sk][0] })); for (const a of ABIL) cs.append(el('option', { value: a, text: ABN[a] })); cs.value = r.key || 'perception'; r.key = cs.value; cs.addEventListener('change', () => { r.key = cs.value; }); params.append(cs); }
  else if (r.k === 'clear') params.append(el('span', { class: 'small muted', text: 'Done when no monster is left on the map.' }));
  if (params.children.length) box.append(params);
  return box;
}
function renderQRows() { const C = $('qStepRows'); C.textContent = ''; if (!qRows.length) qRows.push({ t: '', k: 'dm', n: 1, r: 1 }); qRows.forEach((r, i) => C.append(qRowEl(r, i))); }
$('btnQStep').addEventListener('click', () => { if (qRows.length >= 12) return toast('Twelve steps at most.'); qRows.push({ t: '', k: 'dm', n: 1, r: 1 }); renderQRows(); });
renderQRows();
$('btnQAdd').addEventListener('click', () => {
  const steps = qRows.filter(r => clean(r.t, 80)).map(r => ({ t: r.t, trig: { k: r.k, x: r.x, y: r.y, r: r.r, type: r.type, name: r.name, n: r.n, item: r.item, key: r.key } }));
  if (qRows.some(r => r.k === 'area' && clean(r.t, 80) && r.x == null)) return toast('Pick a spot on the map for each "reach a place" step.');
  const q = { name: $('qName').value, sum: $('qSum').value, steps, xp: +$('qXp').value, gold: +$('qGold').value, vis: $('qVis').checked, auto: $('qAuto').checked, narr: $('qNarr').value, next: +$('qNext').value || null };
  if (!clean(q.name, 50)) return toast('Give the quest a name.');
  if (!steps.length) return toast('Add at least one step.');
  dmDo(() => DM.questAdd(q));
  for (const id of ['qName', 'qSum', 'qNarr']) $(id).value = '';
  qRows = []; renderQRows();
});
function renderQNext() {
  const sel = $('qNext'), keep = sel.value, hidden = (S.quests || []).filter(q => !q.vis && q.st === 'active');
  const want = [['', 'Nothing'], ...hidden.map(q => [String(q.id), q.name])];
  if (sel.options.length === want.length && want.every((w, i) => sel.options[i].value === w[0])) return;
  sel.textContent = ''; for (const [v, t] of want) sel.append(el('option', { value: v, text: t }));
  if (want.some(w => w[0] === keep)) sel.value = keep;
}
// campaign
$('btnShortRest').addEventListener('click', () => dmDo(() => DM.rest('short')));
$('btnLongRest').addEventListener('click', () => dmDo(() => DM.rest('long')));
$('btnFinishRest').addEventListener('click', () => dmDo(() => DM.finishRest()));
$('btnPause').addEventListener('click', () => dmDo(() => DM.pause(!S.paused)));
let lvlArmed = false;
$('btnLevelAll').addEventListener('click', () => {
  if (!lvlArmed) { lvlArmed = true; $('btnLevelAll').textContent = 'Click again to level everyone'; setTimeout(() => { lvlArmed = false; $('btnLevelAll').textContent = 'Level up the party'; }, 3000); return; }
  lvlArmed = false; $('btnLevelAll').textContent = 'Level up the party';
  dmDo(() => DM.levelAll());
});
$('btnStartLvl').addEventListener('click', () => dmDo(() => DM.startLevel(+$('startLvl').value)));
$('btnRecap').addEventListener('click', () => { const t = $('recapText').value; if (!t.trim()) return toast('Write the recap first.'); dmDo(() => DM.recap(t)); $('recapText').value = ''; toast('Recap saved. Players see it in their Journal tab.'); });
let notesTimer = 0;
$('dmNotes').addEventListener('input', () => {
  clearTimeout(notesTimer);
  $('notesNote').textContent = 'Saving…';
  notesTimer = setTimeout(async () => {
    if (role === 'host' && NET.db) { try { await NET.db.doc('dm/notes').set({ t: clean($('dmNotes').value, 4000) }); $('notesNote').textContent = 'Saved. Only you can read these.'; } catch (e) { $('notesNote').textContent = 'Could not save notes.'; } }
    else { try { localStorage.setItem('emberdeep_notes', $('dmNotes').value); $('notesNote').textContent = 'Saved on this device.'; } catch (e) { $('notesNote').textContent = 'Notes stay until you close the page.'; } }
  }, 700);
});
function campaignText() { const c = copy(S); c.fx = []; return JSON.stringify(c); }
$('btnExport').addEventListener('click', () => {
  if (!S) return;
  const name = `emberdeep-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    const url = URL.createObjectURL(new Blob([campaignText()], { type: 'application/json' }));
    const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Downloading ${name}. If nothing happens, use Show as text and copy it.`);
  } catch (e) { $('campJson').value = campaignText(); toast('Downloads are blocked here. Copy the text instead.'); }
});
$('btnShowJson').addEventListener('click', () => { $('campJson').value = campaignText(); $('campJson').select(); toast('Copy this text into a .json file to keep a backup.'); });
$('campFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  if (f.size > 2e6) return toast('That file is too big to be a campaign.');
  f.text().then(t => { $('campJson').value = t; toast('File read. Press Load into the table to use it.'); }).catch(() => toast('Could not read that file.'));
});
let importArmed = false;
$('btnImport').addEventListener('click', () => {
  if (!canDm()) return;
  let data;
  try { data = JSON.parse($('campJson').value); } catch (e) { return toast('That is not a campaign file.'); }
  if (!data || typeof data.map !== 'string' || data.map.length !== W * H || !Array.isArray(data.heroes) || !data.scene) return toast('That file is missing parts of a campaign.');
  if (data.heroes.some(h => !h || !CLASSES[h.cls] || !h.ab) || data.heroes.length > MAX_HEROES) return toast('That campaign has heroes this version can\'t read.');
  if ((data.mons || []).some(m => !m || !MON[m.type])) return toast('That campaign has monsters this version can\'t read.');
  if (!importArmed) { importArmed = true; $('btnImport').textContent = 'Click again to replace the current table'; setTimeout(() => { importArmed = false; $('btnImport').textContent = 'Load into the table'; }, 4000); return; }
  importArmed = false; $('btnImport').textContent = 'Load into the table';
  const keepHost = { hostId: S.hostId, hostAt: S.hostAt, rev: S.rev, fxs: S.fxs };
  S = Object.assign(blankState(), migrate(data), keepHost);
  S.fx = []; S.mode = 'explore'; S.order = []; S.cur = 0;
  for (const h of S.heroes) { h.t = null; h.name = clean(h.name, 20) || CLASSES[h.cls].name; }
  if (S.seen.length !== W * H) S.seen = '0'.repeat(W * H);
  firstApply = true; lastFx = -1; lastMs = {};
  logS('The DM loaded a saved campaign.', 'dm');
  commit(); syncDmControls(true);
  toast('Campaign loaded.');
});

/* ================= Hooks into the HUD ================= */
const _renderHUD = renderHUD;
renderHUD = function () {
  _renderHUD();
  if (!S || $('game').hidden) return;
  renderChat(); renderJournal();
  if (!$('spellMenu').hidden) renderSpellMenu();
  if (!$('actMenu').hidden) renderActMenu();
  document.body.classList.toggle('paused', !!S.paused);
};
const _playFx = playFx;
playFx = function (ev, now) { if (ev.k === 'turn') { const h = heroById(ev.id); const mine = h && (role === 'player' ? h.owner === NET.me : (role === 'local' || h.owner === 'local')); if (mine) setTimeout(() => SFX.turn(), ev.d || 0); } _playFx(ev, now); };
addEventListener('pointerdown', () => { if (soundOn) audio(); }, { once: true });

/* ================= Networking extras ================= */
async function initNetExtra() {
  if (NET.room) {
    NET.room.on('dm', msg => {
      if (role !== 'player' || !msg || !msg.data || msg.data.to !== NET.me) return;
      WHIS.replies.push({ t: clean(msg.data.t, 200), at: +msg.data.at || Date.now() });
      renderChat(); toast('The DM whispers to you. See the Chat tab.');
      const tab = $('tabChat'); if (!tab.classList.contains('on')) tab.classList.add('ping');
    });
    NET.room.on('act', msg => {
      if (role !== 'host' || !msg || !msg.data || msg.data.k !== 'whisper') return;
      const by = msg.by || ('peer:' + msg.peer);
      const h = S && S.heroes.find(x => x.owner === by);
      addInbox(by, h ? h.name : clean(msg.data.name, 20) || 'A player', [{ t: msg.data.t, at: Date.now() }]);
    });
  }
  if (NET.db && NET.me && !String(NET.me).startsWith('peer:')) {
    try { NET.db.doc('whisper/' + NET.me).onSnapshot(snap => { if (snap.exists && snap.data() && Array.isArray(snap.data().msgs) && !WHIS.mine.length) { WHIS.mine = snap.data().msgs.slice(-30).map(m => ({ t: clean(m.t, 200), at: +m.at || 0 })); renderChat(); } }, () => {}); } catch (e) { /* not allowed */ }
  }
}
let dmWatch = false;
function startDmWatch() {
  if (dmWatch || role !== 'host' || !NET.db) return;
  dmWatch = true;
  try {
    NET.db.collection('whisper').onSnapshot(qs => {
      for (const d2 of qs.docs || []) { const v = d2.data(); if (!v || !Array.isArray(v.msgs)) continue; const from = clean(v.from || d2.id, 80); const h = S && S.heroes.find(x => x.owner === from); addInbox(from, h ? h.name : clean(v.name, 20), v.msgs.slice(-30)); }
    }, () => {});
  } catch (e) { /* not available */ }
  try { NET.db.doc('dm/notes').onSnapshot(snap => { if (snap.exists && document.activeElement !== $('dmNotes')) $('dmNotes').value = (snap.data() || {}).t || ''; }, () => {}); } catch (e) { /* not available */ }
}
const _becomeHost = becomeHost;
becomeHost = function (resume) { _becomeHost(resume); startDmWatch(); };
const _btnLocalNotes = () => { try { $('dmNotes').value = localStorage.getItem('emberdeep_notes') || ''; } catch (e) { /* ignore */ } };

/* ================= Boot ================= */
function start(saved) {
  saved = saved || {};
  if (saved.draft) Object.assign(draft, saved.draft);
  if (!RACES[draft.race]) draft.race = 'human';
  if (saved.role === 'local' && saved.local && saved.local.map) {
    S = migrate(saved.local); role = 'local'; actAs = saved.actAs || null;
    _btnLocalNotes();
    enterGame();
  } else {
    restore = saved.role === 'host' || saved.role === 'player' ? saved : null;
    show('lobby');
  }
  requestAnimationFrame(render);
  initNet().then(initNetExtra).catch(() => {});
}
$('btnLocal').addEventListener('click', _btnLocalNotes);
const hot = window.claude && window.claude.hot;
if (hot) hot.snapshot(() => ({ role, local: role === 'local' ? S : null, hostId: hostTag ? hostTag.id : null, actAs, draft }));
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

/* ================= DM: bestiary and forge ================= */
const DTYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
(function buildCreators() {
  const bb = $('bBase'), sum = $('bPhSum'), dt = $('bDt'), fb = $('fBase'), ft = $('fExT'), fr = $('fRar');
  for (const k of Object.keys(MON).filter(k => !MON[k].custom)) { bb.append(el('option', { value: k, text: `${MON[k].name} (CR ${MON[k].cr})` })); sum.append(el('option', { value: k, text: MON[k].name })); }
  sum.value = 'goblin';
  for (const t of DTYPES) dt.append(el('option', { value: t, text: t }));
  for (const t of DTYPES.filter(x => !['bludgeoning', 'piercing', 'slashing'].includes(x))) ft.append(el('option', { value: t, text: t }));
  for (const k of MUNDANE_LOOT) fb.append(el('option', { value: k, text: `${WEAPONS[k].name} (${WEAPONS[k].dice[0]}d${WEAPONS[k].dice[1]})` }));
  fb.value = 'longsword';
  for (const k in RARITY) fr.append(el('option', { value: k, text: RARITY[k].nm }));
  fr.value = 'rare';
  bb.value = 'orc'; fillFromBase();
})();
function fillFromBase() {
  const M = MON[$('bBase').value]; if (!M) return;
  $('bHp').value = M.hp; $('bAc').value = M.ac; $('bAtk').value = M.atk; $('bDn').value = M.dmg[0]; $('bDs').value = String(M.dmg[1]); $('bDb').value = M.dmg[2];
  $('bDt').value = M.dt; $('bSp').value = M.sp; $('bR').value = M.r || 0; $('bXp').value = M.xp; $('bCr').value = M.cr; $('bCol').value = M.col.length === 7 ? M.col : '#8ab544';
  $('bUndead').checked = !!M.undead; $('bHum').checked = !!M.hum; $('bRegen').value = M.regen || 0;
  previewCreature();
}
function previewCreature() {
  const base = $('bBase').value, c = $('bPrev').getContext('2d');
  c.imageSmoothingEnabled = false; c.clearRect(0, 0, 48, 48);
  const A = ART[base]; if (!A) return;
  const pal = Object.assign({}, A.pal), M = MON[base];
  const main = Object.keys(pal).find(ch => ch !== 'k' && pal[ch].toLowerCase() === (M.col || '').toLowerCase()) || Object.keys(pal).find(ch => ch !== 'k');
  if (main) pal[main] = $('bCol').value;
  try { const sp = buildSprite({ pal, rows: A.rows }, false); c.drawImage(sp.f[0], 0, 0, 16, 16, 0, 0, 48, 48); } catch (e) { /* ignore */ }
  const xp = +$('bXp').value || 0;
  $('bRate').textContent = `Damage per hit about ${Math.round((+$('bDn').value || 1) * ((+$('bDs').value || 6) + 1) / 2 + (+$('bDb').value || 0))}. Worth ${xp} XP${+$('bLeg').value ? `, ${$('bLeg').value} legendary action${+$('bLeg').value > 1 ? 's' : ''}` : ''}${+$('bPhAt').value ? `, new phase at ${$('bPhAt').value}% HP` : ''}.`;
}
$('bBase').addEventListener('change', fillFromBase);
for (const id of ['bCol', 'bDn', 'bDs', 'bDb', 'bXp', 'bLeg', 'bPhAt']) $(id).addEventListener('input', previewCreature);
$('btnBSave').addEventListener('click', () => {
  const at = +$('bPhAt').value || 0;
  const spec = { base: $('bBase').value, name: $('bName').value, hp: $('bHp').value, ac: $('bAc').value, atk: $('bAtk').value, dmg: [$('bDn').value, $('bDs').value, $('bDb').value], dt: $('bDt').value,
    sp: $('bSp').value, r: $('bR').value, xp: $('bXp').value, cr: $('bCr').value, col: $('bCol').value, undead: $('bUndead').checked, hum: $('bHum').checked, regen: $('bRegen').value, leg: $('bLeg').value,
    phases: at > 0 ? [{ at: at / 100, banner: $('bPhBanner').value, atk: $('bPhAtk').value, heal: $('bPhHeal').value, summon: +$('bPhN').value ? $('bPhSum').value : null, n: $('bPhN').value }] : [] };
  let k = null;
  dmDo(() => { k = DM.bestiarySave(spec); });
  if (k) { toast(`${MON[k].name} is in the bestiary. Add it from Build or Encounter.`); $('bName').value = ''; }
});
$('fBase').addEventListener('change', forgePower);
for (const id of ['fPlus', 'fExN', 'fExS']) $(id).addEventListener('change', forgePower);
function forgePower() {
  const n = +$('fExN').value, tier = forgeTier(+$('fPlus').value, n ? [n, +$('fExS').value] : null);
  $('fPower').textContent = `Power check: fits ${RARITY[tier].nm.toLowerCase()} (house rule). Chosen: ${RARITY[$('fRar').value].nm.toLowerCase()}.`;
  $('fPower').style.color = tier === $('fRar').value ? 'var(--moss)' : 'var(--gold)';
}
$('fRar').addEventListener('change', forgePower);
forgePower();
$('btnFSave').addEventListener('click', () => {
  let k = null;
  dmDo(() => { k = DM.forgeSave({ base: $('fBase').value, name: $('fName').value, plus: $('fPlus').value, exN: $('fExN').value, exS: $('fExS').value, exT: $('fExT').value, rar: $('fRar').value, desc: $('fDesc').value }); });
  if (k) { toast(`${WEAPONS[k].name} is forged. Give it from the Heroes tools or place it with Build.`); $('fName').value = ''; $('fDesc').value = ''; }
});
// keep the monster and item pickers in step with the bestiary and forge
let creatorSig = '';
function refreshPickers() {
  const sig = Object.keys(S.bestiary || {}).join() + '|' + Object.keys(S.forge || {}).join() + '|' + Object.values(S.bestiary || {}).map(c => c.name).join();
  if (sig === creatorSig) return;
  creatorSig = sig;
  const customs = Object.keys(S.bestiary || {}).filter(k => MON[k]);
  for (const id of ['monType', 'encMon']) {
    const sel = $(id), keep = sel.value;
    sel.querySelectorAll('option[data-c]').forEach(o => o.remove());
    for (const k of customs) sel.prepend(el('option', { value: k, 'data-c': '1', text: `★ ${MON[k].name} · CR ${MON[k].cr} · HP ${MON[k].hp}` }));
    if ([...sel.options].some(o => o.value === keep)) sel.value = keep;
  }
  const forged = Object.keys(S.forge || {}).filter(k => WEAPONS[k]);
  for (const id of ['giveSel', 'itemType']) {
    const sel = $(id), keep = sel.value;
    sel.querySelectorAll('optgroup[data-f]').forEach(o => o.remove());
    if (forged.length) { const g = el('optgroup', { label: 'Forged weapons', 'data-f': '1' }); for (const k of forged) g.append(el('option', { value: 'w:' + k, text: `${WEAPONS[k].name} (${RARITY[WEAPONS[k].rar].nm})` })); sel.prepend(g); }
    if ([...sel.querySelectorAll('option')].some(o => o.value === keep)) sel.value = keep;
  }
  const BL = $('bList'); BL.textContent = '';
  for (const k of customs) {
    const M = MON[k];
    BL.append(el('li', {}, el('span', { text: `${M.name}: HP ${M.hp}, AC ${M.ac}, ${sign(M.atk)} for ${M.dmg[0]}d${M.dmg[1]}${sign(M.dmg[2])} ${M.dt}${M.leg ? `, ${M.leg} legendary` : ''}${M.phases.length ? ', phases' : ''}` }),
      el('span', {}, el('button', { class: 'btn small', type: 'button', text: 'To encounter', onclick: () => { const cur = encList.find(p => p[0] === k); if (cur) cur[1]++; else encList.push([k, 1]); if (!encT0) encT0 = performance.now(); toast(`${M.name} added to the encounter.`); renderDmExtra(); } }),
        el('button', { class: 'btn small', type: 'button', text: 'Delete', onclick: () => { dmDo(() => { if (!DM.bestiaryDel(k)) toast('Remove it from the map first.'); }); creatorSig = ''; } }))));
  }
  if (!customs.length) BL.append(el('li', { class: 'muted small', text: 'Your custom monsters show here.' }));
  const FL = $('fList'); FL.textContent = '';
  for (const k of forged) { const w = WEAPONS[k]; const nm = el('span', { text: `${w.name}: ${w.dice[0]}d${w.dice[1]}${w.plus ? ` +${w.plus}` : ''}${w.extra ? ` +${w.extra[0]}d${w.extra[1]} ${w.extra[2]}` : ''}${w.desc ? ` · ${w.desc}` : ''}` }); nm.style.color = RARITY[w.rar].col; FL.append(el('li', {}, nm)); }
  if (!forged.length) FL.append(el('li', { class: 'muted small', text: 'Forged weapons show here.' }));
}
const _renderDmExtra = renderDmExtra;
renderDmExtra = function () { _renderDmExtra(); if (canDm() && S) refreshPickers(); };

/* ================= Bag: equipment, attunement, backpack, coins ================= */
let bagSel = null;
function bagEntries(h) {
  const out = [];
  for (const k of h.inv) if (!WEAPONS[k].spell && k !== h.eq && k !== h.off) out.push({ id: 'w:' + k, nm: WEAPONS[k].name, rar: WEAPONS[k].rar || 'common', lb: W_LB[k] != null ? W_LB[k] : 3, what: { kind: 'w', key: k }, desc: `${WEAPONS[k].dice[0]}d${WEAPONS[k].dice[1]} ${WEAPONS[k].dt}${wProps(WEAPONS[k]) ? `, ${wProps(WEAPONS[k])}` : ''}${WEAPONS[k].desc ? `. ${WEAPONS[k].desc}` : ''}`, equip: k });
  for (const k of h.arms) if (k !== h.armor && !ARMOR[k].innate) out.push({ id: 'a:' + k, nm: ARMOR[k].name, rar: ARMOR[k].rar || 'common', lb: A_LB[k] || 0, what: { kind: 'a', key: k }, desc: `AC ${ARMOR[k].base}${ARMOR[k].dexMax >= 99 ? ' + DEX' : ARMOR[k].dexMax ? ' + DEX (max 2)' : ''}`, wear: k });
  if (h.shield && h.off !== 'shield') out.push({ id: 'shield', nm: 'Shield', rar: 'common', lb: 6, what: { kind: 'shield' }, desc: '+2 AC in your off hand.', off: 'shield' });
  for (const it of h.items) {
    if (Object.values(h.wear).includes(it.uid)) continue;
    const I = it.k && ITEMS[it.k];
    out.push({ id: 'i:' + it.uid, nm: I ? I.nm : it.nm, rar: it.rar || 'rare', lb: I ? I.lb : 1, what: { kind: 'i', uid: it.uid }, desc: I ? `${I.desc}${I.att ? ' Needs attunement.' : ''} Worn: ${I.slot}.` : 'A treasure.', item: it });
  }
  if (h.pot) out.push({ id: 'pot', nm: CONS.pot.nm, rar: 'common', lb: 0.5 * h.pot, n: h.pot, what: { kind: 'pot', n: 1 }, desc: 'Heal 2d4 + 2. Drinking takes your action.', drink: 'pot' });
  for (const k of ['pg', 'ps']) if (h.cons && h.cons[k]) out.push({ id: k, nm: CONS[k].nm, rar: CONS[k].rar, lb: 0.5 * h.cons[k], n: h.cons[k], what: { kind: k, n: 1 }, desc: `Heal ${CONS[k].heal[0]}d4 + ${CONS[k].heal[2]}.`, drink: k });
  return out;
}
let bagDirty = false;
function renderBag() {
  const P = $('tab-bag'); if (!P || P.hidden || !S) return;
  if (P.contains(document.activeElement) && ['SELECT', 'INPUT'].includes(document.activeElement.tagName)) { bagDirty = true; return; }
  bagDirty = false;
  P.textContent = '';
  const h = actingHero() || heroById(sheetHero);
  if (!h) { P.append(el('p', { class: 'muted', text: 'Choose a hero to see their bag.' })); return; }
  const mine = role !== 'player' || h.owner === NET.me;
  const act = a => request({ ...a, h: h.id });
  const load = heroLoad(h), cap = capacity(h);
  P.append(el('h3', { text: `${h.name}'s bag` }));
  const bar = el('div', { class: 'bar' + (load > cap ? ' over' : '') }, barFill(load / cap));
  P.append(el('div', { class: 'small', text: `Carrying ${load} / ${cap} lb${load > cap ? ' (over capacity: speed −10 ft)' : ''}` }), bar);
  const coins = el('div', { class: 'coins' });
  for (const [c, v] of [['pp', h.coins.pp], ['gp', h.gold], ['ep', h.coins.ep], ['sp', h.coins.sp], ['cp', h.coins.cp]]) coins.append(el('span', { class: 'coin ' + c, text: `${v} ${c}` }));
  P.append(coins);
  // equipment
  P.append(el('h3', { text: 'Equipped' }));
  const eqg = el('div', { class: 'eqgrid' });
  const slotSel = (label, opts, value, onchange, dis) => {
    const id = 'eq_' + label.replace(/\W/g, '');
    const sel = el('select', { id, disabled: !mine || dis });
    for (const [v, t, col] of opts) { const o = el('option', { value: v, text: t }); if (col) o.style.color = col; sel.append(o); }
    sel.value = value; sel.addEventListener('change', () => onchange(sel.value));
    eqg.append(el('label', { class: 'field', for: id, text: label }), sel);
  };
  slotSel('Main hand', h.inv.map(k => [k, WEAPONS[k].name, WEAPONS[k].rar ? RARITY[WEAPONS[k].rar].col : null]), h.eq, v => act({ k: 'equip', w: v }));
  const offOpts = [['', 'Empty (two-handed grip)']];
  if (h.shield) offOpts.push(['shield', 'Shield (+2 AC)']);
  for (const k of h.inv) if (k !== h.eq && WEAPONS[k].lt && !isRanged(WEAPONS[k])) offOpts.push([k, `${WEAPONS[k].name} (two-weapon fighting)`]);
  slotSel('Off hand', offOpts, h.off || '', v => act({ k: 'equipoff', v }));
  slotSel('Armor', h.arms.map(k => [k, ARMOR[k].name, ARMOR[k].rar ? RARITY[ARMOR[k].rar].col : null]), h.armor, v => act({ k: 'wear', a: v }));
  for (const [sl, label] of SLOTS) {
    const kind = sl.replace(/\d$/, '');
    const opts = [['', 'Empty']];
    for (const it of h.items) if (it.k && ITEMS[it.k] && ITEMS[it.k].slot === kind) opts.push([it.uid, `${ITEMS[it.k].nm}${ITEMS[it.k].att ? (h.att.includes(it.uid) ? ' ✦' : ' (not attuned)') : ''}`, RARITY[it.rar].col]);
    slotSel(label + (sl === 'ring2' ? ' 2' : sl === 'ring1' ? ' 1' : ''), opts, h.wear[sl] || '', v => act({ k: 'wearitem', slot: sl, uid: v || null }), S.mode === 'combat');
  }
  P.append(eqg);
  // attunement
  const attItems = h.items.filter(it => it.k && ITEMS[it.k] && ITEMS[it.k].att);
  P.append(el('h3', { text: `Attunement ${h.att.length} / 3` }));
  if (!attItems.length) P.append(el('p', { class: 'small muted', text: 'Items that need attunement show here. Attuning takes a short rest, so it can\'t be done in combat.' }));
  const al = el('ul', { class: 'list' });
  for (const it of attItems) {
    const on = h.att.includes(it.uid), nm = el('span', { text: `${ITEMS[it.k].nm}${on ? ' ✦ attuned' : ''}` }); nm.style.color = RARITY[it.rar].col;
    al.append(el('li', {}, nm, mine ? el('button', { class: 'btn small', type: 'button', text: on ? 'End attunement' : 'Attune', disabled: S.mode === 'combat', onclick: () => act({ k: 'attune', uid: it.uid, on: on ? 0 : 1 }) }) : null));
  }
  P.append(al);
  // backpack
  const ents = bagEntries(h);
  P.append(el('h3', { text: 'Backpack' }));
  const grid = el('div', { class: 'bagGrid' });
  for (const e of ents) {
    const tile = el('button', { class: 'bagTile' + (bagSel === e.id ? ' on' : ''), type: 'button', title: `${e.nm}: ${e.desc}`, onclick: () => { bagSel = bagSel === e.id ? null : e.id; renderBag(); } },
      el('span', { text: e.nm }), e.n > 1 ? el('b', { text: '×' + e.n }) : null);
    tile.style.borderColor = RARITY[e.rar] ? RARITY[e.rar].col : '#3a2d55';
    grid.append(tile);
  }
  for (let i = ents.length; i < Math.max(12, Math.ceil(ents.length / 4) * 4); i++) grid.append(el('div', { class: 'bagTile empty' }));
  P.append(grid);
  const e = ents.find(x => x.id === bagSel);
  if (e) {
    const det = el('div', { class: 'bagDetail' });
    const nm = el('strong', { text: e.nm }); nm.style.color = RARITY[e.rar] ? RARITY[e.rar].col : ''; det.append(nm);
    det.append(el('p', { class: 'small', text: `${RARITY[e.rar] ? RARITY[e.rar].nm + ' · ' : ''}${e.lb} lb · ${e.desc}` }));
    if (mine) {
      const row = el('div', { class: 'row' });
      if (e.equip) row.append(el('button', { class: 'btn small', type: 'button', text: 'Equip', onclick: () => act({ k: 'equip', w: e.equip }) }));
      if (e.wear) row.append(el('button', { class: 'btn small', type: 'button', text: 'Put on', onclick: () => act({ k: 'wear', a: e.wear }) }));
      if (e.off) row.append(el('button', { class: 'btn small', type: 'button', text: 'Take in off hand', onclick: () => act({ k: 'equipoff', v: e.off }) }));
      if (e.drink) row.append(el('button', { class: 'btn small primary', type: 'button', text: 'Drink', onclick: () => act({ k: 'potion', t: h.id, p: e.drink }) }));
      if (e.item && e.item.k) { const I = ITEMS[e.item.k]; const sl = I.slot === 'ring' ? (h.wear.ring1 ? 'ring2' : 'ring1') : I.slot; row.append(el('button', { class: 'btn small', type: 'button', text: 'Wear', disabled: S.mode === 'combat', onclick: () => act({ k: 'wearitem', slot: sl, uid: e.item.uid }) })); }
      const others = S.heroes.filter(o => o !== h && !o.dead);
      if (others.length) {
        const gs = el('select', { 'aria-label': 'Give to' }); for (const o of others) gs.append(el('option', { value: String(o.id), text: `Give to ${o.name}` }));
        row.append(gs, el('button', { class: 'btn small', type: 'button', text: 'Give', onclick: () => act({ k: 'transfer', t: +gs.value, what: e.what }) }));
      }
      row.append(el('button', { class: 'btn small danger', type: 'button', text: 'Drop', onclick: () => { act({ k: 'drop', what: e.what }); bagSel = null; } }));
      det.append(row);
    }
    P.append(det);
  }
  if (mine) {
    const cg = el('div', { class: 'row' });
    const cs = el('select', { 'aria-label': 'Coin type' }); for (const c of ['gp', 'pp', 'ep', 'sp', 'cp']) cs.append(el('option', { value: c, text: c }));
    const cn = el('input', { type: 'number', min: '1', max: '100000', value: '10', class: 'narrow', 'aria-label': 'Amount' });
    const others = S.heroes.filter(o => o !== h && !o.dead);
    if (others.length) {
      const ts = el('select', { 'aria-label': 'Give coins to' }); for (const o of others) ts.append(el('option', { value: String(o.id), text: `to ${o.name}` }));
      cg.append(el('span', { class: 'small', text: 'Give coins:' }), cn, cs, ts, el('button', { class: 'btn small', type: 'button', text: 'Give', onclick: () => act({ k: 'transfer', t: +ts.value, what: { kind: cs.value, n: +cn.value } }) }));
      P.append(cg);
    }
  }
}
document.querySelector('.tab[data-tab=bag]').addEventListener('click', () => renderBag());
const _renderHUD2 = renderHUD;
renderHUD = function () { _renderHUD2(); if (S && !$('game').hidden) renderBag(); };

$('tab-bag').addEventListener('focusout', () => setTimeout(() => { if (bagDirty) renderBag(); }, 0));
