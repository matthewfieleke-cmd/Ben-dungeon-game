import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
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
        onClick={install}
        className="min-h-[48px] px-4 py-3 rounded-md bg-[#161a22]/92 hover:bg-[#222834] border border-[#e59a38]/40 text-[#fde68a] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59a38]"
      >
        <img
          src="./pwa-192x192.png"
          alt=""
          referrerPolicy="no-referrer"
          className="w-6 h-6 rounded object-cover border border-[#e59a38]/40"
        />
        <span>Install App</span>
        <Download className="w-4 h-4 text-[#e59a38]" />
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[48px] px-4 py-3 rounded-md bg-[#161a22]/92 hover:bg-[#222834] border border-[#e59a38]/40 text-[#fde68a] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59a38]"
        >
          <img
            src="./pwa-192x192.png"
            alt=""
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded object-cover border border-[#e59a38]/40"
          />
          <span>Install on iOS</span>
          <Share className="w-4 h-4 text-[#e59a38]" />
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Install Emberclutch on iPhone or iPad"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#e2d6c2]/20 bg-[#14171d] p-5 text-[#f0eae0] shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="./pwa-192x192.png"
                    alt="Emberclutch App Icon"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl border border-[#e59a38]/40 shadow-md"
                  />
                  <div>
                    <h3 className="text-base font-bold text-[#fde68a]">Install Emberclutch</h3>
                    <p className="text-xs text-[#9a958b]">Play full-screen from your Home Screen</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1.5 rounded text-[#9a958b] hover:text-[#f0eae0] hover:bg-white/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-xs text-[#d6cfc2] leading-relaxed list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#f0eae0]">Share</strong> button in your Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#fde68a]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] text-[#111318] font-semibold text-sm cursor-pointer transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
