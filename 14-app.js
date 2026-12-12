// خريدة — نسخة الويب: الشاشات والتوجيه
(function () {
  const KH = (window.KH = window.KH || {});
  const store = KH.store;
  const esc = KH.esc;
  const money = KH.money;

  const STAGES = [
    { key: 'received', label: 'استلام' },
    { key: 'fabric', label: 'اختيار القماش' },
    { key: 'measured', label: 'أخذ المقاسات' },
    { key: 'cutting', label: 'قص' },
    { key: 'sewing', label: 'خياطة' },
    { key: 'fitting', label: 'بروفة' },
    { key: 'alterations', label: 'تعديلات' },
    { key: 'finishing', label: 'كي وتجهيز' },
    { key: 'delivered', label: 'اتسلّم' },
  ];
  const stageIndex = (k) => Math.max(0, STAGES.findIndex((s) => s.key === k));
  const stageLabel = (k) => (STAGES[stageIndex(k)] || STAGES[0]).label;

  const PAY_METHODS = ['نقدي', 'فودافون كاش', 'انستاباي', 'تحويل بنكي', 'شيك'];
  const EXPENSE_CATS = ['أقمشة', 'خيوط ومستلزمات', 'إيجار', 'كهرباء ومياه', 'رواتب', 'صيانة', 'مواصلات', 'تسويق', 'أخرى'];
  const MEASUREMENTS = [
    ['height', 'الطول الكلي'], ['shoulder', 'طول الكتف'], ['chest', 'محيط الصدر'], ['underBust', 'محيط تحت الصدر'],
    ['waist', 'محيط الوسط'], ['hips', 'محيط الأرداف'], ['hipLength', 'طول الجنب'], ['upperArm', 'محيط أعلى الذراع'],
    ['sleeve', 'طول الكم'], ['neck', 'محيط الرقبة'], ['bustGap', 'المسافة بين الصدرين'], ['frontLength', 'طول الأمام'],
    ['backLength', 'طول الخلف'], ['thigh', 'محيط الفخذ'], ['waistToFloor', 'من الوسط للأرض'], ['heelHeight', 'ارتفاع الكعب'],
    ['companionSize', 'مقاس المرافقة'], ['bustHeight', 'ارتفاع الصدر'], ['armhole', 'محيط الإبط'],
    ['dressLength', 'طول الفستان'], ['skirtLength', 'طول الجيبة'],
  ];

  // ── حسابات زي البرنامج المكتبي ──
  const orders = () => store.ensure('orders');
  const customers = () => store.ensure('customers');
  const payments = () => store.ensure('payments');
  const expenses = () => store.ensure('expenses');

  const totalMode = () => localStorage.getItem('khareeda.totalMode') || 'split';
  function itemsTotal(o) {
    const split = (Number(o.tailoringPrice) || 0) + (Number(o.fabricPrice) || 0) + (Number(o.accessoriesPrice) || 0);
    const itemsSum = (o.items || []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const mode = totalMode();
    if (mode === 'items') return itemsSum + split;
    if (mode === 'itemsOnly') return itemsSum;
    return split > 0 ? split : itemsSum;
  }
  const orderTotal = (o) => itemsTotal(o) - (Number(o.discount) || 0);
  const paidForOrder = (id) => payments().filter((p) => p.orderId === id).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remainingForOrder = (o) => orderTotal(o) - paidForOrder(o.id);
  const paidForCustomer = (id) => payments().filter((p) => p.customerId === id).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const balanceForCustomer = (id) =>
    orders().filter((o) => o.customerId === id).reduce((s, o) => s + orderTotal(o), 0) - paidForCustomer(id);
  const isDelivered = (o) => o.stage === 'delivered';
  const dueDate = (o) => KH.parseDate(o.dueDate) || new Date();
  const isLate = (o) => !isDelivered(o) && dueDate(o) < new Date(new Date().toDateString());
  const customerName = (id) => (customers().find((c) => c.id === id) || {}).name || 'عميلة محذوفة';
  const sameMonth = (d, m) => d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear();
  const inMonth = (list, m, field) => list.filter((x) => sameMonth(KH.parseDate(x[field || 'date']), m));
  const sum = (list, f) => list.reduce((s, x) => s + (Number(f ? x[f] : x) || 0), 0);

  // ── حالة التطبيق ──
  const A = {
    tab: 'home',
    orderFilter: 'active',
    search: '',
    month: new Date(),
  };
  KH.app = A;

  // ── الهيكل ──
  const TABS = [
    { key: 'home', label: 'الرئيسية', icon: 'home' },
    { key: 'customers', label: 'العملاء', icon: 'users' },
    { key: 'orders', label: 'الأوردرات', icon: 'dress' },
    { key: 'payments', label: 'المدفوعات', icon: 'cash' },
    { key: 'more', label: 'المزيد', icon: 'more' },
  ];

  function syncChip() {
    const s = KH.sync.status;
    const map = {
      synced: ['ok', 'متزامن'],
      pending: ['busy', 'بيرفع'],
      syncing: ['busy', 'بيزامن'],
      offline: ['err', 'أوفلاين'],
      off: ['', 'مش مربوط'],
    };
    const [cls, text] = map[s] || map.off;
    return `<span class="sync-chip ${cls}" id="sync-chip"><span class="dot"></span>${text}</span>`;
  }

  const canFinance = () => ['مدير', 'محاسب'].includes(KH.sync.user?.role);
  const canOpen = (tab) => !['expenses','reports','settings'].includes(tab) || canFinance() && (tab !== 'settings' || KH.sync.user?.role === 'مدير');

  function render() {
    const app = document.getElementById('app');
    if (A.restoring) { renderRestoring(); return; }
    if (!KH.sync.user) { renderGate(); return; }
    if (!store.data.syncedOnce) { renderLoading(); return; }
    if (!canOpen(A.tab)) A.tab = 'home';
    const page = PAGES[A.tab] ? PAGES[A.tab]() : PAGES.home();
    app.innerHTML = `
      <div class="topbar">
        ${SUB_TABS.includes(A.tab) ? `<button class="icon-btn" data-act="back" aria-label="رجوع">${KH.icon('back', 18)}</button>` : ''}
        <div class="brand">
          <img src="18-logo-mark.png" alt="">
          <b>${esc(store.data.snapshot.shopName || 'خريدة')}</b>
        </div>
        <div class="spacer"></div>
        ${syncChip()}
        <button class="btn ghost sm" data-act="logout">خروج</button>
      </div>
      <div class="page ${A.tab === 'more' ? '' : ''}">${page}</div>
      <nav class="tabbar">
        ${TABS.map((t) => `
          <button data-tab="${t.key}" class="${isTabOn(t.key) ? 'on' : ''}">
            <span class="ico">${KH.icon(t.icon, 21)}</span><span>${t.label}</span>
          </button>`).join('')}
      </nav>`;
    bind();
  }

  const SUB_TABS = ['expenses', 'reports', 'settings'];

  function isTabOn(k) {
    if (k === 'more') return SUB_TABS.includes(A.tab);
    return A.tab === k;
  }

  function go(tab) {
    if (!canOpen(tab)) return;
    A.tab = tab;
    A.search = '';
    render();
    window.scrollTo(0, 0);
  }
  A.go = go;
  A.onDataChanged = () => {
    const open = document.getElementById('sheet') && !document.getElementById('sheet').hidden;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    if (open) {
      // حدّث بيانات الشيت المفتوح من غير ما يقفل
      const live = document.querySelector('.sheet-body [data-live]');
      if (live) live.textContent = '';
    }
  };

  function bind() {
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => go(b.dataset.tab);
    });
    document.querySelectorAll('[data-act]').forEach((el) => {
      el.onclick = (e) => {
        e.preventDefault();
        ACTIONS[el.dataset.act] && ACTIONS[el.dataset.act](el.dataset.id, el);
      };
    });
  }

  // ── بوابة المفتاح ──
  function renderLoading() {
    const off = KH.sync.status === 'offline';
    document.getElementById('app').innerHTML = `
      <div class="gate" style="padding-top:80px;text-align:center">
        <img class="logo" src="18-logo-mark.png" alt="">
        <h1 style="margin-top:10px">${off ? 'مش قادر أوصل للسيرفر' : 'بنجيب بياناتك…'}</h1>
        <div class="sub" style="margin-top:6px">${off ? 'اتأكد من النت وجرب تاني' : 'أول مرة بس — بننزّل كل بيانات المحل من السيرفر'}</div>
        <div class="dots" style="display:flex;gap:6px;justify-content:center;margin-top:14px">
          <span style="width:7px;height:7px;border-radius:50%;background:var(--plum-soft)"></span>
          <span style="width:7px;height:7px;border-radius:50%;background:var(--plum-soft);opacity:.6"></span>
          <span style="width:7px;height:7px;border-radius:50%;background:var(--plum-soft);opacity:.35"></span>
        </div>
        ${off ? `<button class="btn" style="margin-top:22px" data-act="retryFirst">جرب تاني</button>` : ''}
      </div>`;
    bind();
  }

  A.onSessionExpired = () => {
    KH.sync.clearSession();
    store.lock();
    KH.closeSheet();
    A.tab = 'home';
    render();
  };

  function renderRestoring() {
    document.getElementById('app').innerHTML = `<div class="gate">
      <img class="logo" src="18-logo-mark.png" alt=""><h1>خريدة</h1>
      <div class="sub" role="status">${A.restoring === 'retry' ? 'مش قادر أتأكد من الجلسة. اتأكد من النت وجرب تاني.' : 'بنتأكد من تسجيل الدخول…'}</div>
      ${A.restoring === 'retry' ? '<button class="btn block" id="retry-session">جرب تاني</button>' : ''}</div>`;
    const retry = document.getElementById('retry-session');
    if (retry) retry.onclick = restoreSession;
  }

  async function restoreSession() {
    A.restoring = 'busy';
    render();
    const result = await KH.sync.restore();
    A.restoring = result === 'retry' ? 'retry' : null;
    if (result === 'signed_in') {
      store.open(KH.sync.user);
      KH.sync.start();
    }
    render();
  }

  function renderGate() {
    document.getElementById('app').innerHTML = `
      <div class="gate">
        <img class="logo" src="18-logo-mark.png" alt="">
        <h1>خريدة</h1>
        <div class="sub">ادخل بنفس حسابك على البرنامج المكتبي</div>
        <form class="card" id="gate-form">
          <div class="field"><label for="gate-user">اسم الدخول</label>
            <input class="input" id="gate-user" dir="ltr" autocomplete="username" maxlength="128" required></div>
          <div class="field"><label for="gate-pass">كلمة السر</label>
            <input class="input" id="gate-pass" dir="ltr" type="password" autocomplete="current-password" maxlength="1024" required></div>
          <button class="btn block" id="gate-go">دخول</button>
          <div class="err-line" id="gate-err" role="alert" hidden></div>
        </form>
      </div>`;
    const btn = document.getElementById('gate-go');
    const err = document.getElementById('gate-err');
    document.getElementById('gate-form').onsubmit = async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true;
      err.hidden = true;
      try {
        const user = document.getElementById('gate-user');
        const pass = document.getElementById('gate-pass');
        const status = await KH.sync.login(user.value.trim(), pass.value);
        pass.value = '';
        if (status === 200) {
          store.open(KH.sync.user);
          render();
          KH.sync.start();
          return;
        }
        err.textContent = status === 429 ? 'محاولات كتير. استنى شوية وجرب تاني.' :
          status === 401 ? 'اسم الدخول أو كلمة السر مش صحيحين.' : 'مش قادر أوصل للسيرفر. جرب تاني.';
      } catch { err.textContent = 'مش قادر أوصل للسيرفر. جرب تاني.'; }
      err.hidden = false;
      btn.disabled = false;
    };
  }

  // ── الشاشات ──
  const PAGES = {};

  PAGES.home = () => {
    const now = new Date();
    const active = orders().filter((o) => !isDelivered(o));
    const late = active.filter(isLate);
    const revenue = sum(inMonth(payments(), now), 'amount');
    const spend = sum(inMonth(expenses(), now), 'amount');
    const receivables = orders().reduce((s, o) => s + remainingForOrder(o), 0);
    const ready = orders().filter((o) => o.stage === 'finishing').length;
    const upcoming = active.slice().sort((a, b) => dueDate(a) - dueDate(b)).slice(0, 5);
    const recent = payments().slice()
      .sort((a, b) => (KH.parseDate(b.date) || 0) - (KH.parseDate(a.date) || 0)).slice(0, 4);

    return `
      <div class="hero">
        <div class="hello">أهلاً بيك</div>
        <h1>${esc(store.data.snapshot.shopName || 'خريدة')}</h1>
        <div class="row">
          <div class="stat"><span>شغالة</span><b>${KH.num(active.length)}</b></div>
          <div class="stat"><span>متأخرة</span><b>${KH.num(late.length)}</b></div>
          <div class="stat"><span>مستحقات</span><b>${money(receivables)}</b></div>
        </div>
      </div>

      <div class="kpis">
        <button class="kpi" data-act="tab" data-id="orders">
          <span class="bar" style="background:var(--plum)"></span>
          <span class="label">أوردرات شغالة</span><span class="value">${KH.num(active.length)}</span>
          <span class="hint">${KH.num(ready)} جاهز للتسليم</span>
        </button>
        <button class="kpi" data-act="tab" data-id="orders">
          <span class="bar" style="background:var(--danger)"></span>
          <span class="label">أوردرات متأخرة</span><span class="value">${KH.num(late.length)}</span>
          <span class="hint">${late.length ? 'محتاجة متابعة' : 'مفيش تأخير'}</span>
        </button>
        ${canFinance() ? `<button class="kpi" data-act="tab" data-id="reports">
          <span class="bar" style="background:var(--teal)"></span>
          <span class="label">محصّل ${KH.monthLabel(now)}</span><span class="value">${money(revenue)}</span>
          <span class="hint">مصروفات ${money(spend)}</span>
        </button>` : ''}
        <button class="kpi" data-act="tab" data-id="payments">
          <span class="bar" style="background:var(--warning)"></span>
          <span class="label">مستحقات عند العملاء</span><span class="value">${money(receivables)}</span>
          <span class="hint">${KH.num(customers().length)} عميلة</span>
        </button>
      </div>

      <div class="quick">
        <button data-act="newOrder"><span class="ico">${KH.icon('dress', 18)}</span>أوردر جديد</button>
        <button data-act="newCustomer"><span class="ico">${KH.icon('users', 18)}</span>عميلة جديدة</button>
        <button data-act="newPayment"><span class="ico">${KH.icon('cash', 18)}</span>دفعة</button>
        ${canFinance() ? `<button data-act="newExpense"><span class="ico">${KH.icon('plus', 18)}</span>مصروف</button>` : ''}
      </div>

      <div class="card">
        <div class="sec-title"><h3>مواعيد التسليم</h3><span class="sub">أقرب ٥ أوردرات</span></div>
        ${upcoming.length ? `<div class="list">${upcoming.map(orderRow).join('')}</div>` : `<div class="empty"><span class="big">✦</span>مفيش أوردرات شغالة</div>`}
      </div>

      <div class="card">
        <div class="sec-title"><h3>آخر المدفوعات</h3><span class="sub">${KH.monthLabel(now)}</span></div>
        ${recent.length ? `<div class="list">${recent.map(paymentRow).join('')}</div>` : `<div class="empty"><span class="big">✦</span>مفيش مدفوعات لسه</div>`}
      </div>`;
  };

  PAGES.customers = () => {
    const q = A.search.trim();
    const list = customers()
      .filter((c) => !q || (c.name || '').includes(q) || (c.phone || '').includes(q))
      .slice()
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
    return `
      <div class="field" style="margin-bottom:12px">
        <input class="input" id="search" placeholder="دوّر باسم العميلة أو الموبايل" value="${esc(q)}">
      </div>
      <div class="sec-title"><h3>العملاء</h3><span class="sub">${KH.num(list.length)} عميلة</span></div>
      <button class="btn block" data-act="newCustomer" style="margin-bottom:12px">${KH.icon('plus', 18)} عميلة جديدة</button>
      ${list.length ? `<div class="list">${list.map(customerRow).join('')}</div>`
        : `<div class="empty"><span class="big">✦</span>${q ? 'مفيش نتايج' : 'لسه مفيش عملاء — ابدأ بإضافة عميلة'}</div>`}`;
  };

  PAGES.orders = () => {
    const all = orders();
    const f = A.orderFilter;
    let list = all.slice();
    if (f === 'active') list = list.filter((o) => !isDelivered(o));
    if (f === 'late') list = list.filter(isLate);
    if (f === 'delivered') list = list.filter(isDelivered);
    list.sort((a, b) => {
      const d = isDelivered(a) - isDelivered(b);
      if (d) return d;
      return dueDate(a) - dueDate(b);
    });
    const chips = [
      ['active', `شغالة ${KH.num(all.filter((o) => !isDelivered(o)).length)}`],
      ['late', `متأخرة ${KH.num(all.filter(isLate).length)}`],
      ['delivered', `متسلّمة ${KH.num(all.filter(isDelivered).length)}`],
      ['all', `الكل ${KH.num(all.length)}`],
    ];
    return `
      <div class="chips">
        ${chips.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="orderFilter" data-id="${k}">${l}</button>`).join('')}
      </div>
      <button class="btn block" data-act="newOrder" style="margin-bottom:12px">${KH.icon('plus', 18)} أوردر جديد</button>
      ${list.length ? `<div>${list.map(orderCard).join('')}</div>` : `<div class="empty"><span class="big">✦</span>مفيش أوردرات في الفلتر ده</div>`}`;
  };

  PAGES.payments = () => {
    const now = new Date();
    const list = payments().slice()
      .sort((a, b) => (KH.parseDate(b.date) || 0) - (KH.parseDate(a.date) || 0));
    const month = sum(inMonth(payments(), now), 'amount');
    const total = sum(payments(), 'amount');
    return `
      <div class="kpis" style="grid-template-columns:1fr 1fr">
        <div class="kpi"><span class="bar" style="background:var(--teal)"></span><span class="label">${KH.monthLabel(now)}</span><span class="value">${money(month)}</span></div>
        <div class="kpi"><span class="bar" style="background:var(--plum)"></span><span class="label">الإجمالي كله</span><span class="value">${money(total)}</span></div>
      </div>
      <button class="btn block" data-act="newPayment" style="margin-bottom:12px">${KH.icon('plus', 18)} تسجيل دفعة</button>
      ${list.length ? `<div class="list">${list.map(paymentRow).join('')}</div>` : `<div class="empty"><span class="big">✦</span>مفيش مدفوعات لسه</div>`}`;
  };

  PAGES.expenses = () => {
    const now = new Date();
    const list = expenses().slice().sort((a, b) => (KH.parseDate(b.date) || 0) - (KH.parseDate(a.date) || 0));
    const month = sum(inMonth(expenses(), now), 'amount');
    return `
      <div class="kpis" style="grid-template-columns:1fr 1fr">
        <div class="kpi"><span class="bar" style="background:var(--warning)"></span><span class="label">${KH.monthLabel(now)}</span><span class="value">${money(month)}</span></div>
        <div class="kpi"><span class="bar" style="background:var(--danger)"></span><span class="label">الإجمالي كله</span><span class="value">${money(sum(expenses(), 'amount'))}</span></div>
      </div>
      <button class="btn block" data-act="newExpense" style="margin-bottom:12px">${KH.icon('plus', 18)} مصروف جديد</button>
      ${list.length ? `<div class="list">${list.map(expenseRow).join('')}</div>` : `<div class="empty"><span class="big">✦</span>مفيش مصروفات لسه</div>`}`;
  };

  PAGES.reports = () => {
    const m = A.month;
    const pays = inMonth(payments(), m);
    const exps = inMonth(expenses(), m);
    const revenue = sum(pays, 'amount');
    const spend = sum(exps, 'amount');
    const net = revenue - spend;
    const byCat = {};
    exps.forEach((e) => { byCat[e.category || 'أخرى'] = (byCat[e.category || 'أخرى'] || 0) + (Number(e.amount) || 0); });
    const top = {};
    pays.forEach((p) => { top[p.customerId] = (top[p.customerId] || 0) + (Number(p.amount) || 0); });
    const topList = Object.keys(top).map((id) => [customerName(id), top[id]]).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxCat = Math.max(1, ...Object.values(byCat));
    return `
      <div class="card">
        <div class="sec-title">
          <h3>${KH.monthLabel(m)}</h3>
          <div style="display:flex;gap:6px">
            <button class="btn ghost sm" data-act="month" data-id="-1">السابق</button>
            <button class="btn ghost sm" data-act="month" data-id="1">التالي</button>
          </div>
        </div>
        <div class="grid3">
          <div class="kpi" style="box-shadow:none;background:var(--surface-alt)"><span class="label">إيراد</span><span class="value" style="color:var(--teal)">${money(revenue)}</span></div>
          <div class="kpi" style="box-shadow:none;background:var(--surface-alt)"><span class="label">مصروفات</span><span class="value" style="color:var(--warning)">${money(spend)}</span></div>
          <div class="kpi" style="box-shadow:none;background:var(--surface-alt)"><span class="label">صافي</span><span class="value" style="color:${net >= 0 ? 'var(--teal)' : 'var(--danger)'}">${money(net)}</span></div>
        </div>
      </div>
      <div class="card">
        <div class="sec-title"><h3>المصروفات بالفئة</h3></div>
        ${Object.keys(byCat).length ? Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
          <div style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;font-size:12.5px"><span>${esc(k)}</span><b>${money(v)}</b></div>
            <div class="progress" style="margin-top:5px"><i style="width:${Math.round((v / maxCat) * 100)}%;background:var(--warning)"></i></div>
          </div>`).join('') : `<div class="empty">مفيش مصروفات في الشهر ده</div>`}
      </div>
      <div class="card">
        <div class="sec-title"><h3>أفضل العملاء</h3><span class="sub">حسب المدفوع</span></div>
        ${topList.length ? `<div class="list">${topList.map(([n, v], i) => `
          <div class="item"><div class="avatar">${esc(KH.initial(n))}</div>
          <div class="main"><b>${esc(n)}</b><span>${i + 1} من الأكثر سداداً</span></div>
          <div class="end"><b>${money(v)}</b></div></div>`).join('')}</div>` : `<div class="empty">مفيش مدفوعات في الشهر ده</div>`}
      </div>`;
  };

  PAGES.more = () => {
    const db = store.data;
    const entries = [
      ['expenses', '↑', 'المصروفات', 'سجّل مصاريف المحل بالفئات', `${KH.num(expenses().length)}`],
      ['reports', '▤', 'التقارير', 'إيراد ومصروفات وصافي الشهر', KH.monthLabel(A.month)],
      ['settings', '⚙', 'الإعدادات', 'المزامنة والسيرفر والتثبيت', ''],
    ];
    return `
      <div class="card tight" style="background:var(--surface-alt);box-shadow:none">
        <div class="setting" style="border:0">
          <span class="k">المزامنة</span>
          <span class="v">${db.lastSyncAt ? 'آخر مزامنة ' + KH.timeAgo(db.lastSyncAt) : 'لسه ما زامنش'}</span>
        </div>
        <div class="setting" style="border:0;padding-top:0">
          <span class="k">${KH.num(customers().length)} عميلة · ${KH.num(orders().length)} أوردر</span>
          <span class="v">${db.outbox.length ? KH.num(db.outbox.length) + ' عملية مستنية الرفع' : 'كله مرفوع'}</span>
        </div>
      </div>
      <div class="list">
        ${entries.filter(([k]) => canOpen(k)).map(([k, ic, t, s, e]) => `
          <button class="item" data-act="tab" data-id="${k}">
            <div class="avatar">${ic}</div>
            <div class="main"><b>${t}</b><span>${s}</span></div>
            <div class="end"><span>${e}</span></div>
          </button>`).join('')}
      </div>`;
  };

  PAGES.settings = () => {
    const cfg = window.KHAREEDA_CONFIG || {};
    const db = store.data;
    const h = [];
    h.push(`<div class="card">
      <div class="sec-title"><h3>المزامنة</h3>${syncChip()}</div>
      <div class="setting"><span class="k">حالة الاتصال</span><span class="v">${KH.sync.lastError || (KH.sync.status === 'synced' ? 'تمام' : '—')}</span></div>
      <div class="setting"><span class="k">آخر مزامنة</span><span class="v" id="last-sync">${db.lastSyncAt ? KH.timeAgo(db.lastSyncAt) : 'لسه'}</span></div>
      <div class="setting"><span class="k">عمليات مستنية الرفع</span><span class="v">${KH.num(db.outbox.length)}</span></div>
      <div class="setting"><span class="k">آخر تسلسل من السيرفر</span><span class="v">${KH.num(db.seq)}</span></div>
      <div class="setting"><span class="k">الجهاز</span><span class="v">${esc(db.deviceId)}</span></div>
      <button class="btn block" data-act="syncNow" style="margin-top:10px">مزامنة الآن</button>
    </div>`);
    h.push(`<div class="card">
      <div class="sec-title"><h3>الإعدادات</h3></div>
      <div class="setting"><span class="k">السيرفر</span><span class="v url">${esc(cfg.serverUrl || '')}</span></div>
      <div class="setting"><span class="k">طريقة حساب إجمالي الأوردر</span><span class="v">${totalMode() === 'items' ? 'البنود + التفصيل' : totalMode() === 'itemsOnly' ? 'البنود بس' : 'قماش + تفصيل + إكسوار'}</span></div>
      <div class="setting"><span class="k">الإصدار</span><span class="v">${esc(cfg.appVersion || '1.0.0')}</span></div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn ghost sm" data-act="install">تثبيت على الشاشة الرئيسية</button>
      </div>
    </div>`);
    h.push(`<div class="card">
      <div class="sec-title"><h3>بيانات</h3></div>
      <div class="setting"><span class="k">عملاء</span><span class="v">${KH.num(customers().length)}</span></div>
      <div class="setting"><span class="k">أوردرات</span><span class="v">${KH.num(orders().length)}</span></div>
      <div class="setting"><span class="k">مدفوعات</span><span class="v">${KH.num(payments().length)}</span></div>
      <div class="setting"><span class="k">مصروفات</span><span class="v">${KH.num(expenses().length)}</span></div>
    </div>`);
    return h.join('');
  };

  // ── صفوف ──
  function customerRow(c) {
    const bal = balanceForCustomer(c.id);
    const n = orders().filter((o) => o.customerId === c.id && !isDelivered(o)).length;
    return `<button class="item" data-act="openCustomer" data-id="${esc(c.id)}">
      <div class="avatar">${esc(KH.initial(c.name))}</div>
      <div class="main"><b>${esc(c.name)}</b><span>${esc(c.phone || 'من غير رقم')}${n ? ` · ${KH.num(n)} أوردر شغال` : ''}</span></div>
      <div class="end"><b style="color:${bal > 0 ? 'var(--warning)' : 'var(--teal)'}">${money(bal)}</b><span>${bal > 0 ? 'عليها' : 'مسددة'}</span></div>
    </button>`;
  }

  function orderRow(o) {
    return `<button class="item" data-act="openOrder" data-id="${esc(o.id)}">
      <div class="avatar">${esc(KH.initial(customerName(o.customerId)))}</div>
      <div class="main"><b>${esc(customerName(o.customerId))}</b><span>${esc(o.code || '')} · ${esc(stageLabel(o.stage))}</span></div>
      <div class="end"><b>${KH.dueLabel(dueDate(o))}</b><span>${money(remainingForOrder(o))} باقي</span></div>
    </button>`;
  }

  function orderCard(o) {
    const paid = paidForOrder(o.id);
    const total = orderTotal(o);
    const rem = total - paid;
    const pct = Math.round((stageIndex(o.stage) / (STAGES.length - 1)) * 100);
    const late = isLate(o);
    return `<div class="order-card" data-act="openOrder" data-id="${esc(o.id)}">
      <div class="top">
        <div class="avatar">${esc(KH.initial(customerName(o.customerId)))}</div>
        <b>${esc(customerName(o.customerId))}</b>
        <span class="pill ${isDelivered(o) ? 'teal' : late ? 'danger' : 'plum'}">${esc(stageLabel(o.stage))}</span>
      </div>
      <div class="meta">
        <span>${esc(o.code || '')}</span>
        <span>${esc(KH.dateShort(dueDate(o)))}</span>
        ${isDelivered(o) ? '' : `<span style="color:${late ? 'var(--danger)' : 'var(--muted)'}">${KH.dueLabel(dueDate(o))}</span>`}
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="foot">
        <span style="font-size:12px;color:var(--muted)">مدفوع ${money(paid)} من ${money(total)}</span>
        <b style="color:${rem > 0 ? 'var(--warning)' : 'var(--teal)'}">${rem > 0 ? `باقي ${money(rem)}` : 'مسدد بالكامل'}</b>
      </div>
    </div>`;
  }

  function paymentRow(p) {
    return `<button class="item" data-act="openPayment" data-id="${esc(p.id)}">
      <div class="avatar" style="background:rgba(95,130,104,.12);color:var(--teal)">↓</div>
      <div class="main"><b>${esc(customerName(p.customerId))}</b><span>${esc(p.method || 'نقدي')} · ${esc(KH.dateShort(KH.parseDate(p.date)))}${p.note ? ' · ' + esc(p.note) : ''}</span></div>
      <div class="end"><b style="color:var(--teal)">${money(p.amount)}</b></div>
    </button>`;
  }

  function expenseRow(e) {
    return `<button class="item" data-act="openExpense" data-id="${esc(e.id)}">
      <div class="avatar" style="background:rgba(180,118,42,.12);color:var(--warning)">↑</div>
      <div class="main"><b>${esc(e.category || 'أخرى')}</b><span>${esc(KH.dateShort(KH.parseDate(e.date)))}${e.note ? ' · ' + esc(e.note) : ''}</span></div>
      <div class="end"><b style="color:var(--warning)">${money(e.amount)}</b></div>
    </button>`;
  }

  // ── الأفعال ──
  const ACTIONS = {
    tab: (id) => go(id),
    back: () => go('more'),
    retryFirst: async () => {
      await KH.sync.syncNow();
      render();
    },
    orderFilter: (id) => { A.orderFilter = id; render(); },
    month: (id) => {
      const d = new Date(A.month);
      d.setMonth(d.getMonth() + Number(id));
      A.month = d;
      render();
    },
    newCustomer: () => customerForm(null),
    openCustomer: (id) => customerDetail(id),
    newOrder: () => orderForm(null),
    openOrder: (id) => orderDetail(id),
    newPayment: () => paymentForm(null),
    openPayment: (id) => paymentForm(id),
    newExpense: () => canFinance() && expenseForm(null),
    openExpense: (id) => canFinance() && expenseForm(id),
    syncNow: async () => {
      KH.toast('بيزامن...');
      const ok = await KH.sync.syncNow();
      KH.toast(ok ? 'اتزامن' : 'المزامنة فشلت', !ok);
      render();
    },
    logout: async () => {
      if (store.data.outbox.length) {
        KH.toast('فيه تعديلات لسه مرفعتش. استنى المزامنة قبل الخروج.', true);
        return;
      }
      const revoked = await KH.sync.logout();
      store.reset();
      A.onSessionExpired();
      if (!revoked) KH.toast('خرجت من الجهاز ده، لكن السيرفر ما أكدش إلغاء الجلسة.', true);
    },
    install: () => {
      if (window.__deferredPrompt) {
        window.__deferredPrompt.prompt();
        window.__deferredPrompt = null;
        return;
      }
      // آيفون/سفاري مش بيبعت beforeinstallprompt — بنقول الخطوات بالظبط
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
      KH.toast(ios
        ? 'من سفاري: زر المشاركة ← «إضافة إلى الشاشة الرئيسية»'
        : 'من قائمة المتصفح (⋮) ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»');
    },
  };
  A.ACTIONS = ACTIONS;

  // ── نماذج ──
  function customerForm(id) {
    const c = id ? store.find('customers', id) : null;
    const m = (c && c.measurements) || {};
    const html = `
      <div class="field"><label>اسم العميلة</label><input class="input" id="f-name" value="${esc(c ? c.name : '')}" placeholder="مثال: هدى محمد"></div>
      <div class="grid2">
        <div class="field"><label>الموبايل</label><input class="input" id="f-phone" inputmode="tel" value="${esc(c ? c.phone : '')}"></div>
        <div class="field"><label>العنوان</label><input class="input" id="f-address" value="${esc(c ? c.address : '')}"></div>
      </div>
      <div class="field"><label>ملاحظات</label><textarea class="input" id="f-notes">${esc(c ? c.notes : '')}</textarea></div>
      <div class="sec-title" style="margin-top:6px"><h3>المقاسات</h3><span class="sub">اختياري</span></div>
      <div class="grid3">
        ${MEASUREMENTS.map(([k, l]) => `<div class="field" style="margin-bottom:8px"><label style="font-size:11px">${l}</label>
          <input class="input" data-m="${k}" inputmode="decimal" style="padding:9px 10px" value="${esc(m[k] != null ? m[k] : '')}"></div>`).join('')}
      </div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="btn block" id="f-save">حفظ</button>
        ${c ? `<button class="btn danger sm" id="f-del">حذف</button>` : ''}
      </div>`;
    KH.openSheet(c ? 'تعديل عميلة' : 'عميلة جديدة', html, (root) => {
      root.querySelector('#f-save').onclick = () => {
        const name = root.querySelector('#f-name').value.trim();
        if (!name) { KH.toast('اسم العميلة مطلوب', true); return; }
        const measurements = {};
        root.querySelectorAll('[data-m]').forEach((el) => {
          const v = parseFloat(el.value);
          if (!isNaN(v) && el.value !== '') measurements[el.dataset.m] = v;
        });
        const rec = Object.assign({}, c || {});
        rec.id = (c && c.id) || KH.uid('c');
        rec.name = name;
        rec.phone = root.querySelector('#f-phone').value.trim();
        rec.address = root.querySelector('#f-address').value.trim();
        rec.notes = root.querySelector('#f-notes').value.trim();
        rec.measurements = measurements;
        rec.history = (c && c.history) || [];
        rec.createdAt = (c && c.createdAt) || new Date().toISOString();
        if (c && JSON.stringify(c.measurements || {}) !== JSON.stringify(measurements)) {
          rec.history = [{
            date: new Date().toISOString(),
            values: c.measurements || {},
            note: 'نسخة مؤرشفة قبل التعديل',
          }].concat(rec.history);
        }
        store.upsert('customers', rec);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast(c ? 'اتعدلت' : 'اتضافت');
        render();
      };
      const del = root.querySelector('#f-del');
      if (del) del.onclick = () => {
        if (!confirm('حذف العميلة وكل أوردراتها ومدفوعاتها؟')) return;
        orders().filter((o) => o.customerId === c.id).forEach((o) => store.remove('orders', o.id));
        payments().filter((p) => p.customerId === c.id).forEach((p) => store.remove('payments', p.id));
        store.remove('customers', c.id);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتحذفت');
        render();
      };
    });
  }

  function customerDetail(id) {
    const c = store.find('customers', id);
    if (!c) return;
    const ords = orders().filter((o) => o.customerId === id);
    const pays = payments().filter((p) => p.customerId === id).sort((a, b) => (KH.parseDate(b.date) || 0) - (KH.parseDate(a.date) || 0));
    const ms = Object.entries(c.measurements || {});
    const labelOf = (k) => (MEASUREMENTS.find((x) => x[0] === k) || [k, k])[1];
    const html = `
      <div class="card tight" style="box-shadow:none;background:var(--surface-alt)">
        <div class="setting"><span class="k">الموبايل</span><span class="v">${esc(c.phone || '—')}</span></div>
        <div class="setting"><span class="k">العنوان</span><span class="v">${esc(c.address || '—')}</span></div>
        <div class="setting"><span class="k">الرصيد</span><span class="v" style="color:var(--warning);font-weight:800">${money(balanceForCustomer(id))}</span></div>
      </div>
      ${ms.length ? `<div class="sec-title" style="margin-top:14px"><h3>المقاسات</h3><span class="sub">${KH.num(ms.length)} نقطة</span></div>
      <div class="grid3">${ms.map(([k, v]) => `<div class="kpi" style="box-shadow:none;background:var(--surface-alt);padding:8px 10px">
        <span class="label" style="font-size:10.5px">${esc(labelOf(k))}</span><span class="value" style="font-size:15px">${KH.num2(v)}</span></div>`).join('')}</div>` : ''}
      <div class="sec-title" style="margin-top:14px"><h3>الأوردرات</h3><span class="sub">${KH.num(ords.length)}</span></div>
      ${ords.length ? `<div class="list">${ords.map(orderRow).join('')}</div>` : '<div class="empty">مفيش أوردرات</div>'}
      <div class="sec-title" style="margin-top:14px"><h3>المدفوعات</h3><span class="sub">${KH.num(pays.length)}</span></div>
      ${pays.length ? `<div class="list">${pays.map(paymentRow).join('')}</div>` : '<div class="empty">مفيش مدفوعات</div>'}
      <div style="display:flex;gap:8px;margin-top:16px">
        <button class="btn block" id="d-neworder">أوردر جديد</button>
        <button class="btn ghost" id="d-edit">تعديل</button>
      </div>`;
    KH.openSheet(c.name, html, (root) => {
      root.querySelector('#d-edit').onclick = () => customerForm(c.id);
      root.querySelector('#d-neworder').onclick = () => orderForm(null, c.id);
    });
  }

  function orderForm(id, presetCustomer) {
    const o = id ? store.find('orders', id) : null;
    const custs = customers();
    const opts = custs.map((c) => `<option value="${esc(c.id)}" ${((o && o.customerId) || presetCustomer) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
    const items = (o && o.items) || [];
    const html = `
      <div class="field"><label>العميلة</label>
        <select class="input" id="o-cust"><option value="">— اختاري —</option>${opts}</select>
        <div class="hint-line">مش لاقيها؟ اقفلي الشيت وسجّلي عميلة جديدة الأول.</div>
      </div>
      <div class="grid2">
        <div class="field"><label>كود الأوردر</label><input class="input" id="o-code" value="${esc(o ? o.code : '')}" placeholder="تلقائي"></div>
        <div class="field"><label>ميعاد التسليم</label><input class="input" type="date" id="o-due" value="${esc(o && o.dueDate ? String(o.dueDate).slice(0, 10) : KH.todayISO())}"></div>
      </div>
      <div class="sec-title"><h3>التفاصيل</h3></div>
      <div class="field"><label>القطعة / الوصف</label><input class="input" id="o-item" placeholder="فستان سواريه، جيبة، طقم..." value="${esc(items[0] ? items[0].description : '')}"></div>
      <div class="grid3">
        <div class="field"><label>سعر القماش</label><input class="input" inputmode="decimal" id="o-fabricp" value="${esc(o ? (o.fabricPrice || '') : '')}"></div>
        <div class="field"><label>سعر التفصيل</label><input class="input" inputmode="decimal" id="o-tailorp" value="${esc(o ? (o.tailoringPrice || '') : '')}"></div>
        <div class="field"><label>إكسسوار</label><input class="input" inputmode="decimal" id="o-accp" value="${esc(o ? (o.accessoriesPrice || '') : '')}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>القماش</label><input class="input" id="o-fabric" value="${esc(o ? o.fabric : '')}" placeholder="نوع القماش"></div>
        <div class="field"><label>اللون</label><input class="input" id="o-color" value="${esc(o ? o.colorName : '')}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>خصم</label><input class="input" inputmode="decimal" id="o-disc" value="${esc(o ? (o.discount || '') : '')}"></div>
        <div class="field"><label>عربون (اختياري)</label><input class="input" inputmode="decimal" id="o-deposit" value=""></div>
      </div>
      <div class="field"><label>ملاحظات</label><textarea class="input" id="o-notes">${esc(o ? o.notes : '')}</textarea></div>
      <div style="display:flex;gap:8px">
        <button class="btn block" id="o-save">حفظ الأوردر</button>
        ${o ? `<button class="btn danger sm" id="o-del">حذف</button>` : ''}
      </div>`;
    KH.openSheet(o ? 'تعديل أوردر' : 'أوردر جديد', html, (root) => {
      root.querySelector('#o-save').onclick = () => {
        const customerId = root.querySelector('#o-cust').value;
        if (!customerId) { KH.toast('اختاري العميلة الأول', true); return; }
        const val = (sel) => { const v = parseFloat(root.querySelector(sel).value); return isNaN(v) ? 0 : v; };
        const rec = Object.assign({}, o || {});
        rec.id = (o && o.id) || KH.uid('o');
        rec.customerId = customerId;
        rec.code = root.querySelector('#o-code').value.trim() || (o && o.code) || '#' + String(orders().length + 1).padStart(3, '0');
        rec.dueDate = new Date(root.querySelector('#o-due').value + 'T12:00:00').toISOString();
        const desc = root.querySelector('#o-item').value.trim();
        rec.items = desc ? [{ description: desc, qty: 1, price: 0 }] : [];
        rec.fabricPrice = val('#o-fabricp');
        rec.tailoringPrice = val('#o-tailorp');
        rec.accessoriesPrice = val('#o-accp');
        rec.fabric = root.querySelector('#o-fabric').value.trim();
        rec.colorName = root.querySelector('#o-color').value.trim();
        rec.discount = val('#o-disc');
        rec.notes = root.querySelector('#o-notes').value.trim();
        rec.stage = (o && o.stage) || 'received';
        rec.stageLog = (o && o.stageLog) || [{ stage: rec.stage, at: new Date().toISOString(), by: 'web' }];
        rec.createdAt = (o && o.createdAt) || new Date().toISOString();
        rec.deliveredAt = (o && o.deliveredAt) || null;
        rec.colorValue = (o && o.colorValue) || 0xFFB9785A;
        rec.fabricSource = (o && o.fabricSource) || 'shop';
        rec.meters = (o && o.meters) || 0;
        rec.adjustments = (o && o.adjustments) || [];
        rec.fabricCost = (o && o.fabricCost) || 0;
        rec.makingCost = (o && o.makingCost) || 0;
        rec.images = (o && o.images) || [];
        rec.fittingDate = (o && o.fittingDate) || null;
        store.upsert('orders', rec);
        const dep = val('#o-deposit');
        if (!o && dep > 0) {
          store.upsert('payments', {
            id: KH.uid('p'), customerId, orderId: rec.id, amount: dep,
            date: new Date().toISOString(), method: 'نقدي', note: 'عربون',
          });
        }
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast(o ? 'اتعدل' : 'اتسجل');
        render();
      };
      const del = root.querySelector('#o-del');
      if (del) del.onclick = () => {
        if (!confirm('حذف الأوردر؟')) return;
        store.remove('orders', o.id);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتحذف');
        render();
      };
    });
  }

  function orderDetail(id) {
    const o = store.find('orders', id);
    if (!o) return;
    const idx = stageIndex(o.stage);
    const paid = paidForOrder(o.id);
    const total = orderTotal(o);
    const rem = total - paid;
    const pays = payments().filter((p) => p.orderId === o.id).sort((a, b) => (KH.parseDate(b.date) || 0) - (KH.parseDate(a.date) || 0));
    const next = STAGES[idx + 1];
    const html = `
      <div class="card tight" style="box-shadow:none;background:var(--surface-alt)">
        <div class="setting"><span class="k">العميلة</span><span class="v">${esc(customerName(o.customerId))}</span></div>
        <div class="setting"><span class="k">المرحلة</span><span class="v" style="color:var(--plum);font-weight:800">${esc(stageLabel(o.stage))}</span></div>
        <div class="setting"><span class="k">التسليم</span><span class="v">${esc(KH.dateFull(dueDate(o)))} · ${esc(KH.dueLabel(dueDate(o)))}</span></div>
        <div class="setting"><span class="k">الإجمالي</span><span class="v">${money(total)}</span></div>
        <div class="setting"><span class="k">مدفوع</span><span class="v" style="color:var(--teal)">${money(paid)}</span></div>
        <div class="setting"><span class="k">باقي</span><span class="v" style="color:${rem > 0 ? 'var(--warning)' : 'var(--teal)'};font-weight:800">${money(rem)}</span></div>
      </div>
      <div class="steps">${STAGES.map((s, i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'now' : ''}"></div>`).join('')}</div>
      <div class="stage-line">دلوقتي: <b>${esc(stageLabel(o.stage))}</b>${next ? ` · الجاي: ${esc(next.label)}` : ''}</div>
      ${next ? `<button class="btn block" id="od-next" style="margin-top:10px">نقل للمرحلة: ${esc(next.label)}</button>` : ''}
      ${o.fabric || o.colorName ? `<div class="setting" style="margin-top:8px"><span class="k">القماش</span><span class="v">${esc([o.fabric, o.colorName].filter(Boolean).join(' — '))}</span></div>` : ''}
      ${o.notes ? `<div class="setting"><span class="k">ملاحظات</span><span class="v">${esc(o.notes)}</span></div>` : ''}
      <div class="sec-title" style="margin-top:14px"><h3>المدفوعات</h3><span class="sub">${KH.num(pays.length)}</span></div>
      ${pays.length ? `<div class="list">${pays.map(paymentRow).join('')}</div>` : '<div class="empty">مفيش مدفوعات على الأوردر</div>'}
      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn block" id="od-pay">تسجيل دفعة</button>
        <button class="btn ghost" id="od-edit">تعديل</button>
      </div>`;
    KH.openSheet(`${o.code || 'أوردر'} — ${customerName(o.customerId)}`, html, (root) => {
      const nb = root.querySelector('#od-next');
      if (nb) nb.onclick = () => {
        const rec = Object.assign({}, o);
        rec.stage = next.key;
        rec.stageLog = (o.stageLog || []).concat([{ stage: next.key, at: new Date().toISOString(), by: 'web' }]);
        if (next.key === 'delivered') rec.deliveredAt = new Date().toISOString();
        store.upsert('orders', rec);
        store.save();
        KH.sync.touch();
        KH.toast('اتنقل لـ' + next.label);
        KH.closeSheet();
        orderDetail(id);
        render();
      };
      root.querySelector('#od-pay').onclick = () => paymentForm(null, { customerId: o.customerId, orderId: o.id, amount: rem > 0 ? rem : 0 });
      root.querySelector('#od-edit').onclick = () => orderForm(o.id);
    });
  }

  function paymentForm(id, preset) {
    const p = id ? store.find('payments', id) : null;
    const pre = preset || {};
    const custs = customers();
    const custId = (p && p.customerId) || pre.customerId || '';
    const orderOpts = orders().filter((o) => !custId || o.customerId === custId)
      .map((o) => `<option value="${esc(o.id)}" ${((p && p.orderId) || pre.orderId) === o.id ? 'selected' : ''}>${esc(o.code || 'أوردر')} — ${esc(customerName(o.customerId))} (باقي ${money(remainingForOrder(o))})</option>`).join('');
    const html = `
      <div class="field"><label>العميلة</label>
        <select class="input" id="p-cust"><option value="">— اختاري —</option>
          ${custs.map((c) => `<option value="${esc(c.id)}" ${custId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>على أوردر (اختياري)</label>
        <select class="input" id="p-order"><option value="">— دفعة عامة —</option>${orderOpts}</select>
      </div>
      <div class="grid2">
        <div class="field"><label>المبلغ</label><input class="input" id="p-amount" inputmode="decimal" value="${esc(p ? p.amount : (pre.amount || ''))}"></div>
        <div class="field"><label>التاريخ</label><input class="input" type="date" id="p-date" value="${esc(p && p.date ? String(p.date).slice(0, 10) : KH.todayISO())}"></div>
      </div>
      <div class="field"><label>طريقة الدفع</label>
        <select class="input" id="p-method">${PAY_METHODS.map((m) => `<option ${((p && p.method) || 'نقدي') === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      </div>
      <div class="field"><label>ملاحظة</label><input class="input" id="p-note" value="${esc(p ? p.note : '')}"></div>
      <div style="display:flex;gap:8px">
        <button class="btn block" id="p-save">حفظ</button>
        ${p ? `<button class="btn danger sm" id="p-del">حذف</button>` : ''}
      </div>`;
    KH.openSheet(p ? 'تعديل دفعة' : 'تسجيل دفعة', html, (root) => {
      const sel = root.querySelector('#p-cust');
      sel.onchange = () => {
        const cid = sel.value;
        const opts = orders().filter((o) => o.customerId === cid)
          .map((o) => `<option value="${esc(o.id)}">${esc(o.code || 'أوردر')} (باقي ${money(remainingForOrder(o))})</option>`).join('');
        root.querySelector('#p-order').innerHTML = `<option value="">— دفعة عامة —</option>${opts}`;
      };
      root.querySelector('#p-save').onclick = () => {
        const customerId = root.querySelector('#p-cust').value;
        const amount = parseFloat(root.querySelector('#p-amount').value);
        if (!customerId) { KH.toast('اختاري العميلة', true); return; }
        if (!amount || amount <= 0) { KH.toast('اكتبي مبلغ صحيح', true); return; }
        const rec = Object.assign({}, p || {});
        rec.id = (p && p.id) || KH.uid('p');
        rec.customerId = customerId;
        const oid = root.querySelector('#p-order').value;
        rec.orderId = oid || null;
        rec.amount = amount;
        rec.date = new Date(root.querySelector('#p-date').value + 'T12:00:00').toISOString();
        rec.method = root.querySelector('#p-method').value;
        rec.note = root.querySelector('#p-note').value.trim();
        store.upsert('payments', rec);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتسجلت');
        render();
      };
      const del = root.querySelector('#p-del');
      if (del) del.onclick = () => {
        if (!confirm('حذف الدفعة؟')) return;
        store.remove('payments', p.id);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتحذفت');
        render();
      };
    });
  }

  function expenseForm(id) {
    const e = id ? store.find('expenses', id) : null;
    const html = `
      <div class="field"><label>الفئة</label>
        <select class="input" id="e-cat">${EXPENSE_CATS.map((c) => `<option ${((e && e.category) || 'أخرى') === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
      </div>
      <div class="grid2">
        <div class="field"><label>المبلغ</label><input class="input" id="e-amount" inputmode="decimal" value="${esc(e ? e.amount : '')}"></div>
        <div class="field"><label>التاريخ</label><input class="input" type="date" id="e-date" value="${esc(e && e.date ? String(e.date).slice(0, 10) : KH.todayISO())}"></div>
      </div>
      <div class="field"><label>ملاحظة</label><input class="input" id="e-note" value="${esc(e ? e.note : '')}"></div>
      <div style="display:flex;gap:8px">
        <button class="btn block" id="e-save">حفظ</button>
        ${e ? `<button class="btn danger sm" id="e-del">حذف</button>` : ''}
      </div>`;
    KH.openSheet(e ? 'تعديل مصروف' : 'مصروف جديد', html, (root) => {
      root.querySelector('#e-save').onclick = () => {
        const amount = parseFloat(root.querySelector('#e-amount').value);
        if (!amount || amount <= 0) { KH.toast('اكتب مبلغ صحيح', true); return; }
        const rec = Object.assign({}, e || {});
        rec.id = (e && e.id) || KH.uid('e');
        rec.category = root.querySelector('#e-cat').value;
        rec.amount = amount;
        rec.date = new Date(root.querySelector('#e-date').value + 'T12:00:00').toISOString();
        rec.note = root.querySelector('#e-note').value.trim();
        store.upsert('expenses', rec);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتسجل');
        render();
      };
      const del = root.querySelector('#e-del');
      if (del) del.onclick = () => {
        if (!confirm('حذف المصروف؟')) return;
        store.remove('expenses', e.id);
        store.save();
        KH.sync.touch();
        KH.closeSheet();
        KH.toast('اتحذف');
        render();
      };
    });
  }

  // بحث العملاء (live)
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'search') {
      A.search = e.target.value;
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      const el = document.getElementById('search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
  });

  // ── الإقلاع ──
  KH.boot = async function boot() {
    // عنوان السيرفر من 2-config.json (مكان واحد) قبل أي رسم
    try {
      const res = await fetch('2-config.json', { cache: 'no-store' });
      if (res.ok) Object.assign(window.KHAREEDA_CONFIG, await res.json());
    } catch (e) {}
    store.lock();
    const splash = document.getElementById('splash');
    const app = document.getElementById('app');
    app.hidden = false;
    A.restoring = 'busy';
    render();
    setTimeout(() => {
      if (splash) { splash.style.opacity = '0'; setTimeout(() => splash.remove(), 350); }
    }, 260);

    // تثبيت التطبيق
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      window.__deferredPrompt = e;
    });
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('20-sw.js', { scope: './' }); } catch (e) {}
    }

    KH.sync.onChange(() => {
      const chip = document.getElementById('sync-chip');
      if (chip) {
        const s = KH.sync.status;
        const map = { synced: ['ok', 'متزامن'], pending: ['busy', 'بيرفع'], syncing: ['busy', 'بيزامن'], offline: ['err', 'أوفلاين'], off: ['', 'مش مربوط'] };
        const [cls, text] = map[s] || map.off;
        chip.className = 'sync-chip ' + cls;
        chip.innerHTML = `<span class="dot"></span>${text}`;
      }
      const ls = document.getElementById('last-sync');
      if (ls) ls.textContent = store.data.lastSyncAt ? KH.timeAgo(store.data.lastSyncAt) : 'لسه';
    });

    await restoreSession();
  };

  document.addEventListener('DOMContentLoaded', () => { KH.boot(); });
})();
