"use strict";
/* =====================================================================
   Chiptune music made live with Web Audio (original compositions, no
   files). The mood follows the table: exploring, combat, boss fights,
   towns, or whatever the DM picks for everyone. Each player turns music
   on or off for themselves.
   ===================================================================== */
const MUSIC = { on: false, cur: null, out: null, timer: 0, step: 0, next: 0, wasCombat: false };
try { MUSIC.on = localStorage.getItem('emberdeep_music') === 'on'; } catch (e) { /* storage blocked */ }
const NOTE_IX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = n => { const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE_IX[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
// one string per channel: notes, '.' rest, '-' hold the previous note. Drums: k kick, s snare, h hat.
const seq = str => str.trim().split(/\s+/);
const TRACKS = {
  explore: { bpm: 76, ch: [
    { wave: 'triangle', vol: 0.11, notes: seq('A2 - - - - - - - E2 - - - - - - - F2 - - - - - - - C3 - - - - - - - D2 - - - - - - - A2 - - - - - - - E2 - - - - - - - E2 - - - G#2 - - -') },
    { wave: 'square', vol: 0.025, notes: seq('A3 . C4 . E4 . C4 . B3 . E4 . G#3 . E4 . A3 . C4 . F4 . C4 . G3 . C4 . E4 . C4 . F3 . A3 . D4 . A3 . E3 . A3 . C4 . E4 . E3 . G#3 . B3 . E4 . B3 . D4 . G#3 . B3 .') },
    { wave: 'triangle', vol: 0.06, notes: seq('. . . . E5 - - - D5 - C5 - B4 - - - . . . . C5 - - - A4 - - - . . . . . . . . F5 - - - E5 - D5 - C5 - - - . . . . B4 - - - G#4 - - - A4 - - -') },
  ] },
  combat: { bpm: 132, ch: [
    { wave: 'sawtooth', vol: 0.05, notes: seq('D2 D2 D3 D2 D2 D2 D3 D2 F2 F2 F3 F2 F2 F2 F3 F2 C2 C2 C3 C2 C2 C2 C3 C2 A#1 A#1 A#2 A#1 A1 A1 A2 A1') },
    { wave: 'square', vol: 0.035, notes: seq('D4 . F4 . A4 - G4 F4 E4 . F4 . D4 - - - C4 . E4 . G4 - F4 E4 D4 . C#4 . D4 - - -') },
    { drum: 1, vol: 0.5, notes: seq('k h s h k k s h k h s h k k s s k h s h k k s h k h s h k s s s') },
  ] },
  boss: { bpm: 150, ch: [
    { wave: 'sawtooth', vol: 0.055, notes: seq('E2 E2 F2 E2 E2 E2 G2 F2 E2 E2 F2 E2 D2 D2 C2 B1 E2 E2 F2 E2 E2 E2 A2 G2 F2 F2 E2 E2 D#2 D#2 E2 E2') },
    { wave: 'square', vol: 0.04, notes: seq('E5 - - - F5 - E5 - D5 - C5 - B4 - - - E5 - - - G5 - F5 - E5 - D#5 - E5 - - -') },
    { wave: 'triangle', vol: 0.08, notes: seq('E3 . E3 . E3 . E3 . F3 . F3 . F3 . F3 . E3 . E3 . E3 . E3 . D#3 . D#3 . D#3 . D#3 .') },
    { drum: 1, vol: 0.55, notes: seq('k k s h k k s h k k s h k k s s k k s h k k s h k k s k k s s s') },
  ] },
  tavern: { bpm: 112, ch: [
    { wave: 'triangle', vol: 0.11, notes: seq('G2 . D3 . G2 . D3 . C3 . G2 . C3 . G2 . D3 . A2 . D3 . A2 . G2 . D3 . G2 - - -') },
    { wave: 'square', vol: 0.035, notes: seq('B4 C5 D5 . G5 . D5 . E5 D5 C5 . E5 . C5 . A4 B4 C5 . F#5 . A4 . B4 A4 G4 . G4 - - -') },
    { drum: 1, vol: 0.3, notes: seq('k . h . s . h . k . h . s . h . k . h . s . h . k . h . s . h h') },
  ] },
};
const MOODS = [['auto', 'Automatic (follows the game)'], ['explore', 'Exploring'], ['combat', 'Battle'], ['boss', 'Boss fight'], ['tavern', 'Tavern'], ['silence', 'Silence']];
let noiseBuf = null;
function noise(a) {
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.3, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}
function playNote(a, out, ch, n, t, dur) {
  if (ch.drum) {
    const g = a.createGain(); g.connect(out);
    if (n === 'k') { const o = a.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(ch.vol * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g); o.start(t); o.stop(t + 0.16); }
    else { const s = a.createBufferSource(); s.buffer = noise(a); const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = n === 's' ? 1200 : 6000; const len = n === 's' ? 0.12 : 0.04; g.gain.setValueAtTime(ch.vol * (n === 's' ? 0.35 : 0.15), t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g); s.start(t); s.stop(t + len + 0.02); }
    return;
  }
  const f = freq(n); if (!f) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = ch.wave; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(ch.vol, t + 0.01);
  g.gain.setValueAtTime(ch.vol, t + Math.max(0.02, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function tick() {
  const a = actx, T2 = TRACKS[MUSIC.cur];
  if (!a || !T2 || !MUSIC.out) return;
  const stepLen = 60 / T2.bpm / 4;
  while (MUSIC.next < a.currentTime + 0.2) {
    for (const ch of T2.ch) {
      const len = ch.notes.length, i = MUSIC.step % len, n = ch.notes[i];
      if (n === '.' || n === '-') continue;
      let hold = 1; while (ch.notes[(i + hold) % len] === '-' && hold < len) hold++;
      playNote(a, MUSIC.out, ch, n, MUSIC.next, stepLen * hold);
    }
    MUSIC.next += stepLen; MUSIC.step++;
  }
}
function setTrack(name) {
  if (!MUSIC.on) name = null;
  if (name === 'silence') name = null;
  if (name === MUSIC.cur) return;
  const a = name ? audio(true) : actx;
  if (MUSIC.out && a) { const old = MUSIC.out; old.gain.setTargetAtTime(0.0001, a.currentTime, 0.25); setTimeout(() => old.disconnect(), 1500); }
  MUSIC.out = null; MUSIC.cur = name; clearInterval(MUSIC.timer);
  if (!name || !a) return;
  MUSIC.out = a.createGain(); MUSIC.out.gain.setValueAtTime(0.0001, a.currentTime); MUSIC.out.gain.setTargetAtTime(0.9, a.currentTime, 0.4); MUSIC.out.connect(a.destination);
  MUSIC.step = 0; MUSIC.next = a.currentTime + 0.1;
  MUSIC.timer = setInterval(tick, 40); tick();
}
function moodNow() {
  if (!S || $('game').hidden) return null;
  if (S.music && S.music !== 'auto') return S.music;
  if (S.mode === 'combat') return S.mons.some(m => m.awake && MON[m.type] && MON[m.type].boss) ? 'boss' : 'combat';
  return S.theme === 4 ? 'tavern' : 'explore';
}
function victorySting() {
  const a = audio(true); if (!a || !MUSIC.on) return;
  ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => tone(freq(n), i * 0.11, 0.3, 'square', 0.05, null, true));
  tone(freq('G5'), 0.5, 0.5, 'triangle', 0.08, null, true); tone(freq('C6'), 0.5, 0.7, 'triangle', 0.08, null, true);
}
function updateMusic() {
  if (!S) return setTrack(null);
  const inCombat = S.mode === 'combat';
  if (MUSIC.wasCombat && !inCombat && S.mons.every(m => !m.awake)) victorySting();
  MUSIC.wasCombat = inCombat;
  setTrack(moodNow());
}
function renderMusicBtn() { const b = $('btnMusic'); b.textContent = MUSIC.on ? 'Music on' : 'Music off'; b.setAttribute('aria-pressed', MUSIC.on); }
$('btnMusic').addEventListener('click', () => {
  MUSIC.on = !MUSIC.on;
  try { localStorage.setItem('emberdeep_music', MUSIC.on ? 'on' : 'off'); } catch (e) { /* ignore */ }
  renderMusicBtn(); if (MUSIC.on) audio(true); updateMusic();
});
renderMusicBtn();
(function () { const sel = $('dmMusic'); for (const [v, t] of MOODS) sel.append(el('option', { value: v, text: t })); sel.addEventListener('change', () => dmDo(() => { S.music = sel.value; logS(sel.value === 'auto' ? 'The music follows the game again.' : `The DM sets the mood: ${MOODS.find(m => m[0] === sel.value)[1].toLowerCase()}.`, 'dm'); })); })();
const _renderHUD3 = renderHUD;
renderHUD = function () { _renderHUD3(); updateMusic(); if (S && canDm() && document.activeElement !== $('dmMusic')) $('dmMusic').value = S.music || 'auto'; };
addEventListener('pointerdown', () => { if (MUSIC.on) { audio(true); updateMusic(); } });
document.addEventListener('visibilitychange', () => { if (actx) { if (document.hidden) actx.suspend().catch(() => {}); else if (soundOn || MUSIC.on) actx.resume().catch(() => {}); } });
