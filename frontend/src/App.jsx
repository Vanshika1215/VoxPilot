import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  AlertTriangle,
  Wifi,
  WifiOff,
  Globe,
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
import { HeroVoiceBrowserIllustration } from './components/Illustrations';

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

  const isBusy = phase === 'thinking' || phase === 'executing';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1E211E]">
      {/* Minimal Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E5E1D8] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#364B3B] flex items-center justify-center text-[#FAF9F6]">
              <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4" aria-hidden="true">
                <path
                  d="M4.5 10V10M7.25 6.5V13.5M10 4.5V15.5M12.75 7.5V12.5M15.5 9.5V10.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight text-[#1E211E]">VoxPilot</span>
          </div>

          {/* Controls & Telemetry */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border shrink-0 ${
                health
                  ? 'bg-[#EBF0EC] border-[#C8D6CB] text-[#364B3B]'
                  : 'bg-[#FDF0EE] border-[#F1C5C1] text-[#9E2A2B]'
              }`}
            >
              {health ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span className="hidden sm:inline">{health ? 'Connected' : 'Offline'}</span>
              {wsConnected && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#364B3B]" title="WebSocket live" />
              )}
            </span>

            <button
              type="button"
              onClick={handleBrowserToggle}
              disabled={!health}
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border transition shrink-0 disabled:opacity-50 ${
                health?.browser_active
                  ? 'bg-[#EBF0EC] border-[#C8D6CB] text-[#364B3B] hover:bg-[#DFE8E1]'
                  : 'bg-white border-[#E5E1D8] text-[#1E211E] hover:border-[#364B3B]'
              }`}
              title={health?.browser_active ? 'Click to close Chromium' : 'Click to launch Chromium'}
            >
              <Globe className="w-3 h-3" />
              <span>{health?.browser_active ? `Chromium (${tabs.length})` : 'Launch Browser'}</span>
              {health?.browser_active && <Power className="w-3 h-3 text-[#9E2A2B] ml-0.5" />}
            </button>

            <label className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-lg border border-[#E5E1D8] bg-white text-[#5F635E] shrink-0">
              <Languages className="w-3 h-3 text-[#364B3B]" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Language"
                className="bg-transparent outline-none text-[#1E211E] cursor-pointer"
              >
                <option value="auto">Auto</option>
                <option value="en">EN</option>
                <option value="hi">HI</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setPreferWhisper((v) => !v)}
              disabled={!health?.stt_available && !preferWhisper}
              title={
                health?.stt_available
                  ? 'Switch between Browser SpeechRecognition and Groq Whisper'
                  : 'Whisper STT requires GROQ_API_KEY in backend/.env'
              }
              className={`hidden md:inline-flex text-[11px] font-mono px-2.5 py-1 rounded-lg border transition shrink-0 disabled:opacity-50 ${
                preferWhisper
                  ? 'bg-[#EBF0EC] border-[#C8D6CB] text-[#364B3B]'
                  : 'bg-white border-[#E5E1D8] text-[#5F635E] hover:border-[#C8D6CB]'
              }`}
            >
              {preferWhisper ? 'Whisper' : 'WebSpeech'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (voiceOutputEnabled) voice.stopSpeaking();
                setVoiceOutputEnabled((v) => !v);
              }}
              className={`inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded-lg border transition shrink-0 ${
                voiceOutputEnabled
                  ? 'bg-white border-[#E5E1D8] text-[#1E211E] hover:border-[#364B3B]'
                  : 'bg-[#F3F1EB] border-[#E5E1D8] text-[#8C9089]'
              }`}
              title="Toggle spoken voice responses"
            >
              {voiceOutputEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#364B3B]" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{voiceOutputEnabled ? 'Voice On' : 'Muted'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-8">
        {/* Notices */}
        {health && !health.groq_configured && (
          <div className="rounded-xl border border-[#F0D59B] bg-[#FEF6E6] px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#6B4100]">
            <AlertTriangle className="w-4 h-4 text-[#8A5300] shrink-0" />
            <span>
              <strong>GROQ_API_KEY</strong> is not configured in <code className="font-mono">backend/.env</code>.
              Running with the built-in multilingual fallback planner &amp; Web Speech input.
            </span>
          </div>
        )}

        {(errorBanner || voice.voiceError) && (
          <div className="rounded-xl border border-[#F1C5C1] bg-[#FDF0EE] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#9E2A2B]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorBanner || voice.voiceError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorBanner(null);
                voice.clearVoiceError();
              }}
              className="p-1 rounded hover:bg-[#9E2A2B]/10"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Editorial Hero */}
        <section className="grid grid-cols-1 md:grid-cols-12 items-center gap-6 md:gap-10">
          <div className="md:col-span-7 space-y-3">
            <h1 className="font-serif text-4xl sm:text-5xl tracking-tight text-[#1E211E] leading-[1.08]">
              Your browser. Your voice.
            </h1>
            <p className="text-sm sm:text-base text-[#5F635E] max-w-xl leading-relaxed">
              Speak or type natural commands in English, Hindi, or Hinglish to open pages, search,
              and automate browser workflows with clarity and control.
            </p>
          </div>
          <div className="md:col-span-5 flex justify-center md:justify-end">
            <HeroVoiceBrowserIllustration className="w-full max-w-[290px] h-auto" />
          </div>
        </section>

        {/* Central Command Deck */}
        <section className="rounded-2xl border border-[#E5E1D8] bg-white p-4 sm:p-6 shadow-[0_1px_2px_rgba(30,33,30,0.04)] flex flex-col gap-4">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={voice.toggleListening}
              disabled={isBusy}
              aria-label={voice.isListening ? 'Stop voice recording' : 'Start voice command'}
              className={`h-11 w-11 rounded-xl border flex items-center justify-center transition shrink-0 disabled:opacity-50 ${
                voice.isListening
                  ? 'bg-[#364B3B] border-[#364B3B] text-white'
                  : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#364B3B] hover:border-[#364B3B]'
              }`}
              title={voice.isListening ? 'Stop listening' : 'Speak command'}
            >
              {voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="Ask VoxPilot to open a site, search, or summarize…"
              className="flex-1 h-11 px-4 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] text-sm text-[#1E211E] placeholder:text-[#8C9089] focus:outline-none focus:border-[#364B3B] focus:bg-white transition"
            />

            <button
              type="submit"
              disabled={isBusy}
              className="h-11 inline-flex items-center gap-2 px-4 sm:px-5 rounded-xl bg-[#364B3B] text-white font-medium text-sm hover:bg-[#2B3D2F] transition disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Run</span>
            </button>
          </form>

          {/* Subtle Recording Waveform & Status */}
          <VoiceOrb
            state={orbState}
            onClick={voice.toggleListening}
            disabled={isBusy}
            interimText={voice.interimText}
          />

          {/* Suggested Command Chips */}
          <div className="pt-2 border-t border-[#E5E1D8] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#8C9089] mr-1">
              Try:
            </span>
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={isBusy}
                onClick={() => runCommand(cmd, 'auto')}
                className="text-xs px-2.5 py-1 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] text-[#5F635E] hover:border-[#364B3B] hover:text-[#1E211E] transition disabled:opacity-50"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Recognized Command & VoxPilot Response */}
          {(transcript || currentPlan?.reply) && (
            <div className="pt-2 border-t border-[#E5E1D8] grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8]">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#8C9089] mb-1">
                  Command
                </div>
                <p className="text-sm text-[#1E211E]">{transcript || '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EBF0EC]/60 border border-[#C8D6CB]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#364B3B]">
                    Response
                  </span>
                  {currentPlan?.language && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#C8D6CB] text-[#364B3B]">
                      {currentPlan.language.toUpperCase()}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#1E211E]">
                  {executionResult?.spoken_reply || currentPlan?.reply || '—'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Execution Status + Browser Results + Activity History */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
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
