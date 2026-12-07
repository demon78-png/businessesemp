import { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ConfirmDialog, SectionCard, StatusBadge } from './ui';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const iosGuideModal = showIOSGuide ? (
    <ConfirmDialog
      testId="pwa-ios-guide-modal"
      title={isIOS ? 'Install on iPhone / iPad' : 'Install on Your Phone'}
      titleId="pwa-ios-guide-title"
      subtitle="Add Business Empire to your home screen"
      maxWidthClass="max-w-sm"
      icon={
        <div className="w-9 h-9 rounded-lg bg-[#D6AD55]/14 border border-[#D6AD55]/35 flex items-center justify-center text-[var(--accent-gold)] shrink-0">
          <Smartphone className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      onClose={() => setShowIOSGuide(false)}
      footer={
        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full py-2.5 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
        >
          Got It
        </button>
      }
    >
      <ol className="space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
        <li className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
          <span className="font-mono-num font-bold text-[var(--accent-gold)] shrink-0">1.</span>
          <span>
            <strong className="text-[var(--text-primary)]">iPhone / iPad (Safari):</strong> Tap the{' '}
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
              <Share className="w-3.5 h-3.5 text-[var(--accent-blue)] inline" aria-hidden="true" /> Share
            </span>{' '}
            button in Safari&apos;s toolbar, then tap{' '}
            <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
          </span>
        </li>
        {!isIOS && (
          <li className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
            <span className="font-mono-num font-bold text-[var(--accent-gold)] shrink-0">2.</span>
            <span>
              <strong className="text-[var(--text-primary)]">Android (Chrome):</strong> Tap the{' '}
              <strong className="text-[var(--text-primary)]">⋮ menu</strong> in the top-right corner, then tap{' '}
              <strong className="text-[var(--text-primary)]">Add to Home screen</strong> or{' '}
              <strong className="text-[var(--text-primary)]">Install app</strong>.
            </span>
          </li>
        )}
      </ol>
    </ConfirmDialog>
  ) : null;

  if (variant === 'compact') {
    if (isInstalled) return null;

    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          data-testid="pwa-install-button"
          aria-label="Install Business Empire App"
          className="min-h-[38px] md:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            data-testid="pwa-ios-install-button"
            aria-label="Install Business Empire on iOS"
            className="min-h-[38px] md:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#38A9F4]/40 bg-[#38A9F4]/15 hover:bg-[#38A9F4]/25 text-[var(--accent-blue)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Install</span>
          </button>
          {iosGuideModal}
        </>
      );
    }

    return null;
  }

  // Card variant for SettingsView
  return (
    <SectionCard testId="settings-pwa-panel">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
              <span>Mobile &amp; Offline App (PWA)</span>
            </h2>
            <StatusBadge
              label={isOnline ? 'Online Cache Ready' : 'Offline Mode'}
              tone={isOnline ? 'positive' : 'warning'}
            />
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {isInstalled
              ? 'Installed in standalone app mode with cached assets for offline play.'
              : 'Install Business Empire on your phone or desktop home screen to play full-screen and offline.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isInstalled ? (
            <StatusBadge
              testId="settings-pwa-installed-badge"
              label="App Installed"
              tone="positive"
              icon={<CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              className="px-3.5 py-2"
            />
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              data-testid="settings-pwa-install-button"
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              data-testid="settings-pwa-ios-guide-button"
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Share className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install on iOS</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              data-testid="settings-pwa-manual-guide-button"
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mobile Install Steps</span>
            </button>
          )}
        </div>
      </div>
      {iosGuideModal}
    </SectionCard>
  );
}
