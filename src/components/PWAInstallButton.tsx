import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-emerald-500" />
        <span>Offline üçin gurna (App)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Baş ekrana goş (iOS)</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#131924]">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                iPhone / iPad-da gurnamak
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                1. Safari panelindäki <strong>Paýlaş (Share)</strong> düwmesine basyň.
                <br />
                2. Aşak süýşürip <strong>Add to Home Screen</strong> saýlaň.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 cursor-pointer"
              >
                Ýap
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
