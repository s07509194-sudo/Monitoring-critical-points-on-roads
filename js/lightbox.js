// عارض صور داخل اللوحة مع مساحة تمرير حقيقية للصورة المكبّرة.
// التمرير العادي يحرك الصورة، Ctrl+عجلة للتكبير، والأزرار أو + و− للتحكم بالحجم.
// السحب بالماوس يحرك الصورة المكبّرة، واللمس يستخدم التمرير الطبيعي والقرص بإصبعين.
const MIN = 0.5, MAX = 8;
let downTarget = null, root = null, el = {};
let st = { urls: [], i: 0, s: 1, baseW: 0, baseH: 0 }, opener = null, drag = null, moved = false, pinch = null;
const pointers = new Map();
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function build() {
  root = document.createElement('div');
  root.id = 'imgBox'; root.className = 'imgbox'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'عارض الصور');
  root.innerHTML = `
    <div class="ib-bar">
      <div class="ib-title"><b></b><span class="ib-count"></span></div>
      <div class="ib-tools">
        <button type="button" data-a="in" title="تكبير (+)" aria-label="تكبير">＋</button>
        <span class="ib-zoom" aria-live="polite">100%</span>
        <button type="button" data-a="out" title="تصغير (−)" aria-label="تصغير">－</button>
        <button type="button" data-a="reset" title="الحجم الملائم (0)" aria-label="إعادة ضبط العرض">⟲</button>
      </div>
      <button type="button" class="ib-close" data-a="close" title="إغلاق (Esc)" aria-label="إغلاق">✕</button>
    </div>
    <div class="ib-viewport">
      <div class="ib-stage" tabindex="0" role="region" aria-label="الصورة؛ استخدم شريط التمرير أو الأسهم للتنقل" title="عجلة الماوس للتمرير، Ctrl مع العجلة للتكبير، واسحب شريط التمرير لتحريك الصورة">
        <div class="ib-canvas"><img class="ib-img" alt="صورة البلاغ" draggable="false" referrerpolicy="no-referrer"></div>
      </div>
      <div class="ib-msg" hidden></div>
      <div class="ib-spin" hidden></div>
    </div>
    <button type="button" class="ib-nav ib-next" data-a="next" title="التالية" aria-label="الصورة التالية">‹</button>
    <button type="button" class="ib-nav ib-prev" data-a="prev" title="السابقة" aria-label="الصورة السابقة">›</button>`;
  document.body.appendChild(root);
  el = {
    title: root.querySelector('.ib-title b'), count: root.querySelector('.ib-count'), zoom: root.querySelector('.ib-zoom'),
    viewport: root.querySelector('.ib-viewport'), stage: root.querySelector('.ib-stage'), canvas: root.querySelector('.ib-canvas'),
    img: root.querySelector('.ib-img'), msg: root.querySelector('.ib-msg'), spin: root.querySelector('.ib-spin'),
    next: root.querySelector('.ib-next'), prev: root.querySelector('.ib-prev')
  };

  root.addEventListener('click', e => {
    const button = e.target.closest('[data-a]');
    if (!button) return;
    const actions = {
      in: () => zoomBy(1.25), out: () => zoomBy(1 / 1.25), reset: resetView,
      close: closeLightbox, next: () => go(1), prev: () => go(-1)
    };
    actions[button.dataset.a]?.();
  });

  // العجلة العادية تمرر داخل الصورة؛ Ctrl/⌘ مع العجلة يكبّر عند موضع المؤشر.
  el.stage.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY || e.deltaX;
    zoomAt(e.clientX, e.clientY, delta < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  el.img.addEventListener('dblclick', e => {
    e.preventDefault();
    if (st.s > 1.05) resetView();
    else zoomAt(e.clientX, e.clientY, 2.5 / st.s);
  });

  // سحب الصورة بالماوس بعد تكبيرها؛ شريط التمرير واللمس يظلان تحت تحكم المتصفح الطبيعي.
  el.stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointers.size === 0) { downTarget = e.target; moved = false; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, type: e.pointerType });

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      drag = null; el.stage.classList.remove('dragging');
      for (const id of pointers.keys()) { try { el.stage.setPointerCapture(id); } catch (_) {} }
      return;
    }

    if (e.pointerType === 'mouse' && st.s > 1.001 && e.target === el.img) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.stage.scrollLeft, top: el.stage.scrollTop };
      try { el.stage.setPointerCapture(e.pointerId); } catch (_) {}
      el.stage.classList.add('dragging');
    }
  });
  el.stage.addEventListener('pointermove', e => {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    point.x = e.clientX; point.y = e.clientY;

    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const factor = distance / (pinch.distance || distance);
      if (Math.abs(factor - 1) > 0.003) {
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, factor);
        pinch.distance = distance; moved = true;
      }
      return;
    }

    if (point.type === 'touch' && Math.hypot(point.x - point.startX, point.y - point.startY) > 3) moved = true;
    if (!drag || drag.id !== e.pointerId) return;
    const rect = el.stage.getBoundingClientRect();
    const scaleX = el.stage.clientWidth / (rect.width || 1), scaleY = el.stage.clientHeight / (rect.height || 1);
    const dx = (e.clientX - drag.x) * scaleX, dy = (e.clientY - drag.y) * scaleY;
    if (Math.abs(dx) + Math.abs(dy) > 3) { moved = true; e.preventDefault(); }
    el.stage.scrollLeft = drag.left - dx;
    el.stage.scrollTop = drag.top - dy;
  });
  el.stage.addEventListener('pointerup', finishPointer);
  el.stage.addEventListener('pointercancel', cancelPointer);

  // لوحة المفاتيح: Esc يغلق العارض فقط، والأسهم لأعلى/أسفل تمرر الصورة.
  window.addEventListener('keydown', onKey, true);
}

function finishPointer(e) {
  const isBackdrop = downTarget === el.canvas && !moved && pointers.size === 1;
  pointers.delete(e.pointerId);
  if (drag?.id === e.pointerId) { drag = null; el.stage.classList.remove('dragging'); }
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) {
    drag = null; pinch = null; downTarget = null; el.stage.classList.remove('dragging');
    if (isBackdrop) closeLightbox();
  }
}
function cancelPointer(e) {
  pointers.delete(e.pointerId);
  moved = true; drag = null; pinch = null;
  el.stage.classList.remove('dragging');
  if (pointers.size === 0) downTarget = null;
}
function onKey(e) {
  if (!root || root.hidden) return;
  const k = e.key;
  if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeLightbox(); return; }
  if (k === '+' || k === '=') { e.preventDefault(); zoomBy(1.25); }
  else if (k === '-' || k === '_') { e.preventDefault(); zoomBy(1 / 1.25); }
  else if (k === '0') { e.preventDefault(); resetView(); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault(); el.stage.scrollBy({ top: k === 'ArrowDown' ? 80 : -80, behavior: 'smooth' });
  }
  else if (k === 'ArrowLeft') { e.preventDefault(); go(1); } // الاتجاه عربي: اليسار = التالية
  else if (k === 'ArrowRight') { e.preventDefault(); go(-1); }
  else if (k === 'Tab') { // إبقاء التركيز داخل العارض
    const f = [...root.querySelectorAll('button:not([hidden]),a[href],.ib-stage[tabindex]')]
      .filter(b => b.offsetParent !== null || b === document.activeElement);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i < 0 || i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[n].focus();
  }
}

function apply() {
  const viewW = el.stage.clientWidth || 1, viewH = el.stage.clientHeight || 1;
  const width = Math.max(1, st.baseW * st.s), height = Math.max(1, st.baseH * st.s);
  el.img.style.width = `${width}px`; el.img.style.height = `${height}px`;
  el.canvas.style.width = `${Math.max(viewW, width)}px`;
  el.canvas.style.height = `${Math.max(viewH, height)}px`;
  el.zoom.textContent = Math.round(st.s * 100) + '%';
  el.stage.classList.toggle('zoomed', st.s > 1.001);
}
function fitImage() {
  const naturalW = el.img.naturalWidth, naturalH = el.img.naturalHeight;
  if (!naturalW || !naturalH) return;
  const fit = Math.min(1, Math.max(1, el.stage.clientWidth - 24) / naturalW, Math.max(1, el.stage.clientHeight - 24) / naturalH);
  st.baseW = naturalW * fit; st.baseH = naturalH * fit; st.s = 1;
  apply(); el.stage.scrollLeft = 0; el.stage.scrollTop = 0;
}
function zoomAt(cx, cy, factor) {
  if (!st.baseW || !st.baseH) return;
  const rect = el.stage.getBoundingClientRect();
  const localX = clamp((cx - rect.left) * el.stage.clientWidth / (rect.width || 1), 0, el.stage.clientWidth);
  const localY = clamp((cy - rect.top) * el.stage.clientHeight / (rect.height || 1), 0, el.stage.clientHeight);
  const beforeW = st.baseW * st.s, beforeH = st.baseH * st.s;
  const beforeCanvasW = Math.max(el.stage.clientWidth, beforeW), beforeCanvasH = Math.max(el.stage.clientHeight, beforeH);
  const imageLeft = (beforeCanvasW - beforeW) / 2, imageTop = (beforeCanvasH - beforeH) / 2;
  const anchorX = clamp((el.stage.scrollLeft + localX - imageLeft) / beforeW);
  const anchorY = clamp((el.stage.scrollTop + localY - imageTop) / beforeH);
  let next = clamp(st.s * factor, MIN, MAX);
  if (Math.abs(next - 1) < 0.001) next = 1;
  st.s = next; apply();
  const afterW = st.baseW * st.s, afterH = st.baseH * st.s;
  const afterCanvasW = Math.max(el.stage.clientWidth, afterW), afterCanvasH = Math.max(el.stage.clientHeight, afterH);
  const nextLeft = (afterCanvasW - afterW) / 2, nextTop = (afterCanvasH - afterH) / 2;
  el.stage.scrollLeft = Math.max(0, nextLeft + anchorX * afterW - localX);
  el.stage.scrollTop = Math.max(0, nextTop + anchorY * afterH - localY);
}
function zoomBy(factor) {
  const rect = el.stage.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
}
function resetView() {
  st.s = 1; apply();
  el.stage.scrollLeft = 0; el.stage.scrollTop = 0;
}
function show(i) {
  st.i = i; resetView();
  const url = st.urls[i];
  el.count.textContent = st.urls.length > 1 ? `(${i + 1} من ${st.urls.length})` : '';
  el.next.hidden = el.prev.hidden = st.urls.length < 2;
  el.msg.hidden = true; el.img.style.visibility = 'hidden'; el.spin.hidden = false;
  el.img.onload = () => { el.spin.hidden = true; fitImage(); el.img.style.visibility = 'visible'; };
  el.img.onerror = () => {
    el.spin.hidden = true; el.msg.hidden = false;
    el.msg.innerHTML = '<b>تعذّر تحميل الصورة داخل اللوحة</b><span>قد تحتاج الصورة إلى اتصال بشبكة الأمانة أو تسجيل دخول.</span>';
    const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'فتح الصورة في تبويب جديد';
    el.msg.appendChild(link);
  };
  el.img.src = url;
}
function go(direction) {
  if (st.urls.length < 2) return;
  show((st.i + direction + st.urls.length) % st.urls.length);
}
export function openLightbox(urls, index = 0, title = 'صورة البلاغ') {
  if (!urls || !urls.length) return;
  if (!root) build();
  opener = document.activeElement;
  st.urls = urls; el.title.textContent = title; root.hidden = false;
  document.body.classList.add('imgbox-open');
  show(Math.min(Math.max(index, 0), urls.length - 1));
  root.querySelector('.ib-close').focus();
}
export function closeLightbox() {
  if (!root || root.hidden) return;
  root.hidden = true; el.img.removeAttribute('src'); pointers.clear(); drag = null; pinch = null; downTarget = null;
  document.body.classList.remove('imgbox-open');
  if (opener && opener.isConnected && opener.focus) try { opener.focus({ preventScroll: true }); } catch (_) {}
  opener = null;
}
