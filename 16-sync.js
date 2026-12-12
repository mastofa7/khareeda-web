// خريدة — محرك المزامنة: سحب دوري + طابور رفع + حل التعارض
// العقد نفسه اللي البرنامج المكتبي بيستخدمه: /health و /sync/push و /sync/pull
(function () {
  const KH = (window.KH = window.KH || {});
  const PULL_EVERY = 2000;   // مللي — سحب كل ثانيتين
  const PULL_HIDDEN = 15000; // لما الصفحة في الخلفية

  const S = {
    status: 'off',       // off | syncing | synced | offline | pending
    lastError: '',
    running: false,
    timer: null,
    pulling: false,
    flushing: false,
    listeners: [],
    rebase: [],          // {entity, id, payload} — تعديلات محلية اتعارضت
  };

  const cfg = () => window.KHAREEDA_CONFIG || {};
  const apiBase = () => (cfg().serverUrl || '').replace(/\/$/, '');
  let session = null;
  const key = () => session && session.expiresAt > Date.now() ? session.token : '';
  let generation = 0;
  const storageKey = () => 'khareeda.pages.session:' + location.pathname.replace(/(?:index\.html)?$/, '') + ':' + apiBase();
  function persistSession() {
    try { localStorage.setItem(storageKey(), JSON.stringify({ token: session.token, expiresAt: session.expiresAt })); }
    catch { /* A browser that denies storage still keeps this tab signed in. */ }
  }
  function clearStoredSession() {
    try { localStorage.removeItem(storageKey()); } catch {}
  }
  function validSession(value) {
    return typeof value?.token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value.token) &&
      Number.isFinite(value.expiresAt) && value.expiresAt > Date.now();
  }


  function emit() {
    S.listeners.forEach((fn) => { try { fn(S); } catch (e) {} });
  }
  function setStatus(s, err) {
    if (S.status === s && (err || '') === S.lastError) return;
    S.status = s;
    S.lastError = err || '';
    emit();
  }

  async function api(path, opts) {
    const o = opts || {};
    const headers = Object.assign({ 'content-type': 'application/json' }, o.headers || {});
    if (!apiBase().startsWith('https://')) throw new Error('missing_api');
    if (key() && path !== '/login') headers.authorization = 'Bearer ' + key();
    const res = await fetch(apiBase() + path, {
      method: o.method || 'GET',
      headers,
      body: o.body ? JSON.stringify(o.body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
    });
    if (res.status === 401 && path !== '/login' && o.generation === generation) KH.app?.onSessionExpired();
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { ok: res.ok, status: res.status, json };
  }

  // ── تطبيق عمليات جاية من السيرفر ──
  function applyOps(ops) {
    const db = KH.store.data;
    let changed = false;
    for (const op of ops) {
      const seq = Number(op.server_seq) || 0;
      if (seq > db.seq) db.seq = seq;
      if (Number(op.applied) !== 1) continue;
      const entity = op.entity;
      const id = op.entity_id;
      if (!entity || !id) continue;
      const idx = (db.index[entity] = db.index[entity] || {});
      const prev = idx[id];
      if (prev && prev.s && seq <= prev.s) continue; // اتطبقت قبل كده
      let payload = op.payload;
      if (typeof payload === 'string') {
        try { payload = JSON.parse(payload); } catch (e) { payload = null; }
      }
      const arr = KH.store.ensure(entity);
      const at = arr.findIndex((r) => r && r.id === id);
      if (op.kind === 'delete') {
        if (at >= 0) { arr.splice(at, 1); changed = true; }
        idx[id] = { h: 'deleted', v: (prev && prev.v ? prev.v : 0) + 1, s: seq };
      } else if (payload && typeof payload === 'object') {
        if (at >= 0) { arr[at] = payload; } else { arr.unshift(payload); }
        changed = true;
        idx[id] = { h: KH.store.hash(payload), v: (prev && prev.v ? prev.v : 0) + 1, s: seq };
      }
    }
    return changed;
  }

  async function pull() {
    if (!key() || S.pulling) return false;
    S.pulling = true;
    try {
      const gen = generation;
      const db = KH.store.data;
      let since = db.seq;
      let changed = false;
      for (let page = 0; page < 40; page++) {
        const r = await api(`/sync/pull?since=${since}&limit=300`, { generation: gen });
        if (generation !== gen) return false;
        // السيرفر بيرجّع {ops, nextSince, hasMore} من غير ok — فالمعيار وجود ops
        if (!r.ok || !r.json || !Array.isArray(r.json.ops)) {
          setStatus(r.status === 401 ? 'off' : 'offline', r.status === 401 ? 'الجلسة انتهت' : 'مش قادر أوصل للسيرفر');
          return false;
        }
        const ops = r.json.ops || [];
        if (ops.length) changed = applyOps(ops) || changed;
        since = Number(r.json.nextSince) || since;
        db.seq = since;
        db.lastPullAt = Date.now();
        if (!r.json.hasMore) break;
      }
      if (changed) {
        KH.store.save();
        KH.app && KH.app.onDataChanged();
      }
      db.lastSyncAt = Date.now();
      if (!db.syncedOnce) { db.syncedOnce = true; KH.app && KH.app.onDataChanged(); }
      KH.store.save();
      if (!db.outbox.length) setStatus('synced');
      return true;
    } catch (e) {
      setStatus('offline', 'مش قادر أوصل للسيرفر');
      return false;
    } finally {
      S.pulling = false;
    }
  }

  // ── تكوين عمليات من الفرق بين الصورة الحالية والفهرس ──
  function diffAndEnqueue() {
    const db = KH.store.data;
    const snap = db.snapshot;
    const ops = [];
    const now = Date.now();
    for (const entity of Object.keys(snap)) {
      const value = snap[entity];
      if (!Array.isArray(value)) continue;
      const idx = (db.index[entity] = db.index[entity] || {});
      const current = {};
      for (const item of value) {
        if (item && item.id) current[item.id] = item;
      }
      for (const id of Object.keys(current)) {
        const payload = current[id];
        const h = KH.store.hash(payload);
        const prev = idx[id];
        const pending = db.outbox.filter((o) => o.entity === entity && o.entityId === id).length;
        const base = (prev ? Number(prev.v) || 0 : 0) + pending;
        if (!prev || prev.h !== h) {
          const kind = prev ? 'update' : 'insert';
          if (prev && prev.h === 'deleted') continue;
          ops.push(makeOp(entity, id, kind, payload, kind === 'insert' ? 0 : base, now));
          idx[id] = { h: h, v: prev ? Number(prev.v) || 0 : 0, s: prev ? prev.s : 0 };
        }
      }
      for (const id of Object.keys(idx)) {
        if (current[id]) continue;
        const prev = idx[id];
        if (!prev || prev.h === 'deleted') continue;
        const pending = db.outbox.filter((o) => o.entity === entity && o.entityId === id).length;
        ops.push(makeOp(entity, id, 'delete', {}, (Number(prev.v) || 0) + pending, now));
        idx[id] = { h: 'deleted', v: Number(prev.v) || 0, s: prev.s || 0 };
      }
    }
    if (!ops.length) return 0;
    db.outbox.push(...ops);
    KH.store.save();
    setStatus('pending');
    return ops.length;
  }

  function makeOp(entity, id, kind, payload, base, ts) {
    return {
      opId: `${KH.store.data.deviceId}-${ts}-${Math.random().toString(36).slice(2, 8)}`,
      deviceId: KH.store.data.deviceId,
      entity, entityId: id, kind,
      payload, baseVersion: base, clientTs: ts,
    };
  }

  // ── رفع الطابور ──
  async function flush() {
    const db = KH.store.data;
    if (S.flushing || !db.outbox.length || !key()) return;
    S.flushing = true;
    const gen = generation;
    try {
      // نسحب الأول عشان نكون على أحدث نسخة قبل الرفع
      await pull();
      while (db.outbox.length && gen === generation && key()) {
        const batch = db.outbox.slice(0, 100);
        const r = await api('/sync/push', {
          method: 'POST', generation: gen,
          body: { deviceId: db.deviceId, userId: '', ops: batch },
        });
        if (gen !== generation) return;
        if (!r.ok || !r.json || !r.json.ok) {
          setStatus('offline', r.status === 401 ? 'الجلسة انتهت' : 'الرفع فشل');
          break;
        }
        const results = r.json.results || [];
        const handled = new Set();
        for (const res of results) {
          const opId = res.opId;
          handled.add(opId);
          const op = batch.find((o) => o.opId === opId);
          if (!op) continue;
          const idx = (db.index[op.entity] = db.index[op.entity] || {});
          const prev = idx[op.entityId] || { v: 0 };
          if (res.status === 'applied') {
            idx[op.entityId] = { h: KH.store.hash(op.payload), v: Number(res.version) || (Number(prev.v) || 0) + 1, s: Number(res.serverSeq) || 0 };
          } else if (res.status === 'duplicate') {
            idx[op.entityId] = { h: KH.store.hash(op.payload), v: (Number(prev.v) || 0) + 1, s: Number(res.serverSeq) || 0 };
          } else if (res.status === 'conflict') {
            // السيرفر عنده نسخة أحدث: نحتفظ بتعديلنا ونعيد بناءه فوق نسخته
            S.rebase.push({ entity: op.entity, id: op.entityId, payload: op.payload });
            if (res.localPayload) {
              const arr = KH.store.ensure(op.entity);
              const at = arr.findIndex((x) => x && x.id === op.entityId);
              if (at >= 0) arr[at] = res.localPayload; else arr.unshift(res.localPayload);
              idx[op.entityId] = { h: KH.store.hash(res.localPayload), v: (Number(prev.v) || 0) + 1, s: Number(res.serverSeq) || 0 };
            }
          } else if (res.status === 'invalid') {
            // عملية مش صالحة — بنشيلها عشان متلفش للأبد
          }
        }
        db.outbox = db.outbox.filter((o) => !handled.has(o.opId));
        KH.store.save();
      }

      if (gen !== generation) return;
      // إعادة بناء التعديلات اللي اتعارضت فوق نسخة السيرفر
      if (S.rebase.length) {
        for (const rb of S.rebase) {
          const arr = KH.store.ensure(rb.entity);
          const at = arr.findIndex((x) => x && x.id === rb.id);
          const merged = Object.assign({}, at >= 0 ? arr[at] : {}, rb.payload);
          if (at >= 0) arr[at] = merged; else arr.unshift(merged);
        }
        S.rebase = [];
        diffAndEnqueue();
        KH.store.save();
        KH.app && KH.app.onDataChanged();
      }
      setStatus(db.outbox.length ? 'pending' : 'synced');
      if (db.outbox.length) setTimeout(() => { flush(); }, 4000);
    } catch (e) {
      setStatus('offline', 'الرفع فشل');
    } finally {
      S.flushing = false;
    }
  }

  // ── واجهة المحرك ──
  KH.sync = {
    get status() { return S.status; },
    get lastError() { return S.lastError; },
    onChange(fn) { S.listeners.push(fn); },
    apiBase,
    get user() { return key() ? session.user : null; },
    async login(username, password) {
      const r = await api('/login', { method: 'POST', body: { username, password } });
      if (!r.ok) return r.status;
      if (!r.json?.user?.id || !validSession(r.json)) return 502;
      generation++;
      session = r.json;
      persistSession();
      return 200;
    },
    async restore() {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(storageKey()) || 'null'); } catch {}
      if (!validSession(saved)) { clearStoredSession(); return 'signed_out'; }
      const attempt = ++generation;
      session = saved;
      try {
        const r = await api('/me');
        if (attempt !== generation) return 'signed_out';
        if (r.status === 401 || r.status === 403 || !validSession(saved)) {
          KH.sync.clearSession();
          return 'signed_out';
        }
        if (!r.ok || !r.json?.userId || r.json.via !== 'session') {
          session = null;
          return 'retry';
        }
        session.user = { id: r.json.userId, username: r.json.username, role: r.json.role };
        return 'signed_in';
      } catch {
        if (attempt !== generation) return 'signed_out';
        session = null;
        return 'retry';
      }
    },
    async logout() {
      let revoked = false;
      try {
        if (!key()) return true;
        const r = await api('/logout', { method: 'POST' });
        revoked = r.ok || r.status === 401;
      } catch {} finally { KH.sync.clearSession(); }
      return revoked;
    },
    clearSession() {
      generation++;
      session = null;
      clearStoredSession();
      S.rebase = [];
      KH.sync.stop();
    },
    async health() {
      try {
        const r = await api('/health');
        return r.json || { ok: false };
      } catch (e) { return { ok: false }; }
    },
    start() {
      if (S.running || !key()) return;
      S.running = true;
      setStatus('syncing');
      pull().then(() => flush());
      schedule();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { pull().then(() => flush()); }
        schedule();
      });
      window.addEventListener('online', () => { pull().then(() => flush()); });
    },
    stop() {
      S.running = false;
      clearInterval(S.timer);
      S.timer = null;
      setStatus('off');
    },
    async syncNow() {
      setStatus('syncing');
      const ok = await pull();
      await flush();
      return ok;
    },
    // بيتنادى بعد أي تعديل محلي
    touch() {
      const n = diffAndEnqueue();
      if (n) flush();
      else setStatus(key() ? 'synced' : 'off');
    },
  };

  window.addEventListener('storage', (event) => {
    if (event.key === storageKey() && !event.newValue && session) KH.app?.onSessionExpired();
  });

  function schedule() {
    clearInterval(S.timer);
    const period = document.hidden ? PULL_HIDDEN : PULL_EVERY;
    S.timer = setInterval(() => {
      if (!S.running) return;
      if (!key()) { KH.app?.onSessionExpired(); return; }
      if (!document.hidden || true) {
        if (!S.pulling) pull().then(() => { if (KH.store.data.outbox.length) flush(); });
      }
    }, period);
  }
})();
