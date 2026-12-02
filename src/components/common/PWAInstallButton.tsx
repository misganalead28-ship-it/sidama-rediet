import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Language } from '../../types/hotel';

export const PWAInstallButton: React.FC<{ language: Language }> = ({ language }) => {
  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const handleClick = async () => {
    if (canNativeInstall) {
      const res = await promptInstall();
      if (res === 'accepted') return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-300 bg-slate-800 hover:bg-slate-700 border border-amber-500/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title={language === 'am' ? 'መተግበሪያውን ጫን (Install App)' : 'Install App on Device'}
      >
        <Download className="w-3.5 h-3.5 text-amber-400" />
        <span>{language === 'am' ? 'አፕ ጫን (Install)' : 'Install App'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 text-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-950">
                  {language === 'am'
                    ? 'ሲዳማ ረድኤት ሆቴል — አፕ መጫኛ'
                    : 'Install Sidama Rediet Hotel App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p className="font-semibold">
                  {language === 'am'
                    ? 'በቀጥታ ብሮዘር ውስጥ ይክፈቱ (Open in Browser Tab):'
                    : 'Open the app link directly in Chrome / Safari:'}
                </p>
                <p className="text-slate-700">
                  {language === 'am'
                    ? 'መተግበሪያው በቀጥታ ብሮዘር ታብ ሲከፈት በአድራሻ አሞሌው (Address Bar) ወይም በMenu -> Install App ይጫናል።'
                    : 'Browsers enable full standalone installation when this URL is opened in a top-level browser tab rather than inside an embedded frame.'}
                </p>
                <div className="font-mono text-[11px] bg-white border border-amber-300 rounded p-2 break-all text-slate-800 flex items-center justify-between gap-2">
                  <span>{typeof window !== 'undefined' ? window.location.origin : ''}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                </div>
              </div>
            ) : isIOS ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 space-y-2">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Share className="w-4 h-4 text-amber-600" />
                  <span>
                    {language === 'am'
                      ? 'በ Safari ውስጥ ለመጫን:'
                      : 'On iPhone / iPad (Safari):'}
                  </span>
                </p>
                <p>
                  {language === 'am'
                    ? 'የ Share ምልክቱን ይጫኑ እና "Add to Home Screen" የሚለውን ይምረጡ።'
                    : 'Tap the Share button at the bottom of Safari, then select "Add to Home Screen".'}
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 space-y-1.5">
                <p className="font-semibold">
                  {language === 'am'
                    ? 'በ Chrome / Edge ለመጫን:'
                    : 'Install in Chrome / Edge:'}
                </p>
                <p>
                  {language === 'am'
                    ? 'በብሮዘሩ የላይኛው ቀኝ ሜኑ (⋮) -> "Install Sidama Rediet Hotel" ወይም "Add to Home screen" ይጫኑ።'
                    : 'Open your browser menu (⋮) -> "Install Sidama Rediet Hotel" or "Add to Home screen".'}
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                {language === 'am' ? 'ገባኝ' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ language?: Language }> = ({ language = 'en' }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 no-print">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {language === 'am'
          ? 'ኢንተርኔት ተቋርጧል — ዳታው በስልክዎ/ኮምፒውተርዎ ላይ እየተቀመጠ ነው (Offline Auto-Sync Ready)'
          : 'Offline mode — Changes are saved locally and will auto-sync when online'}
      </span>
    </div>
  );
};
