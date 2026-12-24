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
      drive_folder_url TEXT NULL,
      drive_status VARCHAR(20) NULL,
      drive_error TEXT NULL,
      drive_photo_urls JSON NULL,
      created_at DATETIME(3) NOT NULL
    )`).catch((error) => { schemaPromise = null; throw error; });
  }
  await schemaPromise;
  for (const statement of [
    "ALTER TABLE field_submissions ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'approved'",
    'ALTER TABLE field_submissions ADD COLUMN review_note TEXT NULL',
    'ALTER TABLE field_submissions ADD COLUMN approved_at DATETIME(3) NULL',
    'ALTER TABLE field_submissions ADD COLUMN auto_assignment JSON NULL',
    'ALTER TABLE field_submissions ADD COLUMN drive_folder_url TEXT NULL',
    'ALTER TABLE field_submissions ADD COLUMN drive_status VARCHAR(20) NULL',
    'ALTER TABLE field_submissions ADD COLUMN drive_error TEXT NULL',
    'ALTER TABLE field_submissions ADD COLUMN drive_photo_urls JSON NULL',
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
    autoAssignment: typeof row.auto_assignment === 'string' ? JSON.parse(row.auto_assignment || 'null') : (row.auto_assignment || null),
    driveFolderUrl: row.drive_folder_url || '',
    driveStatus: row.drive_status || '',
    driveError: row.drive_error || '',
    drivePhotoUrls: typeof row.drive_photo_urls === 'string' ? JSON.parse(row.drive_photo_urls || '[]') : (row.drive_photo_urls || [])
  };
}

async function readPoints() {
  const database = await getPool();
  if (!database) return readFilePoints();
  const [rows] = await database.execute('SELECT id, monitor_name, phone, description, contractor, equipment_count, equipment_types, challenges, lessons_learned, severity, lat, lng, photos, status, review_note, approved_at, auto_assignment, drive_folder_url, drive_status, drive_error, drive_photo_urls, created_at FROM field_submissions WHERE status <> \'rejected\' ORDER BY created_at ASC');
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
    'INSERT INTO field_submissions (id, monitor_name, phone, description, contractor, equipment_count, equipment_types, challenges, lessons_learned, severity, lat, lng, photos, status, review_note, approved_at, auto_assignment, drive_folder_url, drive_status, drive_error, drive_photo_urls, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [point.id, point.monitorName, point.phone || null, point.description, point.contractor, point.equipmentCount, point.equipmentTypes, point.challenges || null, point.lessonsLearned || null, point.severity, point.lat, point.lng, JSON.stringify(point.photos), point.status || 'pending', point.reviewNote || null, point.approvedAt ? new Date(point.approvedAt).toISOString().slice(0, 23).replace('T', ' ') : null, JSON.stringify(point.autoAssignment || null), point.driveFolderUrl || null, point.driveStatus || null, point.driveError || null, JSON.stringify(point.drivePhotoUrls || []), new Date(point.createdAt).toISOString().slice(0, 23).replace('T', ' ')]
  );
}

async function updatePointDriveInfo(id, drive, photos = null) {
  const driveFolderUrl = drive.folderUrl || null;
  const driveStatus = drive.status || null;
  const driveError = drive.error || null;
  const drivePhotoUrls = Array.isArray(drive.photoUrls) ? drive.photoUrls : [];
  const database = await getPool();
  if (!database) {
    const points = await readFilePoints();
    const point = points.find((item) => item.id === id);
    if (!point) return;
    point.driveFolderUrl = driveFolderUrl || '';
    point.driveStatus = driveStatus || '';
    point.driveError = driveError || '';
    point.drivePhotoUrls = drivePhotoUrls;
    point.photos = (Array.isArray(point.photos) ? point.photos : []).map((photo, index) => ({ ...(typeof photo === 'object' ? photo : { src: photo }), driveUrl: drivePhotoUrls[index]?.url || '' }));
    await saveFilePoints(points);
    return;
  }
  await database.execute('UPDATE field_submissions SET drive_folder_url = ?, drive_status = ?, drive_error = ?, drive_photo_urls = ?, photos = ? WHERE id = ?', [driveFolderUrl, driveStatus, driveError, JSON.stringify(drivePhotoUrls), JSON.stringify(photos || []), id]);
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

async function syncPointToDrive(point) {
  const webhookUrl = String(process.env.GOOGLE_DRIVE_WEBHOOK_URL || '').trim();
  const webhookToken = String(process.env.GOOGLE_DRIVE_WEBHOOK_TOKEN || '').trim();
  if (!webhookUrl || !webhookToken) return { status: 'not-configured' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: webhookToken, point }),
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) {
      return { status: 'failed', error: result.error || `HTTP ${response.status}` };
    }
    return { status: 'saved', folderUrl: result.folderUrl || null, photoUrls: Array.isArray(result.photoUrls) ? result.photoUrls : [] };
  } catch (error) {
    return { status: 'failed', error: error.name === 'AbortError' ? 'انتهت مهلة الاتصال بـ Google Drive' : error.message };
  } finally {
    clearTimeout(timer);
  }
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
    res.status(201).json({ point, drive: { status: 'waiting-for-approval' } });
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
    const drive = status === 'approved' ? await syncPointToDrive(point) : { status: 'not-sent' };
    await updatePointDriveInfo(id, drive, point.photos);
    point.driveFolderUrl = drive.folderUrl || '';
    point.driveStatus = drive.status || '';
    point.driveError = drive.error || '';
    point.drivePhotoUrls = drive.photoUrls || [];
    point.photos = (Array.isArray(point.photos) ? point.photos : []).map((photo, index) => ({ ...(typeof photo === 'object' ? photo : { src: photo }), driveUrl: drive.photoUrls?.[index]?.url || '' }));
    res.json({ point, drive });
  } catch (error) {
    console.error('approve submission failed', error);
    res.status(500).json({ error: 'تعذر اعتماد النقطة' });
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
