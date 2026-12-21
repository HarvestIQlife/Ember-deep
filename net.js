/* Emberdeep website networking.
   The game was written against a small "db + room + user" interface. On the website that
   interface is provided here, peer to peer: the DM's browser is the host and the only copy
   of the campaign. Players connect to it directly with a room code (PeerJS finds the DM;
   the game traffic goes browser to browser). Nothing is stored on any server. */
(function () {
  'use strict';
  const PREFIX = 'emberdeep-table-v1-';
  const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const MAX_CONNS = 12;
  const LSP = 'emberdeep:';
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(LSP + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(LSP + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(LSP + k); } catch (e) { /* ignore */ } }
  };
  const rand = (n, abc) => { abc = abc || 'abcdefghijklmnopqrstuvwxyz0123456789'; const a = new Uint32Array(n); crypto.getRandomValues(a); return Array.from(a, x => abc[x % abc.length]).join(''); };

  // Who this browser is. The id is public (it marks which hero is yours); the key proves it.
  let ident = ls.get('ident');
  if (!ident || !ident.id || !ident.key) { ident = { id: 'u-' + rand(12), key: rand(24) }; ls.set('ident', ident); }

  // Test hook: ?peerhost=localhost:9000 points at a private matchmaking server.
  const qs = new URLSearchParams(location.search);
  const peerOpts = { debug: 0 };
  if (qs.get('peerhost')) { const [h, p] = qs.get('peerhost').split(':'); Object.assign(peerOpts, { host: h, port: +p || 9000, path: '/', secure: location.protocol === 'https:' }); }

  const NETW = window.NETW = {
    mode: 'idle', code: null, me: ident.id, status: '', error: '',
    onChange: null, ls, newCode() { return rand(4, CODE_ABC) + '-' + rand(4, CODE_ABC); },
    normCode(c) { c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : ''; }
  };
  let peer = null, hostConn = null, retry = 0, myPresence = null, hostPresence = null, leaving = false;
  const conns = new Map(); // host: peerId -> { conn, uid, presence }
  const changed = () => { try { NETW.onChange && NETW.onChange(); } catch (e) { console.error(e); } };
  const setStatus = (s, err) => { NETW.status = s; NETW.error = err || ''; changed(); };

  /* ---------------- documents ---------------- */
  const docs = new Map();
  const docSubs = new Map();
  const colSubs = new Map();
  function snapOf(path) { const v = docs.get(path); return { exists: v !== undefined && v !== null, data: () => (v == null ? undefined : JSON.parse(JSON.stringify(v))), id: path.split('/').pop(), metadata: { fromCache: false } }; }
  function fire(path) {
    for (const cb of docSubs.get(path) || []) { try { cb(snapOf(path)); } catch (e) { console.error(e); } }
    const col = path.split('/')[0];
    if (colSubs.has(col)) {
      const list = [...docs.keys()].filter(k => k.startsWith(col + '/')).map(snapOf);
      for (const cb of colSubs.get(col)) { try { cb({ docs: list }); } catch (e) { console.error(e); } }
    }
  }
  function putDoc(path, v, quiet) { docs.set(path, v); if (!quiet) fire(path); }
  function persistHost(path, v) {
    if (path === 'campaign/main') { if (!ls.set('campaign', v)) setStatus(NETW.status, 'This browser is out of storage space. Use Save file to keep a copy.'); }
    else if (path === 'dm/notes') ls.set('dmnotes', v);
    else if (path.startsWith('whisper/')) { const w = ls.get('whispers') || {}; w[path.slice(8)] = v; ls.set('whispers', w); }
  }
  const db = {
    doc(path) {
      return {
        set(v) {
          v = JSON.parse(JSON.stringify(v));
          if (NETW.mode === 'player') {
            if (path !== 'whisper/' + ident.id) return Promise.reject({ code: 'denied' });
            if (!hostConn || !hostConn.open) return Promise.reject({ code: 'offline' });
            putDoc(path, v); ls.set('mywhisper:' + NETW.code, v);
            hostConn.send({ t: 'db', path, v });
            return Promise.resolve();
          }
          putDoc(path, v);
          if (NETW.mode === 'host') { persistHost(path, v); if (path === 'campaign/main') broadcast({ t: 'state', v }); }
          return Promise.resolve();
        },
        onSnapshot(cb) {
          if (!docSubs.has(path)) docSubs.set(path, new Set());
          docSubs.get(path).add(cb);
          setTimeout(() => cb(snapOf(path)), 0);
          return () => docSubs.get(path).delete(cb);
        }
      };
    },
    collection(col) {
      return {
        onSnapshot(cb) {
          if (!colSubs.has(col)) colSubs.set(col, new Set());
          colSubs.get(col).add(cb);
          setTimeout(() => cb({ docs: [...docs.keys()].filter(k => k.startsWith(col + '/')).map(snapOf) }), 0);
          return () => colSubs.get(col).delete(cb);
        }
      };
    }
  };

  /* ---------------- room ---------------- */
  const topicSubs = new Map();
  const peerSubs = new Set();
  function peersNow() {
    const list = [{ peer: 'me', sameTab: true, presence: myPresence }];
    if (NETW.mode === 'host') for (const [id, c] of conns) list.push({ peer: id, sameTab: false, presence: c.presence });
    if (NETW.mode === 'player' && hostConn && hostConn.open) list.push({ peer: 'host', sameTab: false, presence: hostPresence });
    return list;
  }
  function firePeers() { const p = { peers: peersNow() }; for (const cb of peerSubs) { try { cb(p); } catch (e) { console.error(e); } } changed(); }
  function deliver(topic, msg) { for (const cb of topicSubs.get(topic) || []) { try { cb(msg); } catch (e) { console.error(e); } } }
  function broadcast(m) { for (const c of conns.values()) if (c.conn.open) { try { c.conn.send(m); } catch (e) { /* dropped */ } } }
  const room = {
    presence(p) {
      myPresence = p;
      if (NETW.mode === 'player' && hostConn && hostConn.open) hostConn.send({ t: 'presence', p });
      if (NETW.mode === 'host') broadcast({ t: 'hostpresence', p });
      firePeers();
      return Promise.resolve();
    },
    onPeers(cb) { peerSubs.add(cb); setTimeout(() => cb({ peers: peersNow() }), 0); return () => peerSubs.delete(cb); },
    on(topic, cb) { if (!topicSubs.has(topic)) topicSubs.set(topic, new Set()); topicSubs.get(topic).add(cb); return () => topicSubs.get(topic).delete(cb); },
    emit(topic, data) {
      if (NETW.mode === 'host') { broadcast({ t: 'emit', topic, data }); return Promise.resolve(); }
      if (NETW.mode === 'player' && hostConn && hostConn.open) { hostConn.send({ t: 'emit', topic, data }); return Promise.resolve(); }
      return Promise.reject({ code: 'offline' });
    }
  };

  /* ---------------- hosting ---------------- */
  function clearDocs() { docs.clear(); }
  function loadHostDocs() {
    clearDocs();
    const camp = ls.get('campaign'); if (camp) docs.set('campaign/main', camp);
    const notes = ls.get('dmnotes'); if (notes) docs.set('dm/notes', notes);
    const w = ls.get('whispers') || {}; for (const k of Object.keys(w)) docs.set('whisper/' + k, w[k]);
  }
  function teardown() {
    leaving = true;
    for (const c of conns.values()) { try { c.conn.close(); } catch (e) { /* ignore */ } }
    conns.clear();
    if (hostConn) { try { hostConn.close(); } catch (e) { /* ignore */ } }
    hostConn = null; hostPresence = null;
    if (peer) { try { peer.destroy(); } catch (e) { /* ignore */ } }
    peer = null; clearTimeout(retry);
    leaving = false;
  }
  NETW.host = function (code) {
    teardown();
    NETW.mode = 'host'; NETW.code = code; loadHostDocs();
    setStatus('Opening the table…');
    return new Promise((resolve, reject) => {
      let opened = false;
      peer = new Peer(PREFIX + code, peerOpts);
      peer.on('open', () => { opened = true; setStatus('open'); resolve(code); });
      peer.on('error', e => {
        if (!opened) { reject(e); return; }
        if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') setStatus('Lost touch with the matchmaking server. Players already at the table can keep playing; retrying…');
      });
      peer.on('disconnected', () => { if (NETW.mode === 'host' && peer && !peer.destroyed && !leaving) setTimeout(() => { try { peer && !peer.destroyed && peer.reconnect(); } catch (e) { /* ignore */ } }, 2000); });
      peer.on('connection', conn => {
        if (conns.size >= MAX_CONNS) { conn.on('open', () => { conn.send({ t: 'reject', why: 'The table is full.' }); setTimeout(() => conn.close(), 300); }); return; }
        const rec = { conn, uid: null, presence: null };
        const timer = setTimeout(() => { if (!rec.uid) conn.close(); }, 15000);
        conn.on('data', m => {
          if (!m || typeof m !== 'object') return;
          if (!rec.uid) {
            if (m.t !== 'hello' || typeof m.id !== 'string' || typeof m.key !== 'string' || m.id.length > 40 || m.key.length > 64) return;
            const keys = ls.get('keys') || {};
            if (keys[m.id] && keys[m.id] !== m.key) { conn.send({ t: 'reject', why: 'Another browser already plays as you here.' }); setTimeout(() => conn.close(), 300); return; }
            if (!keys[m.id]) { keys[m.id] = m.key; ls.set('keys', keys); }
            for (const [pid, c] of conns) if (c.uid === m.id) { try { c.conn.close(); } catch (e) { /* ignore */ } conns.delete(pid); }
            clearTimeout(timer);
            rec.uid = m.id; conns.set(conn.peer, rec);
            conn.send({ t: 'welcome', v: docs.get('campaign/main') || null, p: myPresence, w: docs.get('whisper/' + m.id) || null });
            firePeers();
            return;
          }
          if (m.t === 'presence') { rec.presence = m.p && typeof m.p === 'object' ? { role: m.p.role === 'player' ? 'player' : null } : null; firePeers(); }
          else if (m.t === 'emit' && typeof m.topic === 'string') deliver(m.topic, { data: m.data, by: rec.uid, peer: conn.peer });
          else if (m.t === 'db' && m.path === 'whisper/' + rec.uid && m.v && typeof m.v === 'object') { const v = JSON.parse(JSON.stringify(m.v)); v.from = rec.uid; putDoc(m.path, v); persistHost(m.path, v); }
        });
        const gone = () => { clearTimeout(timer); if (conns.get(conn.peer) === rec) { conns.delete(conn.peer); firePeers(); } };
        conn.on('close', gone); conn.on('error', gone);
      });
    });
  };

  /* ---------------- joining ---------------- */
  NETW.join = function (code) {
    teardown();
    NETW.mode = 'player'; NETW.code = code; clearDocs();
    const mine = ls.get('mywhisper:' + code); if (mine) docs.set('whisper/' + ident.id, mine);
    fire('campaign/main');
    setStatus('Looking for the table…');
    peer = new Peer(peerOpts);
    peer.on('open', () => connect());
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') { setStatus('waiting', 'No table with that code is open right now. Check the code, or ask the DM to open the game.'); schedule(); }
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') { setStatus('waiting', 'Could not reach the matchmaking server. Retrying…'); schedule(); }
      else if (e.type === 'browser-incompatible') setStatus('failed', 'This browser cannot connect to other players. Try a current Chrome, Edge, Firefox or Safari.');
    });
    peer.on('disconnected', () => { if (NETW.mode === 'player' && peer && !peer.destroyed && !leaving) setTimeout(() => { try { peer && !peer.destroyed && peer.reconnect(); } catch (e) { /* ignore */ } }, 2000); });
  };
  function schedule() { clearTimeout(retry); if (NETW.mode === 'player') retry = setTimeout(() => { if (peer && peer.open) connect(); }, 4000); }
  function connect() {
    if (NETW.mode !== 'player' || !peer || hostConn && hostConn.open) return;
    const conn = peer.connect(PREFIX + NETW.code, { reliable: true });
    hostConn = conn;
    const t = setTimeout(() => { if (!conn.open) { try { conn.close(); } catch (e) { /* ignore */ } if (hostConn === conn) { hostConn = null; setStatus('waiting', 'The DM\'s browser did not answer. Retrying…'); schedule(); } } }, 12000);
    conn.on('open', () => { clearTimeout(t); conn.send({ t: 'hello', id: ident.id, key: ident.key }); });
    conn.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'reject') { setStatus('failed', m.why || 'The DM\'s table turned you away.'); NETW.mode = 'rejected'; try { conn.close(); } catch (e) { /* ignore */ } return; }
      if (m.t === 'welcome') {
        hostPresence = m.p || null;
        if (m.w) putDoc('whisper/' + ident.id, m.w);
        putDoc('campaign/main', m.v || null);
        setStatus('open');
        if (myPresence) conn.send({ t: 'presence', p: myPresence });
        firePeers();
      } else if (m.t === 'state') putDoc('campaign/main', m.v);
      else if (m.t === 'hostpresence') { hostPresence = m.p || null; firePeers(); }
      else if (m.t === 'emit' && typeof m.topic === 'string') deliver(m.topic, { data: m.data, by: 'host', peer: 'host' });
    });
    conn.on('close', () => { clearTimeout(t); if (hostConn === conn) { hostConn = null; hostPresence = null; firePeers(); if (NETW.mode === 'player' && !leaving) { setStatus('waiting', 'Lost the connection to the DM. Reconnecting…'); schedule(); } } });
    conn.on('error', () => {});
  }

  NETW.leave = function () { teardown(); NETW.mode = 'idle'; NETW.code = null; myPresence = null; clearDocs(); setStatus(''); firePeers(); };
  NETW.connected = () => (NETW.mode === 'player' ? !!(hostConn && hostConn.open) && NETW.status === 'open' : NETW.mode === 'host' && NETW.status === 'open');
  NETW.players = () => conns.size;
  NETW.localDoc = (path, v) => { putDoc(path, v); if (NETW.mode === 'host') persistHost(path, v); };

  /* ---------------- the interface the game expects ---------------- */
  let hotFn = null;
  const user = { canEdit: () => Promise.resolve(true), id: () => Promise.resolve(ident.id) };
  window.claude = {
    use(name) { return Promise.resolve(name === 'db' ? db : name === 'room' ? room : name === 'user' ? user : null); },
    hot: {
      data: ls.get('session') || {},
      snapshot(fn) { hotFn = fn; },
      ready(start) { const go = () => start(ls.get('session') || {}); if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go); else setTimeout(go, 0); }
    }
  };
  const saveSession = () => { if (!hotFn) return; try { const s = hotFn(); s.code = NETW.code; s.mode = NETW.mode; ls.set('session', s); } catch (e) { /* ignore */ } };
  addEventListener('pagehide', saveSession);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSession(); });
  setInterval(saveSession, 5000);
  NETW.saveSession = saveSession;
})();
