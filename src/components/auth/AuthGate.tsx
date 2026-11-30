import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Globe, Lock, MapPin, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../../firebase';
import { Language } from '../../types/hotel';

interface AuthGateProps {
  language: Language;
  onToggleLanguage: () => void;
}

const BRAND_LOGO_URL = '/assets/aistudio/ChatGPT_Image_Nov_30__2026__08_02_46_AM_68c51c3d.png';

export const AuthGate: React.FC<AuthGateProps> = ({ language, onToggleLanguage }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setErrorMsg(msg);
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-red-50/60 via-white to-white flex flex-col justify-between p-4 sm:p-8 text-neutral-900">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="text-xs font-bold tracking-wide text-red-800">
          ሲዳማ ረድኤት ሆቴል | Sidama Rediet Hotel
        </div>
        <button
          type="button"
          onClick={onToggleLanguage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors cursor-pointer shadow-xs"
        >
          <Globe className="w-3.5 h-3.5 text-white" />
          <span>{language === 'en' ? 'አማርኛ' : 'English'}</span>
        </button>
      </div>

      <div className="max-w-md w-full mx-auto bg-white border border-red-200 rounded-2xl overflow-hidden shadow-lg">
        <div className="h-1.5 w-full bg-red-700" />
        <div className="bg-black px-6 pt-6 pb-4 flex flex-col items-center border-b border-red-200">
          <img
            src={BRAND_LOGO_URL}
            alt="Sidama Rediet Hotel"
            className="w-56 h-36 object-contain"
          />
        </div>

        <div className="p-6 sm:p-7 space-y-5 bg-white text-neutral-900">
          <div className="space-y-1.5 text-center">
            <div className="text-xs font-bold tracking-wide text-red-700 uppercase">
              ሲዳማ ረድኤት ሆቴል · Sidama Rediet Hotel
            </div>
            <h1 className="text-xl font-bold tracking-tight text-neutral-950">
              {language === 'am' ? 'የሆቴል አስተዳደር ስርዓት መግቢያ' : 'Hotel Operations Portal'}
            </h1>
            <p className="text-xs text-neutral-500 flex items-center justify-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-red-700 shrink-0" />
              <span>
                {language === 'am'
                  ? 'አለታ ወንዶ፣ ሲዳማ ክልል · ባለቤት፡ ቅድስት ዘነበ'
                  : 'Aleta Wondo, Sidama · Owner: Kidist Zenebe'}
              </span>
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-red-50/70 border border-red-100 space-y-1.5 text-xs text-neutral-600">
            <div className="flex items-center gap-2 font-semibold text-red-900">
              <ShieldCheck className="w-4 h-4 text-red-700 shrink-0" />
              <span>
                {language === 'am'
                  ? 'ከFirebase Cloud Firestore ጋር የተገናኘ'
                  : 'Secured with Cloud Firestore'}
              </span>
            </div>
            <p className="leading-relaxed">
              {language === 'am'
                ? 'የእቃ ክምችት፣ የሰራተኛ አስተዳደር፣ የገቢና ወጪ መዝገቦች በተጠበቀ ሁኔታ በቀጥታ ይቀመጣሉ።'
                : 'Sign in with your verified Google account to manage inventory, staff payroll, requisitions, and financial ledgers.'}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Lock className="w-4 h-4 text-white" />
            <span>
              {signingIn
                ? language === 'am'
                  ? 'በመግባት ላይ...'
                  : 'Signing in...'
                : language === 'am'
                ? 'በGoogle ይግቡ (Sign in with Google)'
                : 'Sign in with Google'}
            </span>
          </button>
        </div>
      </div>

      <div className="text-center text-[11px] text-neutral-500">
        {language === 'am'
          ? 'ሲዳማ ረድኤት ሆቴል · ከሲዳማ የመነጨ ሞቅ ያለ አቀባበል'
          : 'Sidama Rediet Hotel · A warm welcome, rooted in Sidama.'}
      </div>
    </div>
  );
};
