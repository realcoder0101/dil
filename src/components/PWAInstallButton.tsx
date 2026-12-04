import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getT } from '../i18n/translations';
import { AppLanguage } from '../types';

interface PWAInstallButtonProps {
  lang: AppLanguage;
  wordsCount?: number;
  textsCount?: number;
}

type DeviceTab = 'android' | 'ios' | 'desktop';

function detectDefaultTab(isIOS: boolean): DeviceTab {
  if (isIOS) return 'ios';
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) return 'android';
    if (/mobile|iphone|ipad|ipod/.test(ua)) return 'android';
  }
  return 'desktop';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  wordsCount = 0,
  textsCount = 0,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [activeDevice, setActiveDevice] = useState<DeviceTab>(() =>
    detectDefaultTab(isIOS)
  );
  const t = getT(lang);

  useEffect(() => {
    setActiveDevice(detectDefaultTab(isIOS));
  }, [isIOS]);

  useEffect(() => {
    if (!showModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showModal]);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
        <span>{isIOS ? t.topbar.installIOS : t.topbar.installApp}</span>
      </button>

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto shadow-2xl dark:border-slate-800 dark:bg-[#131924]"
          >
            {/* Mobile drag handle indicator */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />

            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3
                  id="pwa-install-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug"
                >
                  {t.topbar.installModalTitle}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.topbar.installModalSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label={t.topbar.close}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1A2232] dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Offline readiness bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>{t.topbar.installOfflineCacheLabel}</span>
              </div>
              <span className="font-mono font-semibold tabular-nums">
                {wordsCount} {t.nav.vocabulary.toLowerCase()} · {textsCount}{' '}
                {t.nav.reader.toLowerCase()}
              </span>
            </div>

            {/* Direct one-tap install when Chromium beforeinstallprompt is available */}
            {isInstallable && (
              <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2.5">
                <p className="text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
                  {t.topbar.installReadyHint}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowModal(false);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.topbar.installNowBtn}</span>
                </button>
              </div>
            )}

            {/* Responsive Device Tabs (Android / iPhone / Desktop) */}
            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => setActiveDevice('android')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeDevice === 'android'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.topbar.installAndroidTab}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('ios')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeDevice === 'ios'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.topbar.installIOSTab}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('desktop')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeDevice === 'desktop'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Monitor className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.topbar.installDesktopTab}</span>
              </button>
            </div>

            {/* Step-by-Step Mobile/Desktop Instructions */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-xs sm:text-sm text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17]/70 dark:text-slate-300 leading-relaxed">
              {activeDevice === 'android' && (
                <>
                  <p>{t.topbar.androidStep1}</p>
                  <p>{t.topbar.androidStep2}</p>
                  <p>{t.topbar.androidStep3}</p>
                </>
              )}
              {activeDevice === 'ios' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {t.topbar.iosGuideTitle}
                  </p>
                  <p>{t.topbar.iosStep1}</p>
                  <p>{t.topbar.iosStep2}</p>
                  <p>{t.topbar.iosStep3}</p>
                </>
              )}
              {activeDevice === 'desktop' && (
                <>
                  <p>{t.topbar.desktopStep1}</p>
                  <p>{t.topbar.desktopStep2}</p>
                  <p>{t.topbar.desktopStep3}</p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white cursor-pointer"
            >
              {t.topbar.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
