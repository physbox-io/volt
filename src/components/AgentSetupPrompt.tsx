import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

const SETUP_PROMPT =
  'Read https://physbox.io/install-mcp.md and follow it to set up the PhysBox MCP server for me.';

/** The prompt that has a coding agent install the PhysBox MCP server, with a copy button. */
export function AgentSetupPrompt() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SETUP_PROMPT);
    } catch {
      return; // No clipboard permission: the text selects in one click instead.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3">
      <code className="flex-1 min-w-0 select-all break-words font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-200">
        {SETUP_PROMPT}
      </code>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={copied ? 'Copied' : 'Copy setup prompt'}
        title={copied ? 'Copied' : 'Copy'}
        className="shrink-0 rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
}
