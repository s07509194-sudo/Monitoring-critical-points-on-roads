const API_BASE = (window.CRITICAL_API_BASE || '').replace(/\/$/, '');
const form = document.querySelector('#monitorForm');
const latInput = document.querySelector('#lat');
const lngInput = document.querySelector('#lng');
const statusEl = document.querySelector('#locationStatus');
const messageEl = document.querySelector('#formMessage');
const submitBtn = document.querySelector('#submitBtn');
const fileInput = document.querySelector('#photos');
const preview = document.querySelector('#photoPreview');
const map = L.map('monitorMap', { zoomControl: true }).setView([24.47, 39.60], 11);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri World Imagery' }).addTo(map);
let marker;
let photoData = [];

function setPoint(lat, lng) {
  latInput.value = Number(lat).toFixed(6);
  lngInput.value = Number(lng).toFixed(6);
  if (marker) marker.setLatLng([lat, lng]);
  else marker = L.marker([lat, lng], { draggable: true }).addTo(map);
  marker.on('dragend', () => { const p = marker.getLatLng(); setPoint(p.lat, p.lng); });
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

function readFile(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
}
fileInput.addEventListener('change', async () => {
  const files = [...fileInput.files].slice(0, 6);
  if (files.some((file) => file.size > 5 * 1024 * 1024)) { messageEl.textContent = 'حجم الصورة يجب ألا يتجاوز 5 ميجابايت'; fileInput.value = ''; return; }
  try { photoData = await Promise.all(files.map(readFile)); preview.innerHTML = photoData.map((src, i) => `<figure><img src="${src}" alt="معاينة الصورة ${i + 1}"><button type="button" data-index="${i}" aria-label="حذف الصورة">×</button></figure>`).join(''); } catch { messageEl.textContent = 'تعذر قراءة الصور'; }
});
preview.addEventListener('click', (event) => { const button = event.target.closest('button'); if (!button) return; photoData.splice(Number(button.dataset.index), 1); preview.innerHTML = photoData.map((src, i) => `<figure><img src="${src}" alt="معاينة الصورة ${i + 1}"><button type="button" data-index="${i}">×</button></figure>`).join(''); });

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  messageEl.textContent = '';
  submitBtn.disabled = true;
  submitBtn.classList.add('loading');
  const data = Object.fromEntries(new FormData(form).entries());
  data.photos = photoData;
  try {
    const response = await fetch(`${API_BASE}/api/submissions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'تعذر حفظ النقطة');
    form.innerHTML = `<div class="success-state"><div class="success-mark">✓</div><span class="eyebrow">تم الاستلام بنجاح</span><h2>ظهرت النقطة على الخريطة</h2><p>شكرًا ${result.point.monitorName}، تم تسجيل النقطة رقم <strong>${result.point.id}</strong>، ستظهر الآن بعلامة وامضة في لوحة المتابعة</p><a class="primary-btn" href="/">فتح الخريطة الرئيسية <span>←</span></a><button class="secondary-btn" type="button" id="newPoint">إضافة نقطة أخرى</button></div>`;
    document.querySelector('#newPoint').addEventListener('click', () => window.location.reload());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) { messageEl.textContent = error.message; submitBtn.disabled = false; submitBtn.classList.remove('loading'); }
});
