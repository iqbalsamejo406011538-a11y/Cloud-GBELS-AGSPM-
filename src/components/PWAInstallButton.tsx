import React, { useState } from 'react';
import { Smartphone, Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false, className = '' }) => {
  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canNativeInstall) {
      const outcome = await promptInstall();
      if (outcome !== 'unavailable') return;
    }
    setShowGuide(true);
  };

  return (
    <div className={`relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 text-xs font-bold shadow-2xs transition-colors cursor-pointer'
            : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer'
        }
        title="Install GBELS AGSPM as a Mobile App for background sync & offline launch"
      >
        {canNativeInstall ? <Download size={14} /> : <Smartphone size={14} />}
        <span className={compact ? 'hidden md:inline' : ''}>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-3 text-left">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Install GBELS AGSPM Mobile App</h4>
                  <p className="text-[11px] text-slate-500">Works offline + auto-syncs Drive</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-slate-700 space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3 list-decimal list-inside">
                <li>
                  Tap the <Share2 size={12} className="inline text-blue-600 mx-0.5" /> <strong>Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> — launch GBELS AGSPM directly from your home screen.
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-slate-700 space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3 list-decimal list-inside">
                <li>Open Chrome&apos;s top-right <strong>⋮ Menu</strong> on your phone.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm <strong>Install</strong> to run GBELS AGSPM offline and trigger background Drive sync on reconnect.</li>
              </ol>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  import('../lib/androidApkBuilder')
                    .then(mod => mod.downloadAndroidApkProjectKit())
                    .catch(() => {});
                }}
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Download size={13} />
                <span>Download Android APK Project Kit (.zip)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
