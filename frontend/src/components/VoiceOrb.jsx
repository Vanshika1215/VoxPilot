import React from 'react';
import { Mic, MicOff, Loader2, Volume2, ShieldAlert, Cpu } from 'lucide-react';

const STATE_THEMES = {
  idle: {
    ring: 'border-cyan-400/30',
    glow: 'from-cyan-500/25 via-sky-500/15 to-indigo-600/20',
    core: 'from-slate-900 via-cyan-950/80 to-slate-900 border-cyan-400/50 text-cyan-300',
    label: 'Ready for voice or text command',
    badge: 'STANDBY',
    badgeColor: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  listening: {
    ring: 'border-rose-400/60',
    glow: 'from-rose-500/35 via-fuchsia-500/20 to-cyan-500/20',
    core: 'from-rose-950/90 via-slate-900 to-rose-950/90 border-rose-400 text-rose-200',
    label: 'Listening... speak in English, Hindi or Hinglish',
    badge: 'LISTENING',
    badgeColor: 'text-rose-300 border-rose-500/40 bg-rose-500/15',
  },
  thinking: {
    ring: 'border-indigo-400/60',
    glow: 'from-indigo-500/35 via-violet-500/20 to-cyan-500/20',
    core: 'from-indigo-950/90 via-slate-900 to-indigo-950/90 border-indigo-400 text-indigo-200',
    label: 'Analyzing intent & building browser plan...',
    badge: 'PLANNING',
    badgeColor: 'text-indigo-300 border-indigo-500/40 bg-indigo-500/15',
  },
  executing: {
    ring: 'border-amber-400/60',
    glow: 'from-amber-500/30 via-cyan-500/20 to-sky-500/20',
    core: 'from-amber-950/70 via-slate-900 to-cyan-950/80 border-amber-400 text-amber-200',
    label: 'Controlling Chromium via Playwright...',
    badge: 'EXECUTING',
    badgeColor: 'text-amber-300 border-amber-500/40 bg-amber-500/15',
  },
  speaking: {
    ring: 'border-emerald-400/60',
    glow: 'from-emerald-500/30 via-teal-500/20 to-cyan-500/20',
    core: 'from-emerald-950/80 via-slate-900 to-teal-950/80 border-emerald-400 text-emerald-200',
    label: 'Speaking response...',
    badge: 'SPEAKING',
    badgeColor: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15',
  },
  awaiting_confirmation: {
    ring: 'border-amber-400/80',
    glow: 'from-amber-500/40 via-orange-500/25 to-rose-500/20',
    core: 'from-amber-950/90 via-slate-900 to-orange-950/90 border-amber-400 text-amber-200',
    label: 'Waiting for safety confirmation',
    badge: 'CONFIRMATION',
    badgeColor: 'text-amber-200 border-amber-400/50 bg-amber-500/20',
  },
  error: {
    ring: 'border-red-400/60',
    glow: 'from-red-500/30 via-rose-500/20 to-slate-900',
    core: 'from-red-950/80 via-slate-900 to-red-950/80 border-red-400 text-red-200',
    label: 'Action encountered an issue',
    badge: 'ATTENTION',
    badgeColor: 'text-red-300 border-red-500/40 bg-red-500/15',
  },
};

export default function VoiceOrb({ state = 'idle', onClick, disabled = false, interimText = '' }) {
  const theme = STATE_THEMES[state] || STATE_THEMES.idle;
  const isBusy = state === 'thinking' || state === 'executing';

  return (
    <div className="flex flex-col items-center justify-center py-3 select-none">
      <div className="relative flex items-center justify-center w-44 h-44 sm:w-48 sm:h-48">
        {/* Outer reactive aura */}
        <div
          className={`absolute inset-0 rounded-full bg-gradient-to-tr ${theme.glow} blur-2xl transition-all duration-500 ${
            state === 'listening' || state === 'executing' ? 'animate-pulse-glow scale-110' : 'opacity-70'
          }`}
        />

        {/* Orbital dashed ring 1 */}
        <div
          className={`absolute inset-2 rounded-full border border-dashed ${theme.ring} animate-spin-slow`}
        />

        {/* Orbital ring 2 */}
        <div
          className={`absolute inset-5 rounded-full border ${theme.ring} opacity-60 animate-spin-reverse`}
          style={{ borderTopColor: 'transparent', borderLeftColor: 'transparent' }}
        />

        {/* Ping ripple when listening */}
        {state === 'listening' && (
          <div className="absolute inset-4 rounded-full border-2 border-rose-400/50 animate-ping" />
        )}

        {/* Interactive core button */}
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={state === 'listening' ? 'Stop voice recording' : 'Start voice command'}
          className={`relative z-10 w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 bg-gradient-to-b ${theme.core} shadow-[0_0_40px_rgba(34,211,238,0.2)] flex flex-col items-center justify-center gap-1.5 transition-all duration-300 hover:scale-105 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          {state === 'listening' ? (
            <MicOff className="w-8 h-8 animate-pulse" />
          ) : isBusy ? (
            <Loader2 className="w-8 h-8 animate-spin" />
          ) : state === 'speaking' ? (
            <Volume2 className="w-8 h-8 animate-pulse" />
          ) : state === 'awaiting_confirmation' ? (
            <ShieldAlert className="w-8 h-8" />
          ) : state === 'executing' ? (
            <Cpu className="w-8 h-8" />
          ) : (
            <Mic className="w-8 h-8" />
          )}
          <span className="text-[10px] font-mono tracking-[0.2em] uppercase opacity-90">
            {state === 'listening' ? 'Stop' : 'Speak'}
          </span>
        </button>
      </div>

      {/* Status pill & subtitle */}
      <div className="mt-2 flex flex-col items-center text-center gap-1.5 max-w-md px-4">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono tracking-wider border ${theme.badgeColor}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
          {theme.badge}
        </span>
        <p className="text-xs sm:text-sm text-slate-300/90 min-h-[1.25rem]">
          {interimText ? (
            <span className="text-cyan-200 font-medium">“{interimText}”</span>
          ) : (
            theme.label
          )}
        </p>
      </div>
    </div>
  );
}
