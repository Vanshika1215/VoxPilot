import React from 'react';
import { CheckCircle2, Circle, Loader2, XCircle, SkipForward, Shield } from 'lucide-react';

const STATUS_STYLE = {
  pending: {
    icon: Circle,
    color: 'text-slate-400',
    badge: 'bg-slate-800/80 text-slate-300 border-slate-700',
  },
  running: {
    icon: Loader2,
    color: 'text-cyan-400 animate-spin',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  },
  done: {
    icon: CheckCircle2,
    color: 'text-emerald-400',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  error: {
    icon: XCircle,
    color: 'text-rose-400',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  },
  skipped: {
    icon: SkipForward,
    color: 'text-slate-500',
    badge: 'bg-slate-800/50 text-slate-400 border-slate-700/60',
  },
};

export default function ExecutionSteps({ plan, steps = [] }) {
  const displaySteps =
    steps.length > 0
      ? steps
      : (plan?.steps || []).map((s, idx) => ({
          index: idx,
          action: s.action,
          description: s.description,
          status: 'pending',
          detail: '',
          sensitive: s.sensitive,
        }));

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 backdrop-blur-md p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-300">
            Execution Pipeline
          </h2>
        </div>
        {plan && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
              {plan.intent}
            </span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded-md border ${
                plan.planner_mode === 'groq'
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              }`}
            >
              {plan.planner_mode === 'groq' ? 'Groq AI' : 'Local Planner'}
            </span>
          </div>
        )}
      </div>

      {displaySteps.length === 0 ? (
        <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-800 rounded-xl">
          Speak or type a command to see VoxPilot&apos;s step-by-step Playwright actions here.
        </div>
      ) : (
        <ol className="space-y-2">
          {displaySteps.map((step, i) => {
            const st = STATUS_STYLE[step.status] || STATUS_STYLE.pending;
            const Icon = st.icon;
            const isSensitive = plan?.steps?.[i]?.sensitive;
            return (
              <li
                key={`${step.index}-${step.action}-${i}`}
                className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80"
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${st.color}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {step.description || step.action}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isSensitive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <Shield className="w-3 h-3" /> Sensitive
                        </span>
                      )}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                        {step.action}
                      </span>
                      <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${st.badge}`}>
                        {step.status}
                      </span>
                    </div>
                  </div>
                  {step.detail && (
                    <p className="text-xs text-slate-400 mt-1 break-words">{step.detail}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
