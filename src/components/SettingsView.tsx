import { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Copy,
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
import { inspectSaveImportPayload, type SaveImportPreview } from './settings/saveImportHelpers';
import {
  ConfirmDialog,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';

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
  const [pendingImport, setPendingImport] = useState<{
    jsonText: string;
    preview: SaveImportPreview;
  } | null>(null);
  const [exportCopied, setExportCopied] = useState(false);

  const triggerDownload = (payload: string) => {
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'business-empire-save.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    const payload = JSON.stringify(state, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setExportCopied(true);
      window.setTimeout(() => setExportCopied(false), 2500);
    } catch {
      triggerDownload(payload);
    }
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(state, null, 2);
    triggerDownload(payload);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const preview = inspectSaveImportPayload(importText);
    if (!preview.valid) {
      setImportFeedback({
        ok: false,
        message: preview.error || 'Paste valid save JSON before importing.',
      });
      return;
    }
    setImportFeedback(null);
    setPendingImport({ jsonText: importText, preview });
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const res = onImportSaveJson(pendingImport.jsonText);
    setImportFeedback(res);
    setPendingImport(null);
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

  const syncTone =
    fb.syncStatus === 'synced'
      ? 'positive'
      : fb.syncStatus === 'conflict' || fb.syncStatus === 'needs_verification'
        ? 'warning'
        : fb.syncStatus === 'error'
          ? 'negative'
          : 'neutral';

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Settings"
        subtitle="Manage local saves, Firestore cloud synchronization, feedback preferences, and reset controls."
      />

      {/* Install & Offline App */}
      <PWAInstallButton variant="card" />

      {/* Cloud Save Synchronization */}
      <SectionCard testId="settings-cloud-sync-panel" contentClassName="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
                {fb.networkOnline && fb.emailVerified ? (
                  <Cloud className="w-4 h-4 text-[var(--status-positive)]" aria-hidden="true" />
                ) : (
                  <CloudOff className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                )}
                <span>Firebase Cloud Save</span>
              </h2>
              <StatusBadge
                label={fb.syncStatus === 'synced' ? 'Connected' : fb.networkOnline ? 'Local Mode' : 'Offline'}
                tone={syncTone}
              />
            </div>

            <p className="text-xs text-[var(--text-primary)]" data-testid="settings-cloud-sync-status">
              {syncLabel}
              {secondsSinceCloudSync !== null && fb.syncStatus === 'synced'
                ? ` · Updated ${formatDuration(secondsSinceCloudSync)} ago`
                : ''}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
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
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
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
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#22DFA6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)] text-[#080F20] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-cloud-restore"
                  disabled={fb.syncStatus === 'syncing' || !fb.networkOnline}
                  onClick={() => void fb.restoreCloudSave()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] disabled:opacity-50 text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Restore Cloud Save
                </button>
              </>
            )}
          </div>
        </div>

        {fb.conflict && (
          <div className="rounded-lg border border-[#EAB45B]/45 bg-[#EAB45B]/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-[var(--status-warning)]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">
                  Cloud Save Conflict (Revision #{fb.conflict.cloudSnapshot.revision})
                </p>
                <p className="text-[var(--text-secondary)]">
                  Cloud save has {formatCurrency(fb.conflict.cloudSnapshot.summary.netWorth)} net worth ({fb.conflict.cloudSnapshot.summary.totalBusinessesOwned} units), while this device has {formatCurrency(fb.conflict.localSummary.netWorth)} net worth ({fb.conflict.localSummary.totalBusinessesOwned} units).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fb.resolveConflictWithCloud}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Use Cloud Save
              </button>
              <button
                type="button"
                onClick={() => void fb.resolveConflictWithLocal(state)}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#22DFA6] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Keep Local Save &amp; Upload
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Preferences */}
      <SectionCard title="Preferences">
        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Click Particle Feedback
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Show floating cash indicators when collecting revenue manually
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.particlesEnabled}
              onClick={onToggleParticles}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                state.settings.particlesEnabled
                  ? 'bg-[var(--accent-emerald)] text-[#080F20]'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
              }`}
            >
              {state.settings.particlesEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Sound Effects</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Synthesized audio tones for clicks, purchases, and prestige
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.soundEnabled}
              onClick={onToggleSound}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                state.settings.soundEnabled
                  ? 'bg-[var(--accent-emerald)] text-[#080F20]'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
              }`}
            >
              {state.settings.soundEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>
      </SectionCard>

      {/* Save & Backup */}
      <SectionCard contentClassName="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Local Save Data
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Auto-saves every 5 seconds to local storage (business_empire_v2) · Last saved{' '}
              {formatDuration(secondsSinceSave)} ago
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSaveNow}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save Now</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportCopied ? 'Copied JSON' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              data-testid="export-download-json-btn"
              onClick={handleDownloadJson}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download .json</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleImportSubmit} className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
          <label
            htmlFor="save-import-input"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            Import or Recover Save JSON (supports v2 and legacy bizempire_v1)
          </label>
          <textarea
            id="save-import-input"
            rows={3}
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              if (importFeedback) setImportFeedback(null);
            }}
            placeholder="Paste exported save JSON here..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent-blue)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {importFeedback ? (
              <p
                role="status"
                data-testid="settings-import-feedback"
                className={`text-xs font-medium ${
                  importFeedback.ok ? 'text-[var(--status-positive)]' : 'text-[var(--status-negative)]'
                }`}
              >
                {importFeedback.message}
              </p>
            ) : (
              <span className="text-xs text-[var(--text-secondary)]">
                Valid JSON shows an overwrite preview before replacing your current save.
              </span>
            )}
            <button
              type="submit"
              data-testid="settings-import-submit"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Inspect &amp; Import Save</span>
            </button>
          </div>
        </form>
      </SectionCard>

      {/* Keyboard Shortcuts */}
      <SectionCard
        title="Keyboard Shortcuts"
        description="Fast desktop controls across Empire operations and navigation"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[var(--text-primary)]">Collect Deal (HQ Tab)</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)]">
              Space
            </kbd>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[var(--text-primary)]">Save Progress</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)]">
              Ctrl / Cmd + S
            </kbd>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[var(--text-primary)]">Close Drawer / Modal</span>
            <kbd className="font-mono-num px-2 py-0.5 rounded bg-[var(--surface-card)] text-[var(--text-primary)] border border-[var(--border-subtle)]">
              Esc
            </kbd>
          </div>
        </div>
      </SectionCard>

      {/* Danger Zone */}
      <section className="rounded-xl border border-[#F16B75]/35 bg-[var(--surface-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Reset Progress
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Permanently erase your current empire, cash, and prestige points. Requires confirmation.
          </p>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          data-testid="reset-game-button"
          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#F16B75]/15 hover:bg-[#F16B75]/25 text-[var(--status-negative)] border border-[#F16B75]/40 text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          <span>Reset Game</span>
        </button>
      </section>

      {pendingImport && (
        <ConfirmDialog
          testId="confirm-import-save-dialog"
          title="Overwrite Current Save?"
          titleId="confirm-import-save-title"
          subtitle="Review the parsed save summary below before replacing your active empire."
          accentBorderClass="border-[#EAB45B]/45"
          icon={
            <div className="w-10 h-10 rounded-xl bg-[#EAB45B]/15 border border-[#EAB45B]/35 flex items-center justify-center text-[var(--status-warning)]">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          onClose={() => setPendingImport(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-card)] text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-import-save-btn"
                onClick={handleConfirmImport}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#22DFA6] text-sm font-bold text-[#080F20] transition-colors cursor-pointer"
              >
                Confirm &amp; Overwrite Save
              </button>
            </>
          }
        >
          <dl className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] divide-y divide-[var(--border-subtle)] text-xs">
            <div className="px-3.5 py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Payload Format</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)]">
                {pendingImport.preview.versionLabel}
              </dd>
            </div>
            <div className="px-3.5 py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Cash Balance</dt>
              <dd className="font-mono-num font-semibold text-[var(--status-positive)]">
                {formatCurrency(pendingImport.preview.cash)}
              </dd>
            </div>
            <div className="px-3.5 py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Lifetime Earnings</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)]">
                {formatCurrency(pendingImport.preview.lifetimeEarnings)}
              </dd>
            </div>
            <div className="px-3.5 py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Prestige Points</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {pendingImport.preview.prestigePoints.toLocaleString()}
              </dd>
            </div>
            <div className="px-3.5 py-2 flex items-center justify-between gap-2">
              <dt className="text-[var(--text-secondary)]">Businesses Owned</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)]">
                {pendingImport.preview.businessesOwned.toLocaleString()} units
              </dd>
            </div>
          </dl>
        </ConfirmDialog>
      )}
    </div>
  );
}
