import { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Download,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFirebase } from '../firebase/FirebaseProvider';
import { PWAInstallButton } from './PWAInstallButton';
import { formatCurrency, formatDuration } from '../game/formulas';
import type { GameState } from '../types/game';

interface SettingsViewProps {
  state: GameState;
  onSaveNow: () => void;
  onToggleParticles: () => void;
  onToggleSound: () => void;
  onImportSaveJson: (jsonText: string) => { ok: boolean; message: string };
  onRequestReset: () => void;
  onNavigateMultiplayer: () => void;
}

export function SettingsView({
  state,
  onSaveNow,
  onToggleParticles,
  onToggleSound,
  onImportSaveJson,
  onRequestReset,
  onNavigateMultiplayer,
}: SettingsViewProps) {
  const fb = useFirebase();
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
  const secondsSinceCloudSync =
    fb.lastCloudSyncAt !== null
      ? Math.max(0, Math.floor((Date.now() - fb.lastCloudSyncAt) / 1000))
      : null;

  const syncLabel = (() => {
    switch (fb.syncStatus) {
      case 'synced':
        return fb.cloudRevision !== null ? `Synced · Rev #${fb.cloudRevision}` : 'Synced';
      case 'syncing':
        return 'Syncing to Firestore...';
      case 'offline_queued':
        return 'Offline (local save preserved; will sync on reconnect)';
      case 'needs_verification':
        return 'Verify email to unlock Cloud Save';
      case 'conflict':
        return 'Save conflict detected — choose which version to keep';
      case 'error':
        return fb.syncError || 'Cloud sync error';
      default:
        return 'Local-only guest mode (sign in for Cloud Save)';
    }
  })();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Settings</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Manage local saves, Firestore cloud synchronization, feedback preferences, and reset controls
        </p>
      </div>

      {/* Install & Offline App */}
      <PWAInstallButton variant="card" />

      {/* Cloud Save Synchronization */}
      <section
        data-testid="settings-cloud-sync-panel"
        className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              {fb.networkOnline && fb.emailVerified ? (
                <Cloud className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <CloudOff className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )}
              <span>Firebase Cloud Save</span>
            </h2>
            <p className="text-xs text-slate-300" data-testid="settings-cloud-sync-status">
              {syncLabel}
              {secondsSinceCloudSync !== null && fb.syncStatus === 'synced'
                ? ` · Updated ${formatDuration(secondsSinceCloudSync)} ago`
                : ''}
            </p>
            <p className="text-[11px] text-slate-400">
              {fb.user
                ? `Signed in as ${fb.profile?.username ?? fb.user.email ?? fb.user.uid} · Local storage remains active alongside Firestore.`
                : 'Your empire auto-saves locally every 5s. Sign in on the Multiplayer tab to back up & sync across devices.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!fb.user || !fb.emailVerified ? (
              <button
                type="button"
                data-testid="settings-open-firebase-auth"
                onClick={onNavigateMultiplayer}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {fb.user ? 'Verify Email' : 'Sign In for Cloud Save'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="settings-cloud-push"
                  disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                  onClick={() => void fb.syncNow(state, false)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-cloud-restore"
                  disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                  onClick={() => void fb.restoreCloudSave()}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Restore Cloud Save
                </button>
              </>
            )}
          </div>
        </div>

        {fb.conflict && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-white">
                  Cloud Save Conflict (Revision #{fb.conflict.cloudSnapshot.revision})
                </p>
                <p className="text-slate-300">
                  Cloud save has {formatCurrency(fb.conflict.cloudSnapshot.summary.netWorth)} net worth ({fb.conflict.cloudSnapshot.summary.totalBusinessesOwned} units), while this device has {formatCurrency(fb.conflict.localSummary.netWorth)} net worth ({fb.conflict.localSummary.totalBusinessesOwned} units).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fb.resolveConflictWithCloud}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
              >
                Use Cloud Save
              </button>
              <button
                type="button"
                onClick={() => void fb.resolveConflictWithLocal(state)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Keep Local Save &amp; Upload
              </button>
            </div>
          </div>
        )}
      </section>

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
            <h2 className="font-display text-lg font-semibold text-white">Local Save Data</h2>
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

      {/* Keyboard Shortcuts */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Keyboard Shortcuts</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Fast desktop controls across Empire operations and navigation
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-300">Collect Deal (HQ Tab)</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
              Space
            </kbd>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-300">Save Progress</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
              Ctrl / Cmd + S
            </kbd>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-slate-300">Close Drawer / Modal</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">
              Esc
            </kbd>
          </div>
        </div>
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
