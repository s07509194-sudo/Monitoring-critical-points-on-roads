const API_BASE = (window.CRITICAL_API_BASE || '').replace(/\/$/, '');
const form = document.querySelector('#monitorForm');
const latInput = document.querySelector('#lat');
const lngInput = document.querySelector('#lng');
const statusEl = document.querySelector('#locationStatus');
const messageEl = document.querySelector('#formMessage');
const submitBtn = document.querySelector('#submitBtn');
const map = L.map('monitorMap', { zoomControl: true }).setView([24.47, 39.60], 11);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri World Imagery' }).addTo(map);
let marker;
const phaseNames = { before: 'قبل الحالة', during: 'أثناء الحالة', after: 'بعد الحالة' };
const photosByPhase = { before: [], during: [], after: [] };

function setPoint(lat, lng) {
  latInput.value = Number(lat).toFixed(6);
  lngInput.value = Number(lng).toFixed(6);
  if (marker) marker.setLatLng([lat, lng]);
  else marker = L.marker([lat, lng], { draggable: true }).addTo(map);
  marker.off('dragend').on('dragend', () => { const p = marker.getLatLng(); setPoint(p.lat, p.lng); });
  statusEl.textContent = `تم تحديد الموقع، ${Number(lat).toFixed(5)}، ${Number(lng).toFixed(5)}`;
}
map.on('click', (event) => setPoint(event.latlng.lat, event.latlng.lng));
['lat', 'lng'].forEach((id) => document.querySelector(`#${id}`).addEventListener('change', () => {
  const lat = Number(latInput.value), lng = Number(lngInput.value);
  if (Number.isFinite(lat) && Number.isFinite(lng)) { setPoint(lat, lng); map.setView([lat, lng], Math.max(map.getZoom(), 15)); }
}));
document.querySelector('#locateBtn').addEventListener('click', () => {
  if (!navigator.geolocation) { statusEl.textContent = 'المتصفح لا يدعم تحديد الموقع'; return; }
  statusEl.textContent = 'جارٍ تحديد موقعك…';
  navigator.geolocation.getCurrentPosition((pos) => { setPoint(pos.coords.latitude, pos.coords.longitude); map.setView([pos.coords.latitude, pos.coords.longitude], 16); }, () => { statusEl.textContent = 'تعذر الوصول إلى الموقع، حدد النقطة من الخريطة'; }, { enableHighAccuracy: true, timeout: 10000 });
});

function currentCoordinates() {
  const lat = Number(latInput.value), lng = Number(lngInput.value);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) } : { lat: null, lng: null };
}
function readFile(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
}
function renderPhase(phase) {
  const preview = document.querySelector(`[data-preview="${phase}"]`);
  preview.innerHTML = photosByPhase[phase].map((item, i) => `<figure><img src="${item.src}" alt="${phaseNames[phase]} ${i + 1}"><figcaption>${new Date(item.capturedAt).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}</figcaption><button type="button" data-phase="${phase}" data-index="${i}" aria-label="حذف الصورة">×</button></figure>`).join('');
}
function captureLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(currentCoordinates());
    navigator.geolocation.getCurrentPosition((pos) => resolve({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }), () => resolve(currentCoordinates()), { enableHighAccuracy: true, timeout: 5000, maximumAge: 15000 });
  });
}
document.querySelectorAll('.phase-input').forEach((input) => input.addEventListener('change', async () => {
  const phase = input.dataset.phase;
  const files = [...input.files].slice(0, 4);
  if (files.some((file) => file.size > 5 * 1024 * 1024)) { messageEl.textContent = 'حجم الصورة يجب ألا يتجاوز 5 ميجابايت'; input.value = ''; return; }
  try {
    const location = await captureLocation();
    const sources = await Promise.all(files.map(readFile));
    photosByPhase[phase].push(...sources.map((src) => ({ src, phase, phaseLabel: phaseNames[phase], capturedAt: new Date().toISOString(), lat: location.lat, lng: location.lng })));
    photosByPhase[phase] = photosByPhase[phase].slice(-4);
    renderPhase(phase);
    messageEl.textContent = '';
  } catch { messageEl.textContent = 'تعذر قراءة الصور'; }
  input.value = '';
}));
document.querySelectorAll('.phase-preview').forEach((preview) => preview.addEventListener('click', (event) => {
  const button = event.target.closest('button'); if (!button) return;
  photosByPhase[button.dataset.phase].splice(Number(button.dataset.index), 1); renderPhase(button.dataset.phase);
}));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  messageEl.textContent = '';
  submitBtn.disabled = true;
  submitBtn.classList.add('loading');
  const data = Object.fromEntries(new FormData(form).entries());
  data.photos = Object.values(photosByPhase).flat();
  data.reportType = 'rain-condition';
  try {
    const response = await fetch(`${API_BASE}/api/submissions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'تعذر حفظ التقرير');
    form.innerHTML = `<div class="success-state"><div class="success-mark">✓</div><span class="eyebrow">تم الاستلام للمراجعة</span><h2>وصل تقرير الحالة المطرية إلى المسؤول</h2><p>شكرًا ${result.point.monitorName}، تم تسجيل التقرير رقم <strong>${result.point.id}</strong> مع صور المراحل وبيانات وقت الالتقاط والإحداثيات. سيظهر على الخريطة بعد الاعتماد.</p><a class="primary-btn" href="/">فتح لوحة المتابعة <span>←</span></a><button class="secondary-btn" type="button" id="newPoint">إنشاء تقرير آخر</button></div>`;
    document.querySelector('#newPoint').addEventListener('click', () => window.location.reload());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) { messageEl.textContent = error.message; submitBtn.disabled = false; submitBtn.classList.remove('loading'); }
});
