import React from 'react';
import { ExternalLink, Globe, FileText, Layers, X, Volume2, Square } from 'lucide-react';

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
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 backdrop-blur-md p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-300">
            Browser Context &amp; Results
          </h2>
        </div>
        {summary && (
          <button
            type="button"
            onClick={() => (isSpeaking ? onStopSpeaking?.() : onSpeak?.(execution?.spoken_reply || summary, execution?.language || 'en'))}
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 transition"
          >
            {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Stop Audio' : 'Speak Result'}
          </button>
        )}
      </div>

      {/* Active Page Bar */}
      {(pageUrl || pageTitle) && (
        <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-100 truncate">
              {pageTitle || 'Active Browser Page'}
            </div>
            <div className="text-xs font-mono text-cyan-400/90 truncate">{pageUrl}</div>
          </div>
          {pageUrl && pageUrl.startsWith('http') && (
            <a
              href={pageUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition"
              title="Open URL in your default browser"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      )}

      {/* Open Tabs */}
      {tabs.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-slate-400">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            Open Chromium Tabs ({tabs.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <div
                key={`${tab.index}-${tab.url}`}
                className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border text-xs transition ${
                  tab.active
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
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
                  className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-300"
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
          className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
            execution?.success === false
              ? 'bg-rose-950/30 border-rose-500/30 text-rose-200'
              : 'bg-slate-950/80 border-slate-800 text-slate-200'
          }`}
        >
          {summary}
        </div>
      )}

      {/* Structured Search Results */}
      {results.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-mono uppercase text-slate-400">
            Extracted Search Results ({results.length})
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {results.map((item, idx) => (
              <a
                key={`${item.url}-${idx}`}
                href={item.url || '#'}
                target="_blank"
                rel="noreferrer"
                className="block p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-cyan-500/40 transition group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-cyan-200 group-hover:text-cyan-100">
                    {item.title}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-500 group-hover:text-cyan-300 mt-0.5" />
                </div>
                {item.snippet && (
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.snippet}</p>
                )}
                {item.url && (
                  <p className="text-[11px] font-mono text-slate-500 mt-1 truncate">{item.url}</p>
                )}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Extracted Raw Text Preview */}
      {extracted && (
        <details className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3">
          <summary className="cursor-pointer text-xs font-mono text-slate-400 flex items-center gap-1.5 select-none">
            <FileText className="w-3.5 h-3.5 text-cyan-400" />
            Extracted Page Content ({extracted.length} chars)
          </summary>
          <pre className="mt-2.5 text-xs text-slate-300 whitespace-pre-wrap break-words max-h-48 overflow-y-auto font-sans leading-relaxed">
            {extracted}
          </pre>
        </details>
      )}

      {!summary && !pageUrl && tabs.length === 0 && (
        <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-800 rounded-xl">
          No active Chromium session yet. Run a command or click &ldquo;Launch Browser&rdquo; above.
        </div>
      )}
    </div>
  );
}
