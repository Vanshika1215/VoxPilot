import React from 'react';
import { CheckCircle2, Circle, Loader2, XCircle, SkipForward, Shield } from 'lucide-react';
import { VoiceFlowIllustration } from './Illustrations';

const STATUS_STYLE = {
  pending: {
    icon: Circle,
    color: 'text-[#8C9089]',
    badge: 'bg-[#F3F1EB] text-[#5F635E] border-[#E5E1D8]',
  },
  running: {
    icon: Loader2,
    color: 'text-[#364B3B] animate-spin',
    badge: 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]',
  },
  done: {
    icon: CheckCircle2,
    color: 'text-[#364B3B]',
    badge: 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]',
  },
  error: {
    icon: XCircle,
    color: 'text-[#9E2A2B]',
    badge: 'bg-[#FDF0EE] text-[#9E2A2B] border-[#F1C5C1]',
  },
  skipped: {
    icon: SkipForward,
    color: 'text-[#8C9089]',
    badge: 'bg-[#F3F1EB] text-[#8C9089] border-[#E5E1D8]',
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
    <div className="rounded-2xl border border-[#E5E1D8] bg-white p-5 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#364B3B]" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#5F635E]">
            Execution Status
          </h2>
        </div>
        {plan && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#F3F1EB] text-[#1E211E] border border-[#E5E1D8]">
              {plan.intent}
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]">
              {plan.planner_mode === 'groq' ? 'Groq AI' : 'Local Planner'}
            </span>
          </div>
        )}
      </div>

      {displaySteps.length === 0 ? (
        <div className="py-5 px-4 border border-dashed border-[#E5E1D8] rounded-xl bg-[#FAF9F6] flex flex-col items-center text-center gap-2">
          <VoiceFlowIllustration className="w-32 h-20" />
          <p className="text-xs text-[#5F635E] max-w-xs">
            Speak or type a command to view step-by-step browser actions here.
          </p>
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
                className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8]"
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${st.color}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-medium text-[#1E211E] truncate">
                      {step.description || step.action}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isSensitive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FEF6E6] text-[#8A5300] border border-[#F0D59B]">
                          <Shield className="w-3 h-3" /> Sensitive
                        </span>
                      )}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white text-[#5F635E] border border-[#E5E1D8]">
                        {step.action}
                      </span>
                      <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${st.badge}`}>
                        {step.status}
                      </span>
                    </div>
                  </div>
                  {step.detail && (
                    <p className="text-xs text-[#5F635E] mt-1 break-words">{step.detail}</p>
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
