// خريدة — أدوات الواجهة المشتركة (أرقام، تواريخ، شيت، توست)
(function () {
  const KH = (window.KH = window.KH || {});

  // ── أرقام وتواريخ ──
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

  KH.money = (v) => {
    const n = Number(v) || 0;
    return (n < 0 ? '-' : '') + nf.format(Math.round(Math.abs(n))) + ' ج.م';
  };
  KH.moneyExact = (v) => nf2.format(Number(v) || 0) + ' ج.م';
  KH.num = (v) => nf.format(Math.round(Number(v) || 0));
  KH.num2 = (v) => nf2.format(Number(v) || 0);

  KH.MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  KH.WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  KH.parseDate = (s) => {
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  };
  KH.dateFull = (d) => (d ? `${d.getDate()} ${KH.MONTHS[d.getMonth()]} ${d.getFullYear()}` : '—');
  KH.dateShort = (d) => (d ? `${d.getDate()} ${KH.MONTHS[d.getMonth()]}` : '—');
  KH.monthLabel = (d) => `${KH.MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  KH.todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  KH.isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  KH.daysUntil = (d) => {
    const now = new Date();
    const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.round((b - a) / 86400000);
  };
  KH.dueLabel = (d) => {
    const n = KH.daysUntil(d);
    if (n === 0) return 'التسليم النهاردة';
    if (n === 1) return 'التسليم بكرة';
    if (n === -1) return 'متأخر يوم';
    if (n < 0) return `متأخر ${-n} يوم`;
    return `باقي ${n} يوم`;
  };
  KH.timeAgo = (ts) => {
    if (!ts) return 'لسه';
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 10) return 'الآن';
    if (s < 60) return `قبل ${s} ثانية`;
    if (s < 3600) return `قبل ${Math.round(s / 60)} دقيقة`;
    if (s < 86400) return `قبل ${Math.round(s / 3600)} ساعة`;
    return `قبل ${Math.round(s / 86400)} يوم`;
  };

  KH.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  KH.initial = (name) => {
    const t = String(name || '').trim();
    return t ? Array.from(t)[0] : '؟';
  };

  KH.uid = (prefix) => {
    const rnd = crypto.getRandomValues(new Uint32Array(2));
    return `${prefix || 'id'}-${Date.now().toString(36)}-${rnd[0].toString(36)}${rnd[1].toString(36)}`;
  };

  // ── توست ──
  let toastTimer = null;
  KH.toast = (msg, bad) => {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('bad', !!bad);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  };

  // ── شيت (bottom sheet) ──
  const sheet = () => document.getElementById('sheet');
  const sheetBody = () => document.getElementById('sheet-body');
  const sheetTitle = () => document.getElementById('sheet-title');

  KH.openSheet = (title, html, onMount) => {
    sheetTitle().textContent = title;
    sheetBody().innerHTML = html;
    sheetBody().scrollTop = 0;
    sheet().hidden = false;
    document.body.style.overflow = 'hidden';
    if (onMount) onMount(sheetBody());
  };
  KH.closeSheet = () => {
    sheet().hidden = true;
    document.body.style.overflow = '';
    sheetBody().innerHTML = '';
  };
  KH.sheetEl = () => sheetBody();
  document.addEventListener('click', (e) => {
    if (e.target.closest('#sheet-close') || e.target.classList.contains('sheet-backdrop')) KH.closeSheet();
  });

  // ── أيقونات (SVG بسيطة) ──
  const P = {
    home: 'M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
    users: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5H2Zm14 0c0-2.2-1-4-2.6-5.1.9-.3 1.7-.4 2.6-.4 3.3 0 6 2.2 6 5.5h-6Z',
    dress: 'M9 2h6l-1 3 3 6-1 2 2 9H6l2-9-1-2 3-6z',
    cash: 'M2 7h20v10H2zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
    more: 'M4 8h16M4 12h16M4 16h16',
    plus: 'M12 5v14M5 12h14',
    back: 'M15 5l-7 7 7 7',
    check: 'M5 13l4 4L19 7',
  };
  KH.icon = (name, size) => {
    const s = size || 20;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${P[name] || P.more}"/></svg>`;
  };
})();
