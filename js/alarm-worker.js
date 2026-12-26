importScripts('config.js');
// Background poller: runs even when the dashboard tab is not the active tab,
// so a new field point is detected (and the page notified) while the user
// works in another Chrome tab. The page then plays the alarm sound + shows
// a system notification.
let timer = null;
let knownIds = new Set();
let primed = false;

async function poll(base) {
  try {
    const res = await fetch(base + '/api/submissions', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const points = Array.isArray(data.points) ? data.points : [];
    const ids = points.map(p => p.id).filter(Boolean);
    if (!primed) {
      // First run in this worker: seed silently from localStorage mirror
      // is handled by the page; here we just record current ids.
      knownIds = new Set(ids);
      primed = true;
      postMessage({ type: 'ready', count: ids.length });
      return;
    }
    const fresh = points.filter(p => !knownIds.has(p.id));
    ids.forEach(id => knownIds.add(id));
    if (knownIds.size > 600) knownIds = new Set([...knownIds].slice(-300));
    if (fresh.length) postMessage({ type: 'new-points', points: fresh });
  } catch (e) { /* server unreachable: keep polling */ }
}

onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === 'start') {
    if (timer) clearInterval(timer);
    primed = false;
    poll(msg.base || '');
    timer = setInterval(() => poll(msg.base || ''), 30000);
  } else if (msg.type === 'seed') {
    knownIds = new Set(Array.isArray(msg.ids) ? msg.ids : []);
    primed = true;
  } else if (msg.type === 'stop') {
    if (timer) { clearInterval(timer); timer = null; }
  }
};
