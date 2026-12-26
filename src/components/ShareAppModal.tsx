import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  MessageCircle,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AppUser, InstitutionalSettings } from '../types';
import { buildDeviceShareUrl } from '../lib/auth';
import {
  downloadAndroidApkProjectKit,
  getAppShareBaseUrl,
  getPwaBuilderUrl
} from '../lib/androidApkBuilder';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface ShareAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: AppUser | null;
  settings: InstitutionalSettings;
  initialSection?: 'share' | 'apk';
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  settings,
  initialSection = 'share'
}) => {
  const [section, setSection] = useState<'share' | 'apk'>(initialSection);
  const [allowOneTapLogin, setAllowOneTapLogin] = useState<boolean>(false);
  const [copiedMode, setCopiedMode] = useState<'sync' | 'plain' | null>(null);
  const [kitDownloaded, setKitDownloaded] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
    }
  }, [isOpen, initialSection]);

  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();

  const baseAppUrl = useMemo(() => getAppShareBaseUrl(), [isOpen]);

  const deviceShareUrl = useMemo(() => {
    if (!isOpen) return baseAppUrl;
    return buildDeviceShareUrl({
      baseUrl: baseAppUrl,
      includeAutoLoginUser: allowOneTapLogin ? currentUser || null : null,
      schoolSummary: {
        schoolName: settings.schoolName,
        shortName: settings.shortName,
        semisCode: settings.semisCode,
        schoolAddress: settings.schoolAddress,
        latitude: settings.latitude,
        longitude: settings.longitude
      }
    });
  }, [isOpen, baseAppUrl, allowOneTapLogin, currentUser, settings]);

  const whatsappSyncHref = useMemo(() => {
    const label = allowOneTapLogin
      ? `Open ${settings.shortName || 'GBELS AGSPM'} & auto sign in (@${currentUser?.username || 'user'}):`
      : `Open ${settings.shortName || 'GBELS AGSPM'} & sign in on your device:`;
    return `https://wa.me/?text=${encodeURIComponent(`${label}\n${deviceShareUrl}`)}`;
  }, [allowOneTapLogin, currentUser?.username, deviceShareUrl, settings.shortName]);

  const pwaBuilderHref = useMemo(() => getPwaBuilderUrl(baseAppUrl), [baseAppUrl]);

  if (!isOpen) return null;

  const handleCopy = async (text: string, mode: 'sync' | 'plain') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${settings.shortName || 'GBELS AGSPM'} School Portal`,
          text: allowOneTapLogin
            ? `Open ${settings.shortName || 'GBELS AGSPM'} on this device and auto sign in as @${currentUser?.username || ''}`
            : `Open ${settings.shortName || 'GBELS AGSPM'} on this device and sign in with your account.`,
          url: deviceShareUrl
        });
        return;
      } catch {
        // User cancelled or share unsupported for hash URL -> fallback to copy
      }
    }
    handleCopy(deviceShareUrl, 'sync');
  };

  const handleInstallAppClick = async () => {
    if (canNativeInstall) {
      await promptInstall();
    }
  };

  const handleDownloadApkKit = () => {
    downloadAndroidApkProjectKit(settings);
    setKitDownloaded(true);
    window.setTimeout(() => setKitDownloaded(false), 3000);
  };

  return (
    <div
      className="no-print fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share App and Android APK"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-300 shrink-0">
              {section === 'share' ? <Share2 size={18} /> : <Smartphone size={18} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Share App &amp; Multi-Device Login / Android APK
              </h3>
              <p className="text-xs text-slate-300 truncate">
                {settings.shortName || 'GBELS AGSPM'} · {currentUser ? `@${currentUser.username}` : 'School Portal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Segmented Switch */}
        <div className="px-5 pt-4 bg-white">
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
            <button
              type="button"
              onClick={() => setSection('share')}
              className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                section === 'share'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Share2 size={14} />
              <span>Share &amp; Login on Other Device</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('apk')}
              className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                section === 'apk'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone size={14} />
              <span>Android App &amp; APK Kit</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
          {section === 'share' ? (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Scannable QR */}
                <div className="md:col-span-4 flex flex-col items-center justify-center bg-white border border-slate-200 rounded-xl p-3">
                  <QRCodeSVG value={deviceShareUrl} size={136} level="M" />
                  <span className="mt-2 text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                    <QrCode size={12} className="text-blue-600" />
                    Scan on Other Phone
                  </span>
                </div>

                {/* Details + Actions */}
                <div className="md:col-span-8 space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Open &amp; Sign In on Another Phone / PC
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Shares the app link along with your encrypted account credentials and saved school location pin so you can sign in immediately on your second device.
                    </p>
                  </div>

                  {/* Safe vs 1-Tap Login Toggle */}
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOneTapLogin}
                      onChange={e => setAllowOneTapLogin(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-slate-900 block">
                        1-Tap Direct Sign-In on Target Device (@{currentUser?.username || 'account'})
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        {allowOneTapLogin
                          ? 'Target device signs straight in automatically and stays logged in offline.'
                          : 'Safer mode: transfers your account username & requires your password on the second device.'}
                      </span>
                    </div>
                  </label>

                  {allowOneTapLogin && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                      <ShieldAlert size={14} className="text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Only send this 1-Tap Direct Login link/QR to your own phone or trusted device.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Share2 size={14} />
                      <span>Share Link</span>
                    </button>

                    <a
                      href={whatsappSyncHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <MessageCircle size={14} />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopy(deviceShareUrl, 'sync')}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedMode === 'sync' ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedMode === 'sync' ? 'Copied!' : 'Copy Login Link'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Plain Portal URL (No Account Sync) */}
              <div className="border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound size={14} className="text-slate-600 shrink-0" />
                    Public App URL (Without Account Sync)
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{baseAppUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(baseAppUrl, 'plain')}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedMode === 'plain' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedMode === 'plain' ? 'Copied' : 'Copy App URL'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Direct WebAPK Install */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                      <ShieldCheck size={16} className="text-emerald-700 shrink-0" />
                      1. Instant Android Mobile App Install (Recommended)
                    </h4>
                    <p className="text-xs text-emerald-900 mt-0.5">
                      Installs directly onto your Android Home Screen &amp; App Drawer like an APK — works 100% offline with GPS &amp; Voice alerts.
                    </p>
                  </div>
                  {canNativeInstall && !isInstalled && (
                    <button
                      type="button"
                      onClick={handleInstallAppClick}
                      className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download size={14} />
                      <span>Install Now</span>
                    </button>
                  )}
                </div>

                {isInstalled ? (
                  <p className="text-xs font-bold text-emerald-800">
                    Already installed in standalone mobile app mode on this device.
                  </p>
                ) : isIOS ? (
                  <p className="text-xs text-emerald-900">
                    On iPhone/iPad Safari: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-900">
                    On Android Chrome: tap the <strong>⋮ Menu</strong> (top-right) → <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                  </p>
                )}
              </div>

              {/* Standalone .APK File Notice + Kit Download */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    2. Generate Standalone Signed Android .APK File
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Direct <code className="font-mono text-slate-800">.apk</code> binary compilation requires Android SDK / Gradle (not built inside a web browser). Use either real option below to compile your <code className="font-mono text-slate-800">.apk</code>:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5 flex flex-col justify-between">
                    <div>
                      <p className="font-bold text-slate-900">Option A: Online PWABuilder APK</p>
                      <p className="text-[11px] text-slate-600 mt-1">
                        Convert your live HTTPS app URL into a signed <code className="font-mono">.apk</code> file in ~1 minute with zero coding.
                      </p>
                    </div>
                    <a
                      href={pwaBuilderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Open PWABuilder APK</span>
                      <ExternalLink size={13} />
                    </a>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5 flex flex-col justify-between">
                    <div>
                      <p className="font-bold text-slate-900">Option B: Capacitor / TWA APK Kit</p>
                      <p className="text-[11px] text-slate-600 mt-1">
                        Downloads pre-configured <code className="font-mono">capacitor.config.json</code>, <code className="font-mono">AndroidManifest.xml</code> (GPS + Audio), &amp; TWA manifest.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadApkKit}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {kitDownloaded ? <Check size={14} /> : <Download size={14} />}
                      <span>{kitDownloaded ? 'Downloaded APK Kit ZIP!' : 'Download APK Project Kit'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
