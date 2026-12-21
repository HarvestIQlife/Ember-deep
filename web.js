/* Emberdeep website version: lobby with room codes, invite links, campaign files. */
(function () {
  'use strict';
  const W = NETW;
  let joinWanted = false, hostTries = 0, hostTimer = 0;

  const fromHash = () => { const m = location.hash.match(/join=([A-Za-z0-9-]+)/); return m ? W.normCode(m[1]) : ''; };
  const inviteLink = code => location.origin + location.pathname + '#join=' + code;

  /* ---------- top bar ---------- */
  function renderTop() {
    const host = role === 'host';
    $('codeChip').hidden = !(host && W.code);
    if (host && W.code) $('codeChip').textContent = 'Room ' + W.code;
    $('btnInvite').hidden = !(host && W.code);
    $('btnSaveFile').hidden = !(host || role === 'local');
  }
  renderNetLine = function () {
    let t = '';
    if (role === 'host') {
      const n = NET.players;
      t = W.status === 'open' || !W.status ? `${n} player${n === 1 ? '' : 's'} connected` : (W.error || W.status);
      if (W.status === 'open' && W.error) t += ' · ' + W.error;
    } else if (role === 'player') t = W.connected() ? (NET.dmOnline ? 'The DM is at the table' : 'Waiting for the DM') : (W.error || 'Reconnecting to the DM…');
    else if (role === 'local') t = 'Everything stays on this device';
    $('netLine').textContent = t;
    renderTop();
  };
  W.onChange = () => { if (role === 'none') renderLobby(); else renderNetLine(); };

  /* ---------- lobby ---------- */
  renderLobby = function () {
    const saved = W.ls.get('campaign');
    const dmNote = $('dmNote'), pNote = $('playerNote');
    const resume = $('btnDmResume'), fresh = $('btnDmNew'), go = $('btnPlayerGo'), join = $('btnJoin');
    fresh.disabled = false;
    resume.hidden = !saved;
    if (saved) resume.textContent = `Resume campaign (${(saved.heroes || []).length} hero${(saved.heroes || []).length === 1 ? '' : 'es'})`;
    fresh.textContent = confirmNew ? 'Click again to replace the saved campaign' : 'New campaign';
    dmNote.textContent = saved ? `Saved in this browser: “${(saved.scene && saved.scene.title) || 'Untitled'}”. Players join with the room code you'll get.` : 'Start a campaign to get a room code for your players.';

    const joining = W.mode === 'player';
    join.textContent = joining ? 'Cancel' : 'Join table';
    $('roomCode').disabled = joining;
    go.hidden = true;
    if (W.mode === 'rejected') { pNote.textContent = W.error; join.textContent = 'Join table'; $('roomCode').disabled = false; return; }
    if (!joining) { pNote.textContent = 'Type the room code from your DM, or open the invite link they send you.'; return; }
    if (!W.connected() || !NET.remoteKnown) { pNote.textContent = W.error || 'Looking for the table…'; return; }
    const R = NET.remote;
    go.hidden = false;
    if (!R) { pNote.textContent = 'Connected, but the DM has not started the campaign yet.'; go.disabled = true; go.textContent = 'Create your hero'; return; }
    const mine = R.heroes.find(h => h.owner === NET.me);
    pNote.textContent = `Connected to “${(R.scene && R.scene.title) || 'the table'}”. ${R.heroes.length} of ${MAX_HEROES} seats taken.`;
    if (mine) { go.disabled = false; go.textContent = `Continue as ${mine.name}`; }
    else if (R.heroes.length >= MAX_HEROES) { go.disabled = true; go.textContent = 'The table is full'; }
    else { go.disabled = false; go.textContent = 'Create your hero'; }
  };

  // Replace the claude.ai lobby buttons' handlers with the website ones.
  const fresh = id => { const b = $(id); const n = b.cloneNode(true); b.replaceWith(n); return n; };
  fresh('btnDmNew').addEventListener('click', () => {
    if (W.ls.get('campaign') && !confirmNew) { confirmNew = true; renderLobby(); return; }
    confirmNew = false; hostStart(false);
  });
  fresh('btnDmResume').addEventListener('click', () => hostStart(true));

  /* ---------- hosting ---------- */
  const _becomeHost = becomeHost;
  function hostStart(resume) {
    const saved = W.ls.get('campaign');
    if (resume && !saved) return;
    if (W.mode === 'player') W.leave();
    let code = resume && W.ls.get('code');
    if (!code) { code = W.newCode(); W.ls.set('code', code); }
    if (!resume) { W.ls.del('whispers'); W.ls.del('dmnotes'); }
    hostTries = 0;
    openTable(code);
    NET.remote = resume ? saved : null; NET.remoteKnown = true;
    _becomeHost(resume);
    if (!resume) { try { $('dmNotes').value = ''; } catch (e) { /* ignore */ } }
    renderNetLine();
  }
  becomeHost = hostStart;
  function openTable(code) {
    clearTimeout(hostTimer);
    W.host(code).then(() => { hostTries = 0; renderNetLine(); }).catch(e => {
      if (role !== 'host') return;
      hostTries++;
      if (e && e.type === 'unavailable-id') {
        // A table that closed a moment ago can hold the code for a little while.
        if (hostTries < 6) { W.error = 'Reclaiming your room code…'; hostTimer = setTimeout(() => openTable(code), 5000); }
        else { const c = W.newCode(); W.ls.set('code', c); toast('Your old room code was busy, so the table has a new one: ' + c); hostTries = 0; openTable(c); }
      } else {
        W.error = 'Could not open the table to other players (no connection to the matchmaking server). Retrying…';
        hostTimer = setTimeout(() => openTable(code), 6000);
      }
      renderNetLine();
    });
  }

  /* ---------- joining ---------- */
  function doJoin(code) {
    NET.remote = null; NET.remoteKnown = false; NET.dmOnline = false;
    W.join(code); W.ls.set('lastcode', code);
    renderLobby();
  }
  $('btnJoin').addEventListener('click', () => {
    if (W.mode === 'player') { joinWanted = false; W.leave(); NET.remote = null; NET.remoteKnown = true; renderLobby(); return; }
    const code = W.normCode($('roomCode').value);
    if (!code) { toast('Room codes have eight letters and numbers, like ABCD-2345.'); $('roomCode').focus(); return; }
    $('roomCode').value = code;
    doJoin(code);
  });
  $('roomCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });
  const _onRemote = onRemote;
  onRemote = function (data) {
    if (role === 'host') { NET.remote = data; NET.remoteKnown = true; return; }
    if (W.mode !== 'player') return;
    _onRemote(data);
    if (joinWanted && role === 'none' && data && data.heroes.some(h => h.owner === NET.me)) { joinWanted = false; becomePlayer(); }
  };

  /* ---------- leaving ---------- */
  $('btnLeave').addEventListener('click', () => {
    clearTimeout(hostTimer); joinWanted = false;
    W.leave();
    NET.remote = null; NET.remoteKnown = true; NET.dmOnline = false; NET.players = 0;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    renderLobby(); renderTop();
  });

  /* ---------- restore after a reload ---------- */
  tryRestore = function () {
    if (!restore || role !== 'none') return;
    const r = restore; restore = null;
    if (fromHash()) return;
    if (r.role === 'host' && W.ls.get('campaign')) hostStart(true);
    else if (r.role === 'player' && r.code) { $('roomCode').value = r.code; joinWanted = true; doJoin(r.code); }
  };

  /* ---------- campaign files ---------- */
  function download(name, obj) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $('btnSaveFile').addEventListener('click', () => {
    if (!S) return;
    const title = ((S.scene && S.scene.title) || 'campaign').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'campaign';
    const day = new Date().toISOString().slice(0, 10);
    download(`emberdeep-${title}-${day}.json`, { emberdeep: 1, saved: Date.now(), campaign: copy(S), notes: role === 'host' ? $('dmNotes').value : '' });
    toast('Campaign file saved to your downloads.');
  });
  $('btnLoadFile').addEventListener('click', () => $('loadFile').click());
  $('loadFile').addEventListener('change', async () => {
    const f = $('loadFile').files[0]; $('loadFile').value = '';
    if (!f) return;
    let obj = null;
    try { obj = JSON.parse(await f.text()); } catch (e) { /* bad file */ }
    const c = obj && (obj.campaign || obj);
    if (!c || !Array.isArray(c.heroes) || !c.map) { toast('That file is not an Emberdeep campaign.'); return; }
    try { migrate(copy(c)); } catch (e) { toast('That campaign file could not be read.'); return; }
    if (W.ls.get('campaign') && !confirm('Replace the campaign saved in this browser with the one in this file?')) return;
    if (!W.ls.set('campaign', c)) { toast('This browser has no room to store that campaign.'); return; }
    W.ls.del('whispers');
    W.ls.set('dmnotes', { t: typeof obj.notes === 'string' ? obj.notes.slice(0, 4000) : '' });
    toast('Campaign loaded. Choose Resume campaign to open the table.');
    renderLobby();
  });

  /* ---------- invite link ---------- */
  $('btnInvite').addEventListener('click', async () => {
    const link = inviteLink(W.code);
    try { await navigator.clipboard.writeText(link); toast('Invite link copied. Send it to your players.'); }
    catch (e) { prompt('Copy this invite link and send it to your players:', link); }
  });
  $('btnLocal').addEventListener('click', renderTop);

  /* ---------- opening an invite link ---------- */
  const hc = fromHash();
  if (hc) { $('roomCode').value = hc; joinWanted = true; setTimeout(() => { if (role === 'none' && W.mode === 'idle') doJoin(hc); }, 0); }
  addEventListener('hashchange', () => { const c = fromHash(); if (c && role === 'none') { $('roomCode').value = c; joinWanted = true; doJoin(c); } });

  renderLobby(); renderTop();
})();
