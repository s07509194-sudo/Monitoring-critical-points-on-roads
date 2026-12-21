import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const dataDir = path.join(__dirname, 'data', 'submissions');
const dataFile = path.join(dataDir, 'points.json');
const dbEnabled = Boolean(process.env.DATABASE_URL);
let pool;
let schemaPromise;

app.use(express.json({ limit: '24mb' }));
app.use(express.urlencoded({ extended: true, limit: '24mb' }));
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'https://s07509194-sudo.github.io';
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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
      severity VARCHAR(12) NOT NULL,
      lat DECIMAL(10,6) NOT NULL,
      lng DECIMAL(10,6) NOT NULL,
      photos JSON NULL,
      created_at DATETIME(3) NOT NULL
    )`).catch((error) => { schemaPromise = null; throw error; });
  }
  await schemaPromise;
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
    severity: row.severity,
    lat: Number(row.lat),
    lng: Number(row.lng),
    photos: Array.isArray(row.photos) ? row.photos : (typeof row.photos === 'string' ? JSON.parse(row.photos || '[]') : []),
    createdAt: new Date(row.created_at).toISOString(),
    status: 'new'
  };
}

async function readPoints() {
  const database = await getPool();
  if (!database) return readFilePoints();
  const [rows] = await database.execute('SELECT id, monitor_name, phone, description, severity, lat, lng, photos, created_at FROM field_submissions ORDER BY created_at ASC');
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
    'INSERT INTO field_submissions (id, monitor_name, phone, description, severity, lat, lng, photos, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [point.id, point.monitorName, point.phone || null, point.description, point.severity, point.lat, point.lng, JSON.stringify(point.photos), new Date(point.createdAt).toISOString().slice(0, 23).replace('T', ' ')]
  );
}

function cleanText(value, max = 1000) {
  return String(value ?? '').trim().replace(/[<>]/g, '').slice(0, max);
}

function cleanPhotos(value) {
  const photos = Array.isArray(value) ? value : [];
  return photos.filter((item) => typeof item === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(item) && item.length <= 7_000_000).slice(0, 6);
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
    const severity = ['high', 'medium', 'low'].includes(body.severity) ? body.severity : 'medium';
    if (!name || !description || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'أدخل اسم المراقب والوصف وإحداثيات صحيحة' });
    }
    const point = {
      id: `FIELD-${Date.now().toString(36).toUpperCase()}`,
      monitorName: name,
      phone,
      description,
      severity,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      photos: cleanPhotos(body.photos),
      createdAt: new Date().toISOString(),
      status: 'new'
    };
    await insertPoint(point);
    res.status(201).json({ point });
  } catch (error) {
    console.error('create submission failed', error);
    res.status(500).json({ error: 'تعذر حفظ النقطة، حاول مرة أخرى' });
  }
});

app.get('/monitor', (_req, res) => res.sendFile(path.join(__dirname, 'monitor.html')));
app.get('/manus-routes.json', (_req, res) => res.sendFile(path.join(__dirname, 'manus-routes.json')));

app.listen(port, '0.0.0.0', () => console.log(`criticalmap listening on ${port}`));
