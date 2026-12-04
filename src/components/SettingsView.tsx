import { useState } from 'react';
import { Download, Save, Trash2, Upload } from 'lucide-react';
import { formatDuration } from '../game/formulas';
import type { GameState } from '../types/game';

interface SettingsViewProps {
  state: GameState;
  onSaveNow: () => void;
  onToggleParticles: () => void;
  onToggleSound: () => void;
  onImportSaveJson: (jsonText: string) => { ok: boolean; message: string };
  onRequestReset: () => void;
}

export function SettingsView({
  state,
  onSaveNow,
  onToggleParticles,
  onToggleSound,
  onImportSaveJson,
  onRequestReset,
}: SettingsViewProps) {
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [exportCopied, setExportCopied] = useState(false);

  const handleExport = async () => {
    const payload = JSON.stringify(state, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setExportCopied(true);
      window.setTimeout(() => setExportCopied(false), 2500);
    } catch {
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'business-empire-save.json';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) {
      setImportFeedback({ ok: false, message: 'Paste valid save JSON before importing.' });
      return;
    }
    const res = onImportSaveJson(importText);
    setImportFeedback(res);
    if (res.ok) {
      setImportText('');
    }
  };

  const secondsSinceSave = Math.max(0, Math.floor((Date.now() - state.lastSavedAt) / 1000));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Settings</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Manage local save data, feedback preferences, and game reset controls
        </p>
      </div>

      {/* Preferences */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Preferences</h2>

        <div className="divide-y divide-slate-800/80">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Click Particle Feedback</p>
              <p className="text-xs text-slate-400">
                Show floating cash indicators when collecting revenue manually
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.particlesEnabled}
              onClick={onToggleParticles}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                state.settings.particlesEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {state.settings.particlesEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Sound Effects</p>
              <p className="text-xs text-slate-400">
                Synthesized audio tones for clicks, purchases, and prestige
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.soundEnabled}
              onClick={onToggleSound}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                state.settings.soundEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {state.settings.soundEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>
      </section>

      {/* Save & Backup */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Save Data</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Auto-saves every 5 seconds to local storage (business_empire_v2) · Last saved {formatDuration(secondsSinceSave)} ago
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onSaveNow}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save Now</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{exportCopied ? 'Copied JSON' : 'Export Save'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleImportSubmit} className="space-y-3 pt-4 border-t border-slate-800/80">
          <label htmlFor="save-import-input" className="block text-sm font-medium text-slate-200">
            Import or Recover Save JSON (supports v2 and legacy bizempire_v1)
          </label>
          <textarea
            id="save-import-input"
            rows={3}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='Paste exported save JSON here...'
            className="w-full rounded-lg border border-slate-700 bg-[#070D19] px-3.5 py-2.5 text-xs font-mono text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {importFeedback ? (
              <p className={`text-xs ${importFeedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {importFeedback.message}
              </p>
            ) : (
              <span className="text-xs text-slate-500">
                Invalid payloads are rejected without affecting your current save.
              </span>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import Save</span>
            </button>
          </div>
        </form>
      </section>

      {/* Danger Zone */}
      <section className="rounded-xl border border-rose-500/30 bg-[#0F192D] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Reset Progress</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Permanently erase your current empire, cash, and prestige points. Requires confirmation.
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          data-testid="reset-game-button"
          className="min-h-[42px] px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          <span>Reset Game</span>
        </button>
      </section>
    </div>
  );
}
