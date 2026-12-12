// خريدة — التخزين المحلي: صورة البيانات + فهرس المزامنة + طابور الرفع
(function () {
  const KH = (window.KH = window.KH || {});
  const BASE = 'khareeda.web.v2';
  let key = '';
  const storageKey = () => key;

  const blank = () => ({
    snapshot: { shopName: 'خريدة', onboarded: false },
    index: {},     // entity -> id -> {h, v, s}
    outbox: [],    // عمليات مستنية الرفع
    seq: 0,        // آخر server_seq وصلنا
    deviceId: '',  // معرّف الجهاز
    lastSyncAt: 0,
    lastPullAt: 0,
    syncedOnce: false,   // خلص أول سحب كامل من السيرفر
  });

  let db = null;

  KH.store = {
    get data() {
      if (!db) db = KH.store.load();
      return db;
    },
    open(user) {
      key = `${BASE}:${encodeURIComponent(window.KHAREEDA_CONFIG.serverUrl)}:${encodeURIComponent(user.id)}:${encodeURIComponent(user.role)}`;
      return KH.store.load();
    },
    lock() {
      db = blank();
      key = '';
    },
    load() {
      if (!key) return (db = blank());
      try {
        const raw = sessionStorage.getItem(storageKey());
        if (!raw) {
          const fresh = blank();
          fresh.deviceId = 'web-' + Math.random().toString(36).slice(2, 10);
          db = fresh;
          KH.store.save();
          return db;
        }
        const parsed = JSON.parse(raw);
        db = Object.assign(blank(), parsed);
        if (!db.deviceId) db.deviceId = 'web-' + Math.random().toString(36).slice(2, 10);
        if (!db.snapshot || typeof db.snapshot !== 'object') db.snapshot = { shopName: 'خريدة', onboarded: false };
        return db;
      } catch (e) {
        db = blank();
        db.deviceId = 'web-' + Math.random().toString(36).slice(2, 10);
        return db;
      }
    },
    save() {
      if (!key) return false;
      try {
        sessionStorage.setItem(storageKey(), JSON.stringify(db));
        return true;
      } catch (e) {
        KH.toast('مساحة التخزين على المتصفح اتملّت — امسح صور قديمة من الأوردرات.', true);
        return false;
      }
    },
    reset() {
      if (key) sessionStorage.removeItem(storageKey());
      db = null;
      KH.store.load();
    },
    // ── قراءة الكيانات ──
    list(entity) {
      const s = KH.store.data.snapshot;
      if (!Array.isArray(s[entity])) s[entity] = [];
      return s[entity];
    },
    ensure(entity) {
      const s = KH.store.data.snapshot;
      if (!Array.isArray(s[entity])) s[entity] = [];
      return s[entity];
    },
    upsert(entity, record) {
      const arr = KH.store.ensure(entity);
      const i = arr.findIndex((r) => r && r.id === record.id);
      if (i >= 0) arr[i] = record;
      else arr.unshift(record);
      return record;
    },
    remove(entity, id) {
      const arr = KH.store.ensure(entity);
      const i = arr.findIndex((r) => r && r.id === id);
      if (i >= 0) arr.splice(i, 1);
    },
    find(entity, id) {
      return KH.store.ensure(entity).find((r) => r && r.id === id) || null;
    },
    hash(v) {
      const s = JSON.stringify(v);
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (0x1fffffff & (h * 31 + s.charCodeAt(i)));
      return h.toString(16) + ':' + s.length;
    },
  };
})();
