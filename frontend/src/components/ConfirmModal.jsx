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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-slate-900 shadow-[0_0_50px_rgba(245,158,11,0.2)] p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h3 id="confirm-modal-title" className="text-base font-semibold text-slate-100">
              Safety Confirmation Required
            </h3>
            <p className="text-xs text-amber-200/90 mt-1">
              {plan.confirmation_reason || 'This task includes a sensitive or irreversible action.'}
            </p>
          </div>
        </div>

        {commandText && (
          <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
            <span className="font-mono text-slate-500 uppercase mr-2">Command:</span>
            <span>&ldquo;{commandText}&rdquo;</span>
          </div>
        )}

        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          <div className="text-[11px] font-mono uppercase text-slate-400">Planned Steps</div>
          {(plan.steps || []).map((s, idx) => (
            <div
              key={idx}
              className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                s.sensitive
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300'
              }`}
            >
              <span>
                {idx + 1}. {s.description || s.action}
              </span>
              <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                {s.action}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 text-sm hover:bg-slate-800 transition disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            {isExecuting ? 'Executing...' : 'Approve & Execute'}
          </button>
        </div>
      </div>
    </div>
  );
}
