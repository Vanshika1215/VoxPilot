import React from 'react';
import { History, Play, Trash2, Shield } from 'lucide-react';

export default function HistoryPanel({ items = [], onRerun, onClear }) {
  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 backdrop-blur-md p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-400" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-300">
            Command History
          </h2>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-800 rounded-xl">
          Your executed voice and text commands will appear here.
        </div>
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-slate-100 truncate">
                    &ldquo;{item.command}&rdquo;
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                      item.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : item.status === 'awaiting_confirmation'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {item.status}
                  </span>
                  {item.needs_confirmation && (
                    <Shield className="w-3 h-3 text-amber-400" title="Required confirmation" />
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{item.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => onRerun?.(item.command)}
                className="shrink-0 p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition"
                title="Re-run command"
              >
                <Play className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
