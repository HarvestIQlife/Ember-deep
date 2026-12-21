"use strict";
/* =====================================================================
   Layered hero sprites (art guide: body, then armor, then head, then
   weapon on the same frames). 20 × 20 canvas, body 16 tall, facing right.
   A hero's race, class, worn armor, shield and weapon decide the look,
   and their seat color shows on the outfit.
   ===================================================================== */
const DOLL_W = 20, DOLL_H = 20, DOLL_OX = 2;
const DOLL_SKIN = { human: '#e8b88a', dwarf: '#e0a07a', elf: '#f0caa4', halfling: '#e8b88a', gnome: '#f2c2a2', dragonborn: '#c0503a', halforc: '#8ab070', tiefling: '#c85a5a', halfelf: '#ecc09a' };
const CLOTH = { wizard: '#5440b0', sorcerer: '#b8323a', warlock: '#3a2756', druid: '#4f7a3a', cleric: '#e9e4d4', monk: '#e07b28', bard: '#3aa0a0', barbarian: '#6b4a2b', fighter: '#6e5540', paladin: '#3a6fd0', ranger: '#4f7a3a', rogue: '#3d6650' };
const ROBED = ['wizard', 'sorcerer', 'warlock', 'druid'];
const GLOW = { wizard: '#8fd0ff', sorcerer: '#ffb347', warlock: '#7dff9a', druid: '#9be86a', cleric: '#fff1b0', bard: '#ff9ad9', paladin: '#fff1b0', ranger: '#9be86a' };
function armorCat(k) {
  const A = ARMOR[k];
  if (!A || A.innate || k === 'none') return 'cloth';
  if (['leather', 'studded', 'hide', 'leather2'].includes(k)) return 'leather';
  if (['splint', 'plate', 'plate1'].includes(k)) return 'plate';
  return 'mail';
}
function weaponKind(k, cls) {
  const w = WEAPONS[k]; if (!w) return 'none';
  if (w.spell || w.unarmed || k === 'claws') return 'none';
  if (/bow/.test(k) && !/cross/.test(k)) return 'bow';
  if (/crossbow/.test(k)) return 'xbow';
  if (k === 'quarterstaff' || k === 'staffpower') return ['wizard', 'sorcerer', 'warlock', 'druid'].includes(cls) ? 'staff' : 'qstaff';
  if (['spear', 'javelin', 'trident', 'glaive', 'halberd', 'pike', 'lance'].includes(k)) return 'polearm';
  if (['handaxe', 'battleaxe', 'greataxe', 'greataxe1'].includes(k)) return 'axe';
  if (['mace', 'club', 'flail', 'morningstar', 'warpick', 'warhammer', 'maul', 'greatclub', 'lighthammer', 'disruption'].includes(k)) return 'hammer';
  if (['dagger', 'sickle', 'dart', 'venom'].includes(k)) return 'dagger';
  if (k === 'whip') return 'whip';
  if (k === 'sling') return 'sling';
  return w.two ? 'greatsword' : 'sword';
}
// weapon pixels relative to the hand, pointing up (dy < 0 is up). [dx, dy, color]
function weaponPix(kind, glow) {
  const st = '#dfe6ee', sd = '#9aa4b4', wd = '#8a5a34', gd = '#c9a227', P = [];
  const line = (x, y0, y1, c) => { for (let y = y0; y <= y1; y++) P.push([x, y, c]); };
  switch (kind) {
    case 'sword': line(0, -7, -1, st); line(1, -6, -1, sd); P.push([-1, 0, gd], [0, 0, gd], [1, 0, gd], [0, 1, wd]); break;
    case 'greatsword': line(0, -10, -1, st); line(1, -9, -1, sd); P.push([-1, 0, gd], [0, 0, gd], [1, 0, gd], [0, 1, wd], [0, 2, wd]); break;
    case 'dagger': line(0, -3, -1, st); P.push([-1, 0, gd], [0, 0, gd], [1, 0, gd], [0, 1, wd]); break;
    case 'axe': line(0, -6, 2, wd); P.push([1, -6, st], [2, -6, st], [1, -5, st], [2, -5, st], [3, -5, sd], [1, -4, st], [2, -4, st]); break;
    case 'hammer': line(0, -5, 2, wd); for (let dx = -1; dx <= 2; dx++) { P.push([dx, -6, st], [dx, -5, sd]); } break;
    case 'polearm': line(0, -11, 3, wd); P.push([0, -13, st], [0, -12, st], [-1, -11, sd], [1, -11, sd]); break;
    case 'qstaff': line(0, -10, 3, wd); break;
    case 'staff': line(0, -9, 3, wd); P.push([0, -11, glow], [-1, -10, glow], [1, -10, glow], [0, -10, '#ffffff']); break;
    case 'bow': for (const [dx, dy] of [[1, -6], [2, -5], [2, -4], [3, -3], [3, -2], [3, -1], [3, 0], [3, 1], [3, 2], [2, 3], [2, 4], [1, 5]]) P.push([dx, dy, wd]); line(1, -5, 4, '#e8e4d8'); break;
    case 'xbow': for (let dx = -1; dx <= 4; dx++) P.push([dx, -1, wd]); for (let dy = -3; dy <= 1; dy++) P.push([4, dy, sd]); P.push([0, 0, wd]); break;
    case 'whip': P.push([1, 0, wd], [2, 1, wd], [3, 1, wd], [3, 2, wd], [2, 3, wd]); break;
    case 'sling': P.push([0, -1, wd], [1, -2, wd], [1, 1, '#9a8f88']); break;
  }
  return P;
}
// pose: idle0 idle1 walk0..3 atk0..2 cast0 cast1
function dollGrid(o, pose) {
  const G = Array.from({ length: DOLL_H }, () => Array(DOLL_W).fill(null));
  const small = ['halfling', 'gnome'].includes(o.race) ? 2 : 0;
  const bob = (pose === 'idle1' || pose === 'walk1' || pose === 'walk3') ? 1 : 0;
  const lean = pose.startsWith('atk') ? 1 : 0;
  const up = small + bob; // shift for the upper body
  const px = (x, y, c) => { x += DOLL_OX; if (x >= 0 && x < DOLL_W && y >= 0 && y < DOLL_H && c) G[y][x] = c; };
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px(x, y, c); };
  const U = (x0, y0, x1, y1, c) => rect(x0 + lean, y0 + up, x1 + lean, y1 + up, c);
  const skin = DOLL_SKIN[o.race] || DOLL_SKIN.human, cat = o.cat, cls = o.cls, seat = o.seat || '#ff8a3d';
  const cloth = CLOTH[cls] || '#6e5540';
  const body = cat === 'plate' ? '#d8dde6' : cat === 'mail' ? '#9a9aa8' : cat === 'leather' ? '#8a5a34' : cloth;
  const bodyD = cat === 'plate' ? '#8d96a8' : cat === 'mail' ? '#6a6a7a' : cat === 'leather' ? '#5e3a20' : shade(cloth);
  const robe = ROBED.includes(cls);
  // legs and boots
  const legTop = 14 + Math.max(small, 0), legC = robe ? shade(cloth) : cat === 'plate' ? '#a9aec0' : cat === 'mail' ? '#6a6a7a' : cls === 'barbarian' ? skin : '#4a3a5a';
  let lA = 0, lB = 0;
  if (pose === 'walk0') { lA = -1; lB = 1; } else if (pose === 'walk2') { lA = 1; lB = -1; }
  rect(5 + lA, legTop + 1, 6 + lA, 18, legC); rect(9 + lB, legTop + 1, 10 + lB, 18, legC);
  rect(4 + lA, 19, 6 + lA, 19, '#3b2a22'); rect(9 + lB, 19, 11 + lB, 19, '#3b2a22');
  // back arm and shield
  U(3, 10, 3, 13, robe ? cloth : body === skin ? skin : bodyD); U(3, 14, 3, 14, skin);
  // torso
  U(4, 9, 11, 13, cls === 'barbarian' && cat === 'cloth' ? skin : body);
  if (cat === 'plate') { U(3, 9, 5, 10, body); U(10, 9, 12, 10, body); U(5, 10, 6, 12, '#ffffff'); }
  if (cat === 'mail') { for (let y = 10; y <= 12; y += 2) for (let x = 5; x <= 10; x += 2) U(x, y, x, y, bodyD); }
  if (robe) { U(4, 9, 11, 14, cloth); U(4, 15, 11, 16, cloth); U(4, 16, 11, 16, shade(cloth)); U(7, 9, 8, 14, seat); }
  else if (cls === 'cleric' || cls === 'paladin') { U(6, 9, 9, 14, cls === 'cleric' ? '#e9e4d4' : seat); U(7, 10, 8, 12, '#f2c14e'); }
  else if (cls === 'barbarian') { U(4, 13, 11, 14, '#6b4a2b'); U(4, 9, 5, 10, '#8a6a44'); }
  else U(7, 10, 8, 12, seat);
  U(4, 13, 11, 13, robe ? seat : '#3a2416'); U(7, 13, 7, 13, '#f2c14e');
  // head
  U(5, 3, 10, 8, skin); U(5, 8, 10, 8, shade(skin));
  const eye = cls === 'warlock' ? '#7dff9a' : cls === 'sorcerer' ? '#ffb347' : '#1a1420';
  U(7, 5, 7, 5, eye); U(10, 5, 10, 5, eye);
  if (o.race === 'elf' || o.race === 'halfelf') { U(4, 4, 4, 5, skin); }
  if (o.race === 'dragonborn') { U(11, 5, 12, 7, skin); U(12, 6, 12, 6, '#1a1420'); for (const [x, y] of [[6, 4], [8, 6], [6, 7]]) U(x, y, x, y, shade(skin)); }
  if (o.race === 'halforc') { U(7, 7, 7, 7, '#efe6d0'); U(10, 7, 10, 7, '#efe6d0'); }
  if (o.race === 'dwarf') { U(5, 7, 11, 10, '#8a4a22'); U(6, 10, 10, 11, '#8a4a22'); }
  // headgear by class
  const hairC = { barbarian: '#c45a2a', sorcerer: '#2a1a1a', fighter: '#5a3a22', bard: '#a0522d', rogue: '#2a2a2a' }[cls] || '#5a3a22';
  switch (cls) {
    case 'fighter': if (cat === 'plate' || cat === 'mail') { U(4, 2, 11, 3, '#aab4c4'); U(4, 4, 11, 4, '#6c7689'); U(5, 5, 5, 7, '#aab4c4'); } else { U(5, 2, 10, 3, hairC); U(5, 4, 5, 5, hairC); } break;
    case 'paladin': U(4, 2, 11, 8, '#d8dde6'); U(6, 5, 11, 5, '#1a1420'); U(10, 3, 11, 8, '#8d96a8'); U(7, 0, 8, 1, seat); break;
    case 'barbarian': U(4, 1, 11, 3, hairC); U(4, 4, 4, 7, hairC); U(5, 1, 5, 1, null); break;
    case 'ranger': U(4, 2, 11, 3, '#4f7a3a'); U(4, 4, 5, 8, '#4f7a3a'); U(11, 3, 11, 4, '#2f4d22'); break;
    case 'rogue': U(4, 2, 11, 3, '#25402f'); U(4, 4, 5, 8, '#25402f'); U(6, 7, 11, 8, '#1f2a24'); break;
    case 'monk': U(5, 4, 10, 4, '#e07b28'); U(4, 4, 4, 5, '#e07b28'); break;
    case 'wizard': U(8, 0, 8, 0, '#3d2a78'); U(7, 1, 9, 1, '#6a4cc0'); U(6, 2, 10, 2, '#6a4cc0'); U(3, 3, 12, 3, '#3d2a78'); U(6, 2, 10, 2, '#6a4cc0'); U(7, 2, 9, 2, '#f2c14e'); U(6, 8, 9, 10, '#d8d8e8'); break;
    case 'sorcerer': U(5, 1, 10, 3, hairC); U(4, 2, 4, 4, hairC); U(6, 0, 6, 0, hairC); U(9, 0, 9, 0, hairC); break;
    case 'warlock': U(4, 1, 11, 3, '#2b1d3d'); U(4, 4, 5, 9, '#2b1d3d'); U(11, 3, 11, 6, '#2b1d3d'); U(6, 4, 10, 4, shade(skin)); break;
    case 'cleric': U(4, 2, 11, 3, '#e9e4d4'); U(4, 4, 5, 8, '#e9e4d4'); U(4, 3, 11, 3, '#c9a227'); break;
    case 'druid': U(5, 3, 10, 3, '#6fcf7a'); U(4, 0, 4, 2, '#7a5230'); U(5, 1, 5, 1, '#7a5230'); U(11, 0, 11, 2, '#7a5230'); U(10, 1, 10, 1, '#7a5230'); U(5, 4, 5, 5, '#5a3a22'); break;
    case 'bard': U(4, 2, 10, 3, '#246868'); U(11, 0, 11, 2, '#e04a6a'); U(12, 0, 12, 0, '#e04a6a'); U(5, 4, 5, 5, hairC); break;
  }
  if (o.race === 'tiefling') { U(5, 1, 5, 2, '#5a1018'); U(10, 1, 10, 2, '#5a1018'); }
  // front arm, hand and weapon
  const casting = pose.startsWith('cast');
  const hx = 12 + lean, hy = (casting ? 9 : 13) + up;
  U(12, 10, 12, casting ? 9 : 13, robe ? cloth : body === skin ? skin : body);
  if (casting) { U(12, 9, 13, 9, skin); U(13, 8, 13, 8, GLOW[cls] || '#fff1b0'); if (pose === 'cast1') { U(14, 7, 14, 7, GLOW[cls] || '#fff1b0'); U(12, 7, 12, 7, '#ffffff'); U(14, 9, 14, 9, '#ffffff'); } }
  else U(12, 14, 12, 14, skin);
  if (!casting && o.wk !== 'none') {
    let pix = weaponPix(o.wk, GLOW[cls] || '#8fd0ff');
    const melee = !['bow', 'xbow', 'sling'].includes(o.wk);
    if (pose === 'atk0' && melee) pix = pix.map(([dx, dy, c]) => [dx - 1, dy - 1, c]);
    if (pose === 'atk1' && melee) pix = pix.map(([dx, dy, c]) => [-dy, dx, c]);
    if (pose === 'atk2' && melee) pix = pix.map(([dx, dy, c]) => [Math.round(-dy * 0.8), Math.round(-dy * 0.6) + dx, c]);
    if (o.wk === 'bow' && pose === 'atk1') pix = pix.map(([dx, dy, c]) => c === '#e8e4d8' ? [dx - 2, dy, c] : [dx, dy, c]);
    for (const [dx, dy, c] of pix) px(hx + dx, hy + dy, c);
    px(hx, hy, skin);
  }
  // shield in front of the back arm
  if (o.shield) {
    const kite = cat === 'plate' || cat === 'mail';
    const sx = 1 + lean, sy = 10 + up;
    if (kite) { rect(sx, sy, sx + 3, sy + 3, '#3a5a9a'); rect(sx + 1, sy + 4, sx + 2, sy + 5, '#3a5a9a'); rect(sx + 1, sy, sx + 2, sy + 4, seat); }
    else { rect(sx, sy + 1, sx + 3, sy + 3, '#8a5a34'); rect(sx + 1, sy, sx + 2, sy + 4, '#8a5a34'); px(sx + 1, sy + 2, '#c9a227'); px(sx + 2, sy + 2, '#c9a227'); }
  }
  return G;
}
function shade(hex) { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const f = 0.72; return '#' + [r, g, b].map(v => Math.round(v * f).toString(16).padStart(2, '0')).join(''); }
function paintGrid(G) {
  const c = document.createElement('canvas'); c.width = DOLL_W; c.height = DOLL_H;
  const g = c.getContext('2d');
  const solid = (x, y) => x >= 0 && y >= 0 && x < DOLL_W && y < DOLL_H && !!G[y][x];
  for (let y = 0; y < DOLL_H; y++) for (let x = 0; x < DOLL_W; x++) {
    if (G[y][x]) { g.fillStyle = G[y][x]; g.fillRect(x, y, 1, 1); }
    else if (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1)) { g.fillStyle = '#120c18'; g.fillRect(x, y, 1, 1); }
  }
  return c;
}
function whiteOf(c) { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const g = d.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); return d; }
const DOLLS = {};
const POSES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'atk2', 'cast0', 'cast1'];
function dollOpts(h) {
  return { race: h.race || 'human', cls: h.cls, cat: armorCat(h.armor), wk: weaponKind(h.eq, h.cls), shield: h.off === 'shield' && h.shield && !(WEAPONS[h.eq] && WEAPONS[h.eq].two), seat: SEAT_COL[h.seat] || '#ff8a3d' };
}
function heroDoll(h) {
  const o = dollOpts(h), key = [o.race, o.cls, o.cat, o.wk, o.shield ? 1 : 0, o.seat].join('|');
  if (!DOLLS[key]) {
    const fr = {};
    for (const p of POSES) { const c = paintGrid(dollGrid(o, p)); fr[p] = { c, w: whiteOf(c) }; }
    DOLLS[key] = fr;
  }
  return DOLLS[key];
}
