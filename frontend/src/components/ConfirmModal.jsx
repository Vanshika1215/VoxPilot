import React, { useEffect } from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';

export default function ConfirmModal({ open, plan, commandText, onConfirm, onCancel, isExecuting }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !isExecuting) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isExecuting, onCancel]);

  if (!open || !plan) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E211E]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E1D8] bg-white shadow-xl p-6 flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-[#FEF6E6] border border-[#F0D59B] text-[#8A5300] shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 id="confirm-modal-title" className="text-base font-semibold text-[#1E211E]">
              Safety Confirmation Required
            </h3>
            <p className="text-xs text-[#5F635E] mt-1 leading-relaxed">
              {plan.confirmation_reason || 'This task includes a sensitive or irreversible action.'}
            </p>
          </div>
        </div>

        {commandText && (
          <div className="px-3 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] text-xs text-[#1E211E]">
            <span className="font-mono text-[11px] text-[#5F635E] uppercase mr-2">Command:</span>
            <span>&ldquo;{commandText}&rdquo;</span>
          </div>
        )}

        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#5F635E]">
            Planned Steps
          </div>
          {(plan.steps || []).map((s, idx) => (
            <div
              key={idx}
              className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                s.sensitive
                  ? 'bg-[#FEF6E6] border-[#F0D59B] text-[#6B4100]'
                  : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#1E211E]'
              }`}
            >
              <span>
                {idx + 1}. {s.description || s.action}<code className="block break-all">{s.action} {JSON.stringify(s.args)}</code>
              </span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white border border-[#E5E1D8] text-[#5F635E]">
                {s.action}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E1D8]">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E5E1D8] bg-white text-[#1E211E] text-sm font-medium hover:bg-[#F3F1EB] transition disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#364B3B] text-white font-medium text-sm hover:bg-[#2B3D2F] transition disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {isExecuting ? 'Executing…' : 'Approve & Execute'}
          </button>
        </div>
      </div>
    </div>
  );
}
