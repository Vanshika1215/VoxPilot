import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

import { signIn } from './api/client';

function Access() {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await signIn(event.currentTarget.elements.access.value.trim());
      setReady(true);
    } catch {
      setError('Check your access token and server connection.');
    } finally {
      setBusy(false);
    }
  }
  if (ready) return <App />;
  return (
    <main className="min-h-screen grid place-items-center bg-[#FAF9F6] text-[#364B3B]">
      <form onSubmit={submit} className="grid gap-4 bg-white border rounded-2xl p-8 w-full max-w-sm">
        <h1 className="text-2xl font-semibold">VoxPilot</h1>
        <label htmlFor="access">Personal access token</label>
        <input id="access" name="access" type="password" required autoComplete="off"
          className="border rounded-lg p-3" />
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="bg-[#364B3B] text-white p-3 rounded-lg">
          {busy ? 'Connecting…' : 'Sign in'}
        </button>
        <small>Reload to sign out on this device.</small>
      </form>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Access />
  </React.StrictMode>
);
