import React from 'react';
import { ExternalLink, Globe, FileText, Layers, X, Volume2, Square } from 'lucide-react';
import { BrowserWorkspaceIllustration } from './Illustrations';

export default function ResultsPanel({
  execution,
  tabs = [],
  onSwitchTab,
  onCloseTab,
  onSpeak,
  isSpeaking,
  onStopSpeaking,
}) {
  const results = execution?.results || [];
  const extracted = execution?.extracted_text || '';
  const summary = execution?.summary || '';
  const pageUrl = execution?.page_url || '';
  const pageTitle = execution?.page_title || '';

  return (
    <div className="rounded-2xl border border-[#E5E1D8] bg-white p-5 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#364B3B]" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#5F635E]">
            Browser Context &amp; Results
          </h2>
        </div>
        {summary && (
          <button
            type="button"
            onClick={() =>
              isSpeaking
                ? onStopSpeaking?.()
                : onSpeak?.(execution?.spoken_reply || summary, execution?.language || 'en')
            }
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-[#C8D6CB] bg-[#EBF0EC] text-[#364B3B] font-medium hover:bg-[#DFE8E1] transition"
          >
            {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Stop Audio' : 'Speak Result'}
          </button>
        )}
      </div>

      {/* Active Page Bar */}
      {(pageUrl || pageTitle) && (
        <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-[#1E211E] truncate">
              {pageTitle || 'Active Browser Page'}
            </div>
            <div className="text-xs font-mono text-[#364B3B] truncate mt-0.5">{pageUrl}</div>
          </div>
          {pageUrl && pageUrl.startsWith('http') && (
            <a
              href={pageUrl?.startsWith('https://') ? pageUrl : undefined}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 p-2 rounded-lg border border-[#E5E1D8] bg-white text-[#5F635E] hover:text-[#364B3B] hover:border-[#364B3B] transition"
              title="Open URL in your default browser"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      )}

      {/* Open Tabs */}
      {tabs.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#5F635E]">
            <Layers className="w-3.5 h-3.5 text-[#364B3B]" />
            Open Chromium Tabs ({tabs.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <div
                key={`${tab.index}-${tab.url}`}
                className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border text-xs transition ${
                  tab.active
                    ? 'bg-[#EBF0EC] border-[#C8D6CB] text-[#364B3B] font-medium'
                    : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#5F635E] hover:border-[#C8D6CB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSwitchTab?.(tab.index)}
                  className="max-w-[180px] truncate text-left"
                  title={tab.url}
                >
                  {tab.index + 1}. {tab.title || tab.url}
                </button>
                <button
                  type="button"
                  onClick={() => onCloseTab?.(tab.index)}
                  className="p-0.5 rounded hover:bg-white text-[#5F635E] hover:text-[#9E2A2B]"
                  title="Close tab"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary / Outcome */}
      {summary && (
        <div
          className={`p-4 rounded-xl border text-sm leading-relaxed ${
            execution?.success === false
              ? 'bg-[#FDF0EE] border-[#F1C5C1] text-[#9E2A2B]'
              : 'bg-[#FAF9F6] border-[#E5E1D8] text-[#1E211E]'
          }`}
        >
          {summary}
        </div>
      )}

      {/* Structured Search Results */}
      {results.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#5F635E]">
            Extracted Results ({results.length})
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {results.map((item, idx) => (
              <a
                key={`${item.url}-${idx}`}
                href={item.url?.startsWith('https://') ? item.url : undefined}
                target="_blank"
                rel="noreferrer"
                className="block p-3 rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] hover:border-[#364B3B] transition group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-[#1E211E] group-hover:text-[#364B3B]">
                    {item.title}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#8C9089] group-hover:text-[#364B3B] mt-0.5" />
                </div>
                {item.snippet && (
                  <p className="text-xs text-[#5F635E] mt-1 line-clamp-2">{item.snippet}</p>
                )}
                {item.url && (
                  <p className="text-[11px] font-mono text-[#8C9089] mt-1 truncate">{item.url}</p>
                )}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Extracted Raw Text Preview */}
      {extracted && (
        <details className="rounded-xl bg-[#FAF9F6] border border-[#E5E1D8] p-3">
          <summary className="cursor-pointer text-xs font-mono text-[#5F635E] flex items-center gap-1.5 select-none">
            <FileText className="w-3.5 h-3.5 text-[#364B3B]" />
            Extracted Page Content ({extracted.length} chars)
          </summary>
          <pre className="mt-2.5 text-xs text-[#1E211E] whitespace-pre-wrap break-words max-h-48 overflow-y-auto font-sans leading-relaxed">
            {extracted}
          </pre>
        </details>
      )}

      {!summary && !pageUrl && tabs.length === 0 && (
        <div className="py-10 px-4 border border-dashed border-[#E5E1D8] rounded-xl bg-[#FAF9F6] flex flex-col items-center text-center gap-3 my-auto">
          <BrowserWorkspaceIllustration className="w-40 h-24" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#1E211E]">No active browser session</p>
            <p className="text-xs text-[#5F635E] max-w-xs">
              Run a voice or text command, or click &ldquo;Launch Browser&rdquo; in the top bar.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
