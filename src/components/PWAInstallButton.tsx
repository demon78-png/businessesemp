import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  const iosGuideModal = showIOSGuide ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-ios-guide-title"
      data-testid="pwa-ios-guide-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowIOSGuide(false);
      }}
    >
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#0F192D] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-400 shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pwa-ios-guide-title" className="font-display text-base font-bold text-white">
                {isIOS ? 'Install on iPhone / iPad' : 'Install on Your Phone'}
              </h3>
              <p className="text-xs text-slate-400">Add Business Empire to your home screen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="Close install instructions"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-slate-200 leading-relaxed">
          <li className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
            <span className="font-mono-num font-bold text-amber-400 shrink-0">1.</span>
            <span>
              <strong className="text-white">iPhone / iPad (Safari):</strong> Tap the{' '}
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <Share className="w-3.5 h-3.5 text-blue-400 inline" aria-hidden="true" /> Share
              </span>{' '}
              button in Safari&apos;s toolbar, then tap{' '}
              <strong className="text-white">Add to Home Screen</strong>.
            </span>
          </li>
          {!isIOS && (
            <li className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
              <span className="font-mono-num font-bold text-amber-400 shrink-0">2.</span>
              <span>
                <strong className="text-white">Android (Chrome):</strong> Tap the{' '}
                <strong className="text-white">⋮ menu</strong> in the top-right corner, then tap{' '}
                <strong className="text-white">Add to Home screen</strong> or{' '}
                <strong className="text-white">Install app</strong>.
              </span>
            </li>
          )}
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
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
          className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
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
            className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-500/40 bg-blue-600/20 hover:bg-blue-600/30 text-blue-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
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
    <section
      data-testid="settings-pwa-panel"
      className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-400" aria-hidden="true" />
            <span>Mobile &amp; Offline App (PWA)</span>
          </h2>
          <p className="text-xs text-slate-300">
            {isInstalled
              ? 'Installed in standalone app mode with cached assets for offline play.'
              : 'Install Business Empire on your phone or desktop home screen to play full-screen and offline.'}
          </p>
          <p className="text-[11px] text-slate-400">
            Connection: {isOnline ? 'Online · Offline cache ready' : 'Offline · Running from cached assets'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isInstalled ? (
            <span
              data-testid="settings-pwa-installed-badge"
              className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>App Installed</span>
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              data-testid="settings-pwa-install-button"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              data-testid="settings-pwa-ios-guide-button"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Share className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install on iOS</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              data-testid="settings-pwa-manual-guide-button"
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mobile Install Steps</span>
            </button>
          )}
        </div>
      </div>
      {iosGuideModal}
    </section>
  );
}
