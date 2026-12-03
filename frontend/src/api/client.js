const API_BASE = (import.meta.env.VITE_API_BASE || 'https://voxpilot-49lq.onrender.com').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = { detail: await res.text() };
  }
  if (!res.ok) {
    const msg =
      data?.detail?.message ||
      (typeof data?.detail === 'string' ? data.detail : null) ||
      data?.message ||
      `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = data?.detail?.code;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/health'),

  plan: (text, language = 'auto') =>
    request('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    }),

  execute: (plan, confirmed = false) =>
    request('/api/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, confirmed }),
    }),

  command: (text, language = 'auto', confirmed = false) =>
    request('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language, confirmed }),
    }),

  transcribe: async (audioBlob, language = 'auto') => {
    const fd = new FormData();
    fd.append('file', audioBlob, 'command.webm');
    fd.append('language', language);
    return request('/api/transcribe', {
      method: 'POST',
      body: fd,
    });
  },

  tabs: () => request('/api/tabs'),

  switchTab: (index) =>
    request('/api/tabs/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index }),
    }),

  closeTab: (index = null) =>
    request('/api/tabs/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index }),
    }),

  launchBrowser: () => request('/api/browser/launch', { method: 'POST' }),

  closeBrowser: () => request('/api/browser/close', { method: 'POST' }),

  history: () => request('/api/history'),

  clearHistory: () => request('/api/history', { method: 'DELETE' }),
};

export function createTaskSocket(onEvent, onStatusChange) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = import.meta.env.VITE_WS_HOST || 'voxpilot-49lq.onrender.com';
  const ws = new WebSocket(`${protocol}//${host}/ws`);

  ws.onopen = () => onStatusChange?.(true);
  ws.onclose = () => onStatusChange?.(false);
  ws.onerror = () => onStatusChange?.(false);
  ws.onmessage = (evt) => {
    try {
      const payload = JSON.parse(evt.data);
      onEvent?.(payload);
    } catch {
      // Ignore malformed WS payloads
    }
  };
  return ws;
}
