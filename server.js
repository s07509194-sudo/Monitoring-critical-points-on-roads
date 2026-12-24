import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const dataDir = path.join(__dirname, 'data', 'submissions');
const dataFile = path.join(dataDir, 'points.json');
const dbEnabled = Boolean(process.env.DATABASE_URL);
let pool;
let schemaPromise;
let roadSegmentsPromise;

const ROAD_ASSIGNMENT_NEAR = {
  first: {
    المسؤول_الأول: { الجهة: 'شركة شبه الجزيرة للمقاولات', الاسم: 'م. أحمد العيافي', الهاتف: '0531527482', عدد_المعدات: 9, أنواع_المعدات: '1 دورية، 3 دينة، 1 مكانس، 1 بوبكات، 1 JCB، 2 تانكات شفط', عدد_العمال: 15 },
    المسؤول_الثاني: { الجهة: 'معدات الامانة', الاسم: 'م. عادل السحيمى', الهاتف: '056366255', عدد_المعدات: 29, أنواع_المعدات: '1 بلدوزر مجنزر، 1 رأس تريلا مع اللوليد، 4 شيول، 8 قلاب، 1 معدة كنس شيول صغير انزلاقي، 3 وايت، 11 مضخات', عدد_العمال: 18 },
    الاستشاري: { الجهة: 'مكتب ميناء للاستشارات الهندسية', المسؤول: 'م. أشرف أمين', رقم_التواصل: '0569894321', المهندس_المشرف: 'م. عبد العزيز الأحمدي', هاتف_المهندس_المشرف: '0548189847' },
    المسؤول_الثالث: { الجهة: 'شركة فيصل العلوي', الاسم: 'م. عمر العنزي', الهاتف: '0558784480', مشرف_القطاع: 'م. خالد العمري', جوال_المشرف: '0568771788' }
  },
  other: {
    المسؤول_الأول: { الجهة: 'شركة النعيم للمقاولات', الاسم: 'هاشم السيد', الهاتف: '0534407344', عدد_المعدات: 5, أنواع_المعدات: '1 وايت تسليك، 1 وايت شفط، 1 بوبكات، 2 دينا', عدد_العمال: 8 },
    المسؤول_الثاني: { الجهة: 'معدات الامانة', الاسم: 'م. عادل السحيمى', الهاتف: '056366255', عدد_المعدات: 29, أنواع_المعدات: '1 بلدوزر مجنزر، 1 رأس تريلا مع اللوليد، 4 شيول، 8 قلاب، 1 معدة كنس شيول صغير انزلاقي، 3 وايت، 11 مضخات', عدد_العمال: 18 },
    الاستشاري: { الجهة: 'محرم باخوم وشريكه للاستشارات الهندسية', المسؤول: 'م. مصطفى محسن', رقم_التواصل: '0590204885', المهندس_المشرف: 'م. أحمد اليحيوي', هاتف_المهندس_المشرف: '0568878988' },
    المسؤول_الثالث: { الجهة: 'شركة فيصل العلوي', الاسم: 'م. عمر العنزي', الهاتف: '0558784480', مشرف_القطاع: 'م. خالد العمري', جوال_المشرف: '0568771788' }
  }
};

app.use(express.json({ limit: '48mb' }));
app.use(express.urlencoded({ extended: true, limit: '24mb' }));
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'https://s07509194-sudo.github.io';
app.use((req, res, next) => {
  const allowedOrigins = new Set([allowedOrigin, 'https://s07509194-sudo.github.io', 'https://criticalmap-aqa5feru.manus.space', 'https://criticalmap-vsqqytyk.manus.space', 'http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5500', 'http://127.0.0.1:5500']);
  const requestOrigin = req.headers.origin;
  if (!requestOrigin || allowedOrigins.has(requestOrigin)) res.setHeader('Access-Control-Allow-Origin', requestOrigin || allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.static(__dirname, { extensions: ['html'] }));

async function getPool() {
  if (!dbEnabled) return null;
  if (!pool) {
    pool = mysql.createPool(process.env.DATABASE_URL, {
      waitForConnections: true,
      connectionLimit: 5,
      maxIdle: 2,
      idleTimeout: 240000,
      enableKeepAlive: true,
      ssl: { rejectUnauthorized: false }
    });
  }
  if (!schemaPromise) {
    schemaPromise = pool.execute(`CREATE TABLE IF NOT EXISTS field_submissions (
      id VARCHAR(64) PRIMARY KEY,
      monitor_name VARCHAR(120) NOT NULL,
      phone VARCHAR(40) NULL,
      description TEXT NOT NULL,
      contractor VARCHAR(120) NOT NULL,
      equipment_count INT NOT NULL,
      equipment_types TEXT NOT NULL,
      challenges TEXT NULL,
      lessons_learned TEXT NULL,
      severity VARCHAR(12) NOT NULL,
      lat DECIMAL(10,6) NOT NULL,
      lng DECIMAL(10,6) NOT NULL,
      photos JSON NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'approved',
      review_note TEXT NULL,
      approved_at DATETIME(3) NULL,
      auto_assignment JSON NULL,
      created_at DATETIME(3) NOT NULL
    )`).catch((error) => { schemaPromise = null; throw error; });
  }
  await schemaPromise;
  for (const statement of [
    "ALTER TABLE field_submissions ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'approved'",
    'ALTER TABLE field_submissions ADD COLUMN review_note TEXT NULL',
    'ALTER TABLE field_submissions ADD COLUMN approved_at DATETIME(3) NULL',
    'ALTER TABLE field_submissions ADD COLUMN auto_assignment JSON NULL',
    'ALTER TABLE field_submissions ADD COLUMN contractor VARCHAR(120) NOT NULL DEFAULT \'غير محدد\'',
    'ALTER TABLE field_submissions ADD COLUMN equipment_count INT NOT NULL DEFAULT 1',
    'ALTER TABLE field_submissions ADD COLUMN equipment_types TEXT NOT NULL DEFAULT \'غير محدد\'',
    'ALTER TABLE field_submissions ADD COLUMN challenges TEXT NULL',
    'ALTER TABLE field_submissions ADD COLUMN lessons_learned TEXT NULL'
  ]) {
    try { await pool.execute(statement); } catch (error) { if (!/duplicate column|already exists/i.test(error.message)) throw error; }
  }
  return pool;
}

async function readFilePoints() {
  try {
    const raw = await fs.readFile(dataFile, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function saveFilePoints(points) {
  await fs.mkdir(dataDir, { recursive: true });
  const temp = `${dataFile}.tmp`;
  await fs.writeFile(temp, JSON.stringify(points, null, 2), 'utf8');
  await fs.rename(temp, dataFile);
}

function rowToPoint(row) {
  return {
    id: row.id,
    monitorName: row.monitor_name,
    phone: row.phone || '',
    description: row.description,
    contractor: row.contractor || 'غير محدد',
    equipmentCount: Number(row.equipment_count || 0),
    equipmentTypes: row.equipment_types || '',
    challenges: row.challenges || '',
    lessonsLearned: row.lessons_learned || '',
    severity: row.severity,
    lat: Number(row.lat),
    lng: Number(row.lng),
    photos: Array.isArray(row.photos) ? row.photos : (typeof row.photos === 'string' ? JSON.parse(row.photos || '[]') : []),
    createdAt: new Date(row.created_at).toISOString(),
    status: row.status === 'approved' ? 'approved' : row.status === 'pending' ? 'pending' : row.status === 'rejected' ? 'rejected' : 'pending',
    reviewNote: row.review_note || '',
    approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : null,
    autoAssignment: typeof row.auto_assignment === 'string' ? JSON.parse(row.auto_assignment || 'null') : (row.auto_assignment || null)
  };
}

async function readPoints() {
  const database = await getPool();
  if (!database) return readFilePoints();
  const [rows] = await database.execute('SELECT id, monitor_name, phone, description, contractor, equipment_count, equipment_types, challenges, lessons_learned, severity, lat, lng, photos, status, review_note, approved_at, auto_assignment, created_at FROM field_submissions WHERE status <> \'rejected\' ORDER BY created_at ASC');
  return rows.map(rowToPoint);
}

async function insertPoint(point) {
  const database = await getPool();
  if (!database) {
    const points = await readFilePoints();
    points.push(point);
    await saveFilePoints(points);
    return;
  }
  await database.execute(
    'INSERT INTO field_submissions (id, monitor_name, phone, description, contractor, equipment_count, equipment_types, challenges, lessons_learned, severity, lat, lng, photos, status, review_note, approved_at, auto_assignment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [point.id, point.monitorName, point.phone || null, point.description, point.contractor, point.equipmentCount, point.equipmentTypes, point.challenges || null, point.lessonsLearned || null, point.severity, point.lat, point.lng, JSON.stringify(point.photos), point.status || 'pending', point.reviewNote || null, point.approvedAt ? new Date(point.approvedAt).toISOString().slice(0, 23).replace('T', ' ') : null, JSON.stringify(point.autoAssignment || null), new Date(point.createdAt).toISOString().slice(0, 23).replace('T', ' ')]
  );
}

async function updatePointStatus(id, status) {
  const database = await getPool();
  if (!database) {
    const points = await readFilePoints();
    const point = points.find((item) => item.id === id);
    if (!point) return null;
    point.status = status;
    point.approvedAt = status === 'approved' ? new Date().toISOString() : null;
    await saveFilePoints(points.filter((item) => status !== 'rejected' || item.id !== id));
    return point;
  }
  const approvedAt = status === 'approved' ? new Date().toISOString().slice(0, 23).replace('T', ' ') : null;
  const [result] = await database.execute('UPDATE field_submissions SET status = ?, approved_at = ? WHERE id = ?', [status, approvedAt, id]);
  return result.affectedRows ? (await readPoints()).find((item) => item.id === id) || { id, status } : null;
}

async function updatePointPhotos(id, photos) {
  const database = await getPool();
  if (!database) {
    const points = await readFilePoints();
    const point = points.find((item) => item.id === id);
    if (!point) return false;
    point.photos = photos;
    await saveFilePoints(points);
    return true;
  }
  await database.execute('UPDATE field_submissions SET photos = ? WHERE id = ?', [JSON.stringify(photos), id]);
  const [rows] = await database.execute('SELECT id FROM field_submissions WHERE id = ? LIMIT 1', [id]);
  return rows.length > 0;
}

async function deletePoint(id) {
  const database = await getPool();
  if (!database) { const points = await readFilePoints(); await saveFilePoints(points.filter((item) => item.id !== id)); return points.some((item) => item.id === id); }
  const [result] = await database.execute('DELETE FROM field_submissions WHERE id = ?', [id]);
  return Boolean(result.affectedRows);
}

async function getRoadSegments() {
  if (!roadSegmentsPromise) {
    roadSegmentsPromise = fs.readFile(path.join(__dirname, 'data', 'roads.geojson'), 'utf8').then((raw) => {
      const data = JSON.parse(raw);
      return data.features.flatMap((feature) => {
        const lines = feature.geometry.type === 'MultiLineString' ? feature.geometry.coordinates : [feature.geometry.coordinates];
        return lines.flatMap((line) => line.slice(1).map((end, index) => ({ start: line[index], end, name: feature.properties?.n || 'طريق محوري' })));
      });
    });
  }
  return roadSegmentsPromise;
}

function pointToSegmentMeters(lat, lng, start, end) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
  const px = lng * kx, py = lat * ky, ax = start[0] * kx, ay = start[1] * ky, bx = end[0] * kx, by = end[1] * ky;
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

async function buildAutoAssignment(lat, lng) {
  const segments = await getRoadSegments();
  const nearest = segments.reduce((best, segment) => { const distance = pointToSegmentMeters(lat, lng, segment.start, segment.end); return !best || distance < best.distance ? { distance, name: segment.name } : best; }, null);
  const nearAxialRoad = Boolean(nearest && nearest.distance <= 50);
  return { nearAxialRoad, distanceMeters: nearest ? Number(nearest.distance.toFixed(1)) : null, nearestRoadName: nearest?.name || null, problem: 'تصريف مياه الأمطار والسيول', team: nearAxialRoad ? ROAD_ASSIGNMENT_NEAR.first : ROAD_ASSIGNMENT_NEAR.other };
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTO_DATA_URL_LENGTH = 7000000;
const IMGBB_SYNC_BATCH_SIZE = 3;
const IMGBB_SYNC_TIMEOUT_MS = 20000;
const IMGBB_UPLOAD_URL = 'https://api.imgbb.com/1/upload';

function isOversizedPhotoSource(src) {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src);
  return Boolean(match && (src.length > MAX_PHOTO_DATA_URL_LENGTH || Buffer.byteLength(match[2], 'base64') > MAX_PHOTO_BYTES));
}

function hasOversizedPhoto(value) {
  return Array.isArray(value) && value.some((item) => {
    const src = typeof item === 'string' ? item : item && typeof item === 'object' ? String(item.src || '') : '';
    return isOversizedPhotoSource(src);
  });
}

function isImgBBUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'ibb.co' || url.hostname.endsWith('.ibb.co'));
  } catch { return false; }
}

async function syncPointToImgBB(point) {
  const apiKey = String(process.env.IMGBB_API_KEY || '').trim();
  const photos = Array.isArray(point.photos) ? point.photos : [];
  if (!photos.length) return { status: 'no-photos', total: 0, saved: 0, failed: 0, uploaded: 0, alreadySaved: 0 };

  const results = [];
  const uploads = [];
  const safePointId = String(point.id || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  photos.forEach((rawPhoto, index) => {
    const photo = typeof rawPhoto === 'string' ? { src: rawPhoto } : rawPhoto;
    if (isImgBBUrl(photo?.imgbbUrl)) {
      results.push({ index: index + 1, ok: true });
      return;
    }
    const src = photo && typeof photo.src === 'string' ? photo.src : '';
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src);
    const oversized = Boolean(match && (src.length > MAX_PHOTO_DATA_URL_LENGTH || Buffer.byteLength(match[2], 'base64') > MAX_PHOTO_BYTES));
    if (!match || oversized) {
      results.push({ index: index + 1, ok: false, error: oversized ? 'حجم الصورة يتجاوز الحد الأقصى 5 MiB' : 'صيغة الصورة غير صالحة' });
      return;
    }
    const type = match[1].toLowerCase();
    const extension = type === 'png' ? 'png' : type === 'webp' ? 'webp' : 'jpg';
    uploads.push({ index: index + 1, base64: match[2], name: `CriticalMap_${safePointId}_${index + 1}.${extension}` });
  });

  const alreadySaved = results.filter((result) => result.ok).length;
  if (uploads.length && !apiKey) {
    const failed = photos.length - alreadySaved;
    const errors = results.filter((result) => !result.ok).slice(0, 12).map(({ index, error }) => ({ index, error }));
    return { status: 'not-configured', total: photos.length, saved: alreadySaved, failed, uploaded: 0, alreadySaved, ...(errors.length ? { errors } : {}) };
  }

  let uploaded = 0;
  let stoppedAfterPersistFailure = false;
  for (let offset = 0; offset < uploads.length; offset += IMGBB_SYNC_BATCH_SIZE) {
    const batch = uploads.slice(offset, offset + IMGBB_SYNC_BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(async (photo) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), IMGBB_SYNC_TIMEOUT_MS);
      try {
        const endpoint = new URL(IMGBB_UPLOAD_URL);
        endpoint.searchParams.set('key', apiKey);
        const body = new FormData();
        body.set('image', photo.base64);
        body.set('name', photo.name);
        const response = await fetch(endpoint.toString(), {
          method: 'POST',
          body,
          signal: controller.signal
        });
        const result = await response.json().catch(() => ({}));
        const imageUrl = result?.data?.url || result?.data?.display_url || '';
        if (!response.ok || result?.success !== true || !isImgBBUrl(imageUrl)) return { index: photo.index, ok: false, error: `تعذر رفع الصورة إلى ImgBB (HTTP ${response.status})` };
        return { index: photo.index, ok: true, imageUrl };
      } catch (error) {
        return { index: photo.index, ok: false, error: error.name === 'AbortError' ? 'انتهت مهلة الاتصال بـ ImgBB' : 'تعذر الاتصال بـ ImgBB' };
      } finally { clearTimeout(timer); }
    }));

    const newlyUploaded = batchResults.filter((result) => result.ok && result.imageUrl);
    if (newlyUploaded.length) {
      const updatedPhotos = photos.map((rawPhoto) => typeof rawPhoto === 'string' ? { src: rawPhoto } : rawPhoto && typeof rawPhoto === 'object' ? { ...rawPhoto } : {});
      newlyUploaded.forEach((result) => { updatedPhotos[result.index - 1] = { ...updatedPhotos[result.index - 1], imgbbUrl: result.imageUrl }; });
      try {
        const persisted = await updatePointPhotos(point.id, updatedPhotos);
        if (!persisted) throw new Error('submission missing');
        uploaded += newlyUploaded.length;
        results.push(...batchResults.map(({ index, ok, error }) => ({ index, ok, ...(error ? { error } : {}) })));
      } catch {
        stoppedAfterPersistFailure = true;
        results.push(...batchResults.map((result) => result.ok
          ? { index: result.index, ok: false, error: 'وصلت الصورة إلى ImgBB لكن تعذر حفظ رابطها مع البلاغ؛ أعد التحقق قبل إعادة المحاولة' }
          : { index: result.index, ok: false, error: result.error }));
        break;
      }
    } else {
      results.push(...batchResults.map(({ index, ok, error }) => ({ index, ok, ...(error ? { error } : {}) })));
    }
  }

  const saved = results.filter((result) => result.ok).length;
  const failed = photos.length - saved;
  const errors = results.filter((result) => !result.ok).slice(0, 12).map(({ index, error }) => ({ index, error }));
  return { status: failed === 0 ? 'saved' : saved > 0 ? 'partial' : 'failed', total: photos.length, saved, failed, uploaded, alreadySaved: Math.max(0, saved - uploaded), ...(stoppedAfterPersistFailure ? { persistenceWarning: true } : {}), ...(errors.length ? { errors } : {}) };
}

function cleanText(value, max = 1000) {
  return String(value ?? '').trim().replace(/[<>]/g, '').slice(0, max);
}

function cleanPhotos(value) {
  const photos = Array.isArray(value) ? value : [];
  return photos.map((item) => {
    if (typeof item === 'string') return { src: item, phase: 'unspecified', phaseLabel: 'غير محددة', capturedAt: null, lat: null, lng: null };
    if (!item || typeof item !== 'object') return null;
    const src = String(item.src || '');
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(src) || src.length > 7_000_000) return null;
    const lat = Number(item.lat), lng = Number(item.lng);
    return {
      src,
      phase: ['before', 'during', 'after'].includes(item.phase) ? item.phase : 'unspecified',
      phaseLabel: cleanText(item.phaseLabel, 40) || 'غير محددة',
      capturedAt: item.capturedAt && !Number.isNaN(Date.parse(item.capturedAt)) ? new Date(item.capturedAt).toISOString() : null,
      lat: Number.isFinite(lat) && lat >= -90 && lat <= 90 ? Number(lat.toFixed(6)) : null,
      lng: Number.isFinite(lng) && lng >= -180 && lng <= 180 ? Number(lng.toFixed(6)) : null
    };
  }).filter(Boolean).slice(0, 12);
}

app.get('/api/health', async (_req, res) => {
  try { await getPool(); res.json({ ok: true, service: 'criticalmap', persistence: dbEnabled ? 'managed-database' : 'local-file' }); }
  catch (error) { console.error('database health failed', error); res.status(503).json({ ok: false, error: 'قاعدة البيانات غير متاحة' }); }
});

app.get('/api/submissions', async (_req, res) => {
  try {
    const points = await readPoints();
    res.set('Cache-Control', 'no-store').json({ points });
  } catch (error) {
    console.error('read submissions failed', error);
    res.status(500).json({ error: 'تعذر تحميل النقاط الميدانية' });
  }
});

app.post('/api/submissions', async (req, res) => {
  try {
    const body = req.body || {};
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const name = cleanText(body.monitorName, 120);
    const description = cleanText(body.description, 2000);
    const phone = cleanText(body.phone, 40);
    const contractor = ['شركة النعيم', 'شركة شبه الجزيرة', 'شركة رايات', 'معدات الأمانة'].includes(body.contractor) ? body.contractor : '';
    const equipmentCount = Number(body.equipmentCount);
    const equipmentTypes = cleanText(body.equipmentTypes, 1000);
    const challenges = cleanText(body.challenges, 1500);
    const lessonsLearned = cleanText(body.lessonsLearned, 1500);
    const severity = ['high', 'medium', 'low'].includes(body.severity) ? body.severity : 'medium';
    if (!name || !description || !contractor || !Number.isInteger(equipmentCount) || equipmentCount < 1 || equipmentCount > 9 || !equipmentTypes || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'أكمل اسم المراقب والمقاول والمعدات والوصف والإحداثيات بشكل صحيح' });
    }
    if (hasOversizedPhoto(body.photos)) return res.status(413).json({ error: 'حجم الصورة الواحدة يجب ألا يتجاوز 5 MiB (5,242,880 بايت)' });
    const point = {
      id: `FIELD-${Date.now().toString(36).toUpperCase()}`,
      monitorName: name,
      phone,
      description,
      contractor,
      equipmentCount,
      equipmentTypes,
      challenges,
      lessonsLearned,
      severity,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      photos: cleanPhotos(body.photos),
      createdAt: new Date().toISOString(),
      status: 'pending',
      reviewNote: '',
      approvedAt: null,
      autoAssignment: await buildAutoAssignment(Number(lat.toFixed(6)), Number(lng.toFixed(6)))
    };
    await insertPoint(point);
    res.status(201).json({ point, imgbb: { status: 'waiting-for-approval' } });
  } catch (error) {
    console.error('create submission failed', error);
    res.status(500).json({ error: 'تعذر حفظ النقطة، حاول مرة أخرى' });
  }
});

function requireFieldAdmin(req, res, next) {
  const expected = String(process.env.FIELD_ADMIN_TOKEN || '').trim();
  const supplied = String(req.get('X-Admin-Token') || '').trim();
  if (!expected) return res.status(503).json({ error: 'رمز إدارة النقاط غير مضبوط على الخادم بعد.' });
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return res.status(401).json({ error: 'رمز إدارة النقاط غير صحيح.' });
  }
  next();
}

app.put('/api/submissions/:id', requireFieldAdmin, async (req, res) => {
  try {
    const id = cleanText(req.params.id, 64);
    const status = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : null;
    if (!status) return res.status(400).json({ error: 'حالة الاعتماد غير صحيحة' });
    const point = await updatePointStatus(id, status);
    if (!point) return res.status(404).json({ error: 'النقطة غير موجودة' });
    const imgbb = status === 'approved' ? await syncPointToImgBB(point) : { status: 'not-applicable' };
    res.json({ point, imgbb });
  } catch (error) {
    console.error('approve submission failed', error);
    res.status(500).json({ error: 'تعذر اعتماد النقطة' });
  }
});

app.post('/api/submissions/:id/imgbb-sync', requireFieldAdmin, async (req, res) => {
  try {
    const id = cleanText(req.params.id, 64);
    const point = (await readPoints()).find((item) => item.id === id);
    if (!point) return res.status(404).json({ error: 'النقطة غير موجودة' });
    if (point.status !== 'approved') return res.status(409).json({ error: 'لا يمكن حفظ الصور على ImgBB قبل اعتماد النقطة' });
    res.json({ imgbb: await syncPointToImgBB(point) });
  } catch (error) {
    console.error('retry ImgBB photo sync failed', error);
    res.status(500).json({ error: 'تعذرت إعادة محاولة حفظ صور النقطة' });
  }
});

app.delete('/api/submissions/:id', requireFieldAdmin, async (req, res) => {
  try {
    const deleted = await deletePoint(cleanText(req.params.id, 64));
    if (!deleted) return res.status(404).json({ error: 'النقطة غير موجودة' });
    res.json({ ok: true });
  } catch (error) {
    console.error('delete submission failed', error);
    res.status(500).json({ error: 'تعذر حذف النقطة' });
  }
});

app.post('/api/submissions/:id/delete', requireFieldAdmin, async (req, res) => {
  try {
    const deleted = await deletePoint(cleanText(req.params.id, 64));
    if (!deleted) return res.status(404).json({ error: 'النقطة غير موجودة' });
    res.json({ ok: true });
  } catch (error) {
    console.error('delete submission failed', error);
    res.status(500).json({ error: 'تعذر حذف النقطة' });
  }
});

app.get('/monitor', (_req, res) => res.sendFile(path.join(__dirname, 'monitor.html')));
app.get('/manus-routes.json', (_req, res) => res.sendFile(path.join(__dirname, 'manus-routes.json')));

app.listen(port, '0.0.0.0', () => console.log(`criticalmap listening on ${port}`));
