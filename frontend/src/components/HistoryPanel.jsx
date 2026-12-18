import React from 'react';
import { History, Play, Trash2, Shield } from 'lucide-react';

export default function HistoryPanel({ items = [], onRerun, onClear }) {
  return (
    <div className="rounded-2xl border border-[#E5E1D8] bg-white p-5 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#364B3B]" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#5F635E]">
            Activity History
          </h2>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-xs text-[#5F635E] hover:text-[#9E2A2B] transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-xs text-[#5F635E] py-6 text-center border border-dashed border-[#E5E1D8] rounded-xl bg-[#FAF9F6]">
          Your executed voice and text commands will appear here.
        </div>
      ) : (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-[#1E211E] truncate">
                    &ldquo;{item.command}&rdquo;
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                      item.status === 'completed'
                        ? 'bg-[#EBF0EC] text-[#364B3B] border-[#C8D6CB]'
                        : item.status === 'awaiting_confirmation'
                        ? 'bg-[#FEF6E6] text-[#8A5300] border-[#F0D59B]'
                        : 'bg-[#FDF0EE] text-[#9E2A2B] border-[#F1C5C1]'
                    }`}
                  >
                    {item.status}
                  </span>
                  {item.needs_confirmation && (
                    <Shield className="w-3 h-3 text-[#8A5300]" title="Required confirmation" />
                  )}
                </div>
                <p className="text-[11px] text-[#5F635E] mt-1 line-clamp-1">{item.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => onRerun?.(item.command)}
                className="shrink-0 p-1.5 rounded-lg border border-[#E5E1D8] bg-white text-[#5F635E] hover:text-[#364B3B] hover:border-[#364B3B] transition"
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
