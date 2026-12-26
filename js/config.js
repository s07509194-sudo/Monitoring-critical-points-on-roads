// الصق رابط Web app (آخره /exec) بين علامتي التنصيص
self.CRITICAL_API_BASE = 'https://script.google.com/macros/s/AKfycbxIOKRnH-gJd7t_D_5RSb4ryBujlNMMFcKE2SF3WUKlGYOmVRkEoBWlE9Mc4HYnQMgK/exec';

(() => {
  const base = self.CRITICAL_API_BASE;
  const realFetch = self.fetch.bind(self);
  async function nearestRoad(lat, lng) {
    const geo = await (await realFetch('data/roads.geojson')).json();
    const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
    let best = { distance: Infinity, name: null };
    for (const f of geo.features) {
      const lines = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates];
      for (const line of lines) for (let i = 1; i < line.length; i++) {
        const ax = (line[i-1][0] - lng) * kx, ay = (line[i-1][1] - lat) * ky;
        const dx = (line[i][0] - lng) * kx - ax, dy = (line[i][1] - lat) * ky - ay;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const distance = Math.hypot(ax + t * dx, ay + t * dy);
        if (distance < best.distance) best = { distance, name: f.properties?.n || 'طريق محوري' };
      }
    }
    return { ...best, distance: Math.round(best.distance * 10) / 10, near: best.distance <= 50 };
  }
  // تحويل طلبات السيرفر القديم إلى Google Apps Script
  self.fetch = async (url, options = {}) => {
    if (!String(url).startsWith(base + '/api/')) return realFetch(url, options);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};
    if (method === 'POST' && String(url).endsWith('/api/submissions')) {
      body.road = await nearestRoad(Number(body.lat), Number(body.lng)).catch(() => null);
    }
    const res = await realFetch(base, { method: 'POST', body: JSON.stringify({ method, path: String(url).slice(base.length), token: options.headers?.['X-Admin-Token'], body }) });
    const reply = await res.json();
    return new Response(JSON.stringify(reply.data), { status: reply.status });
  };
})();
