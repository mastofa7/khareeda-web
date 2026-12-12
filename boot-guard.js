/* خريدة — حارس الإقلاع: لو التطبيق وقع أو وقف على شاشة البداية، بيظهر رسالة بدل ما يفضل معلّق. */
(function () {
  var shown = false, ready = false;
  var started = Date.now();
  function byId(id) { return document.getElementById(id); }
  function hardReload() { location.reload(); }
  function show(detail) {
    if (shown || ready) return;
    shown = true;
    var splash = byId('splash');
    if (splash) splash.style.display = 'none';
    var old = byId('boot-error');
    if (old) old.parentNode.removeChild(old);
    var box = document.createElement('div');
    box.id = 'boot-error';
    box.setAttribute('dir', 'rtl');
    box.style.cssText = 'position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:22px;background:#FAF5F1;font-family:inherit';
    box.innerHTML = '<div style="max-width:420px;width:100%;background:#fff;border-radius:18px;padding:22px;box-shadow:0 10px 30px rgba(0,0,0,.08);text-align:center">' +
      '<h2 style="margin:0 0 10px;font-size:19px;color:#9C4B5F">الصفحة مش قادرة تفتح</h2>' +
      '<p style="margin:0 0 12px;font-size:14px;line-height:1.7;color:#5b4a4f">حصل خطأ قبل ما التطبيق يبدأ. اضغط تحديث، ولو المشكلة فضلت ابعت الرسالة اللي تحت للمبرمج.</p>' +
      '<p id="boot-detail" dir="auto" style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#8a7580;word-break:break-word"></p>' +
      '<button type="button" id="boot-reload" style="width:100%;padding:13px;border:0;border-radius:12px;background:#9C4B5F;color:#fff;font-size:15px;font-weight:700">تحديث الصفحة</button>' +
      '</div>';
    (document.body || document.documentElement).appendChild(box);
    var d = byId('boot-detail');
    if (d) d.textContent = detail ? detail : 'خطأ غير معروف';
    var b = byId('boot-reload');
    if (b) b.onclick = hardReload;
  }
  window.addEventListener('error', function (e) {
    var msg = e && (e.message || (e.error && e.error.message));
    if (e && e.target && e.target !== window) {
      if (e.target.tagName !== 'SCRIPT') return;
      msg = 'الملف ' + (e.target.src || '').split('/').pop() + ' مش بيتحمّل';
    }
    show(msg ? 'خطأ: ' + msg : 'خطأ في تحميل الصفحة');
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    show('خطأ: ' + ((r && (r.message || r)) || 'غير معروف'));
  });
  var timer = setInterval(function () {
    var app = byId('app');
    if (app && app.hidden === false) { ready = true; clearInterval(timer); return; }
    if (Date.now() - started > 12000) { clearInterval(timer); show('الصفحة واقفة على شاشة البداية من غير ما تفتح.'); }
  }, 500);
})();
