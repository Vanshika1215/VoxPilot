const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

let token = '';
export async function signIn(value) {
  token = value;
  try {
    await api.tabs();
  } catch (err) {
    token = '';
    throw err;
  }
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(85000),
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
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
      body: JSON.stringify({ plan_id: plan.plan_id, confirmed }),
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
  const url = new URL('/ws', API_BASE || window.location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(url);
  ws.onopen = () => ws.send(token);
  ws.onclose = () => onStatusChange?.(false);
  ws.onerror = () => onStatusChange?.(false);
  ws.onmessage = (evt) => {
    try {
      const payload = JSON.parse(evt.data);
      if (payload.type === 'authenticated') onStatusChange?.(true);
      else onEvent?.(payload);
    } catch {
      // Ignore malformed WS payloads
    }
  };
  return ws;
}
