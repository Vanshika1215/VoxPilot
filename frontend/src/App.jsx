import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Volume2,
  VolumeX,
  AlertTriangle,
  Wifi,
  WifiOff,
  Chrome,
  Sparkles,
  Languages,
  Power,
  X,
} from 'lucide-react';
import { api, createTaskSocket } from './api/client';
import { useVoice } from './hooks/useVoice';
import VoiceOrb from './components/VoiceOrb';
import ExecutionSteps from './components/ExecutionSteps';
import ResultsPanel from './components/ResultsPanel';
import ConfirmModal from './components/ConfirmModal';
import HistoryPanel from './components/HistoryPanel';

const QUICK_COMMANDS = [
  'Google kholo.',
  'Google par Python internships search karo.',
  'YouTube kholo aur latest Java tutorials search karo.',
  'GitHub open karo.',
  'Is webpage ka summary batao.',
  'LinkedIn par software developer jobs search karo.',
  'Delete my account',
];

export default function App() {
  const [commandInput, setCommandInput] = useState('');
  const [transcript, setTranscript] = useState('');
  const [language, setLanguage] = useState('auto');
  const [preferWhisper, setPreferWhisper] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);

  const [health, setHealth] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | thinking | executing | awaiting_confirmation | error
  const [errorBanner, setErrorBanner] = useState(null);

  const [currentPlan, setCurrentPlan] = useState(null);
  const [liveSteps, setLiveSteps] = useState([]);
  const [executionResult, setExecutionResult] = useState(null);
  const [tabs, setTabs] = useState([]);
  const [history, setHistory] = useState([]);

  const [pendingConfirm, setPendingConfirm] = useState(null); // { plan, commandText }

  const speakRef = useRef(null);

  const refreshHealthAndTabs = useCallback(async () => {
    try {
      const [h, t, hist] = await Promise.all([
        api.health(),
        api.tabs().catch(() => ({ tabs: [] })),
        api.history().catch(() => ({ history: [] })),
      ]);
      setHealth(h);
      setTabs(t.tabs || []);
      setHistory(hist.history || []);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    refreshHealthAndTabs();
    const timer = setInterval(() => {
      api
        .health()
        .then((h) => setHealth(h))
        .catch(() => setHealth(null));
    }, 10000);
    return () => clearInterval(timer);
  }, [refreshHealthAndTabs]);

  // Real-time WebSocket task & step updates
  useEffect(() => {
    let ws = null;
    let reconnectTimer = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      ws = createTaskSocket(
        (evt) => {
          if (evt.type === 'plan_ready') {
            setCurrentPlan(evt.plan);
            setLiveSteps(
              (evt.plan?.steps || []).map((s, idx) => ({
                index: idx,
                action: s.action,
                description: s.description,
                status: 'pending',
                detail: '',
              }))
            );
          } else if (evt.type === 'task_started') {
            setPhase('executing');
            if (Array.isArray(evt.steps)) setLiveSteps(evt.steps);
          } else if (evt.type === 'step_update' && evt.step) {
            setLiveSteps((prev) => {
              const next = [...prev];
              const idx = evt.step.index;
              if (idx >= 0 && idx < next.length) next[idx] = evt.step;
              else next.push(evt.step);
              return next;
            });
          } else if (evt.type === 'task_finished' && evt.result) {
            setExecutionResult(evt.result);
            setTabs(evt.result.tabs || []);
            setPhase(evt.result.success ? 'idle' : 'error');
          } else if (evt.type === 'awaiting_confirmation') {
            setPhase('awaiting_confirmation');
          }
        },
        (connected) => {
          setWsConnected(connected);
          if (!connected && !closed) {
            reconnectTimer = setTimeout(connect, 3000);
          }
        }
      );
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  const runCommand = useCallback(
    async (text, langOverride) => {
      const trimmed = (text || '').trim();
      if (!trimmed) {
        setErrorBanner('Please speak or type a command first.');
        return;
      }

      setErrorBanner(null);
      setTranscript(trimmed);
      setCommandInput(trimmed);
      setExecutionResult(null);
      setLiveSteps([]);
      setPhase('thinking');

      try {
        const res = await api.command(trimmed, langOverride || language, false);
        const plan = res.plan;
        const exec = res.execution;

        setCurrentPlan(plan);
        if (exec?.steps) setLiveSteps(exec.steps);

        if (exec?.status === 'awaiting_confirmation') {
          setPhase('awaiting_confirmation');
          setPendingConfirm({ plan, commandText: trimmed });
          if (voiceOutputEnabled && plan?.reply) {
            speakRef.current?.(plan.reply, plan.language);
          }
        } else {
          setExecutionResult(exec);
          if (exec?.tabs) setTabs(exec.tabs);
          setPhase(exec?.success === false ? 'error' : 'idle');
          if (voiceOutputEnabled && (exec?.spoken_reply || plan?.reply)) {
            speakRef.current?.(exec?.spoken_reply || plan?.reply, exec?.language || plan?.language);
          }
        }

        refreshHealthAndTabs();
      } catch (err) {
        setPhase('error');
        setErrorBanner(err?.message || 'Failed to process command. Check backend connection.');
      }
    },
    [language, refreshHealthAndTabs, voiceOutputEnabled]
  );

  const handleConfirmExecute = async () => {
    if (!pendingConfirm?.plan) return;
    const { plan } = pendingConfirm;
    setPhase('executing');
    setErrorBanner(null);
    try {
      const exec = await api.execute(plan, true);
      setPendingConfirm(null);
      setExecutionResult(exec);
      setLiveSteps(exec.steps || []);
      if (exec.tabs) setTabs(exec.tabs);
      setPhase(exec.success ? 'idle' : 'error');
      if (voiceOutputEnabled && exec.spoken_reply) {
        speakRef.current?.(exec.spoken_reply, exec.language || plan.language);
      }
      refreshHealthAndTabs();
    } catch (err) {
      setPendingConfirm(null);
      setPhase('error');
      setErrorBanner(err?.message || 'Confirmed execution failed.');
    }
  };

  const handleCancelConfirm = () => {
    setPendingConfirm(null);
    setPhase('idle');
    setExecutionResult({
      success: false,
      status: 'cancelled',
      summary: 'Sensitive action cancelled by user.',
      spoken_reply: 'Action cancelled.',
      language: currentPlan?.language || 'en',
      steps: liveSteps,
      tabs,
      results: [],
    });
  };

  const voice = useVoice({
    language,
    preferWhisper,
    onFinalTranscript: (recognizedText, detectedLang) => {
      setTranscript(recognizedText);
      setCommandInput(recognizedText);
      runCommand(recognizedText, detectedLang || language);
    },
  });

  useEffect(() => {
    speakRef.current = voice.speak;
  }, [voice.speak]);

  const orbState = useMemo(() => {
    if (voice.isListening) return 'listening';
    if (voice.isTranscribing || phase === 'thinking') return 'thinking';
    if (phase === 'awaiting_confirmation') return 'awaiting_confirmation';
    if (phase === 'executing') return 'executing';
    if (voice.isSpeaking) return 'speaking';
    if (phase === 'error') return 'error';
    return 'idle';
  }, [voice.isListening, voice.isTranscribing, voice.isSpeaking, phase]);

  const handleSubmit = (e) => {
    e.preventDefault();
    runCommand(commandInput, language);
  };

  const handleBrowserToggle = async () => {
    try {
      if (health?.browser_active) {
        await api.closeBrowser();
      } else {
        await api.launchBrowser();
      }
      await refreshHealthAndTabs();
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleSwitchTab = async (index) => {
    try {
      const res = await api.switchTab(index);
      setTabs(res.tabs || []);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleCloseTab = async (index) => {
    try {
      const res = await api.closeTab(index);
      setTabs(res.tabs || []);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleClearHistory = async () => {
    await api.clearHistory().catch(() => {});
    setHistory([]);
  };

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      {/* Top Command HUD */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#050814]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 p-[1px] shadow-[0_0_20px_rgba(34,211,238,0.3)]">
              <div className="w-full h-full rounded-[11px] bg-slate-950 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-cyan-300" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-wide text-white">VOXPILOT</h1>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  JARVIS MVP
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Voice Browser Automation · EN / HI / Hinglish
              </p>
            </div>
          </div>

          {/* Live Telemetry & Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border ${
                health
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {health ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {health ? 'API Online' : 'API Offline'}
              {wsConnected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="WebSocket live" />}
            </span>

            <button
              type="button"
              onClick={handleBrowserToggle}
              disabled={!health}
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border transition disabled:opacity-50 ${
                health?.browser_active
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/25'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-500/40'
              }`}
              title={health?.browser_active ? 'Click to close Chromium' : 'Click to launch Chromium'}
            >
              <Chrome className="w-3.5 h-3.5" />
              {health?.browser_active ? `Chromium (${tabs.length})` : 'Launch Browser'}
              {health?.browser_active && <Power className="w-3 h-3 text-rose-300 ml-0.5" />}
            </button>

            {/* Language Selector */}
            <label className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-1 rounded-lg border border-slate-800 bg-slate-900/90 text-slate-300">
              <Languages className="w-3.5 h-3.5 text-indigo-400" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Language"
                className="bg-transparent outline-none text-slate-200 cursor-pointer"
              >
                <option value="auto" className="bg-slate-900">Auto (EN/HI)</option>
                <option value="en" className="bg-slate-900">English</option>
                <option value="hi" className="bg-slate-900">Hindi / Hinglish</option>
              </select>
            </label>

            {/* STT Engine Switch */}
            <button
              type="button"
              onClick={() => setPreferWhisper((v) => !v)}
              disabled={!health?.stt_available && !preferWhisper}
              title={
                health?.stt_available
                  ? 'Switch between Browser SpeechRecognition and Groq Whisper'
                  : 'Whisper STT requires GROQ_API_KEY in backend/.env'
              }
              className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border transition disabled:opacity-50 ${
                preferWhisper
                  ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              STT: {preferWhisper ? 'Whisper' : 'WebSpeech'}
            </button>

            {/* Voice Output Toggle */}
            <button
              type="button"
              onClick={() => {
                if (voiceOutputEnabled) voice.stopSpeaking();
                setVoiceOutputEnabled((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border transition ${
                voiceOutputEnabled
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
              title="Toggle spoken voice responses"
            >
              {voiceOutputEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {voiceOutputEnabled ? 'Voice On' : 'Muted'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {/* Missing Groq key notice (non-blocking) */}
        {health && !health.groq_configured && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                <strong>GROQ_API_KEY</strong> is not configured in <code className="font-mono">backend/.env</code>.
                Running with the built-in multilingual EN/HI/Hinglish fallback planner &amp; Web Speech input. Add your key to enable Groq Llama 3.3 &amp; Whisper STT.
              </span>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {(errorBanner || voice.voiceError) && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorBanner || voice.voiceError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorBanner(null);
                voice.clearVoiceError();
              }}
              className="p-1 rounded hover:bg-rose-500/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Central Assistant Command Deck */}
        <section className="rounded-3xl border border-slate-800/90 bg-slate-900/50 backdrop-blur-xl p-5 sm:p-6 shadow-[0_20px_80px_rgba(0,0,0,0.45)] flex flex-col items-center gap-5">
          <VoiceOrb
            state={orbState}
            onClick={voice.toggleListening}
            disabled={phase === 'thinking' || phase === 'executing'}
            interimText={voice.interimText}
          />

          {/* Live Transcript & Assistant Reply */}
          {(transcript || currentPlan?.reply) && (
            <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                  Recognized Command
                </div>
                <p className="text-sm text-slate-100">{transcript || '—'}</p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-cyan-500/25">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                    VoxPilot Response
                  </span>
                  {currentPlan?.language && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300">
                      {currentPlan.language.toUpperCase()}
                    </span>
                  )}
                </div>
                <p className="text-sm text-cyan-100">
                  {executionResult?.spoken_reply || currentPlan?.reply || '—'}
                </p>
              </div>
            </div>
          )}

          {/* Typed Command Input Fallback */}
          <form onSubmit={handleSubmit} className="w-full max-w-3xl flex gap-2">
            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="Type a command in English, Hindi, or Hinglish... (e.g. 'Google par Python internships search karo')"
              className="flex-1 px-4 py-3 rounded-2xl bg-slate-950/90 border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70 focus:ring-1 focus:ring-cyan-400/40 transition"
            />
            <button
              type="submit"
              disabled={phase === 'thinking' || phase === 'executing'}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-slate-950 font-semibold text-sm hover:from-cyan-400 hover:to-sky-400 transition disabled:opacity-50 shrink-0 shadow-[0_0_25px_rgba(34,211,238,0.25)]"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Execute</span>
            </button>
          </form>

          {/* Quick Example Chips */}
          <div className="w-full max-w-3xl flex flex-wrap items-center justify-center gap-2">
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={phase === 'thinking' || phase === 'executing'}
                onClick={() => runCommand(cmd, 'auto')}
                className="text-xs px-3 py-1.5 rounded-full border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 transition disabled:opacity-50"
              >
                {cmd}
              </button>
            ))}
          </div>
        </section>

        {/* Execution Logs + Browser Results + History */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 flex flex-col gap-5">
            <ExecutionSteps plan={currentPlan} steps={liveSteps} />
            <HistoryPanel
              items={history}
              onRerun={(cmd) => runCommand(cmd, 'auto')}
              onClear={handleClearHistory}
            />
          </div>
          <div className="lg:col-span-7">
            <ResultsPanel
              execution={executionResult}
              tabs={tabs}
              onSwitchTab={handleSwitchTab}
              onCloseTab={handleCloseTab}
              onSpeak={voice.speak}
              isSpeaking={voice.isSpeaking}
              onStopSpeaking={voice.stopSpeaking}
            />
          </div>
        </section>
      </main>

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        plan={pendingConfirm?.plan}
        commandText={pendingConfirm?.commandText}
        onConfirm={handleConfirmExecute}
        onCancel={handleCancelConfirm}
        isExecuting={phase === 'executing'}
      />
    </div>
  );
}

