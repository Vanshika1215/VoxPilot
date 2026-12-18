import React from 'react';
import { Loader2, Volume2, ShieldAlert } from 'lucide-react';

const STATE_CONFIG = {
  idle: {
    label: 'Ready for voice or text command',
    badge: 'Ready',
    badgeClass: 'bg-[#F3F1EB] text-[#5F635E] border-[#E5E1D8]',
    dotClass: 'bg-[#8C9089]',
  },
  listening: {
    label: 'Listening — speak in English, Hindi, or Hinglish',
    badge: 'Listening',
    badgeClass: 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]',
    dotClass: 'bg-[#364B3B] animate-pulse',
  },
  thinking: {
    label: 'Analyzing intent and planning browser actions…',
    badge: 'Planning',
    badgeClass: 'bg-[#F3F1EB] text-[#1E211E] border-[#D8D3C8]',
    dotClass: 'bg-[#364B3B]',
  },
  executing: {
    label: 'Running browser actions…',
    badge: 'Executing',
    badgeClass: 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]',
    dotClass: 'bg-[#364B3B] animate-pulse',
  },
  speaking: {
    label: 'Speaking response…',
    badge: 'Speaking',
    badgeClass: 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]',
    dotClass: 'bg-[#364B3B]',
  },
  awaiting_confirmation: {
    label: 'Confirmation required before proceeding',
    badge: 'Confirmation',
    badgeClass: 'bg-[#FEF6E6] text-[#8A5300] border-[#F0D59B]',
    dotClass: 'bg-[#B76E00]',
  },
  error: {
    label: 'Action encountered an issue',
    badge: 'Attention',
    badgeClass: 'bg-[#FDF0EE] text-[#9E2A2B] border-[#F1C5C1]',
    dotClass: 'bg-[#9E2A2B]',
  },
};

const WAVE_DELAYS = ['0ms', '120ms', '240ms', '360ms', '180ms', '90ms', '270ms'];

export default function VoiceOrb({ state = 'idle', onClick, disabled = false, interimText = '' }) {
  const cfg = STATE_CONFIG[state] || STATE_CONFIG.idle;
  const isListening = state === 'listening';
  const isBusy = state === 'thinking' || state === 'executing';

  return (
    <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={isListening ? 'Stop voice recording' : 'Start voice command'}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition shrink-0 disabled:opacity-50 ${cfg.badgeClass}`}
        >
          {isBusy ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : state === 'speaking' ? (
            <Volume2 className="w-3 h-3" />
          ) : state === 'awaiting_confirmation' ? (
            <ShieldAlert className="w-3 h-3" />
          ) : (
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
          )}
          {cfg.badge}
        </button>

        {/* Subtle recording waveform */}
        {isListening && (
          <div className="flex items-center gap-[3px] h-4 px-1" aria-hidden="true">
            {WAVE_DELAYS.map((delay, idx) => (
              <span
                key={idx}
                className="w-[2.5px] h-3.5 rounded-full bg-[#364B3B] origin-center animate-wave-bar"
                style={{ animationDelay: delay }}
              />
            ))}
          </div>
        )}

        <p className="text-xs text-[#5F635E] truncate">
          {interimText ? (
            <span className="text-[#1E211E] font-medium">&ldquo;{interimText}&rdquo;</span>
          ) : (
            cfg.label
          )}
        </p>
      </div>
    </div>
  );
}
