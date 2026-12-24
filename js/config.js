const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
window.CRITICAL_API_BASE = localHost ? '' : 'https://criticalmap-aqa5feru.manus.space';
