import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification, signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { auth, googleProvider } from './lib/firebase';
import { DashboardScreen } from './screens/DashboardScreen';
import { ExportSettingsScreen } from './screens/ExportSettingsScreen';
import { LandingScreen } from './screens/LandingScreen';
import { MileageScreen } from './screens/MileageScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ReceiptsScreen } from './screens/ReceiptsScreen';
import { ScanScreen } from './screens/ScanScreen';
import { deleteServerAccountData, fetchServerUsage } from './services/apiService';
import {
  deleteAllUserData, migrateLocalLedger,
  saveUserProfile,
  seedSampleDataForUser,
  subscribeMileageTrips,
  subscribeReceipts,
  subscribeUserProfile,
  subscribeVendorRules,
} from './services/firestoreService';
import type {
  CurrencyCode,
  MileageTrip,
  ProfileType,
  ReceiptRecord,
  ScreenKey,
  UsageSummary,
  UserProfile,
  VendorRule,
} from './types/ledger';

const DEFAULT_USAGE: UsageSummary = {
  scansUsed: 0,
  scanLimit: 5,
  remaining: 5,
  plan: 'free',
};

function SupportPill() { return (<div className="no-print fixed bottom-3 right-3 z-[60] flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-lg"><span>Support</span><a href="https://t.me/+ZN7rZTqNhyA0ODk1" target="_blank" rel="noreferrer" aria-label="Telegram support" title="Telegram support" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition hover:scale-105"><svg viewBox="0 0 24 24" className="h-7 w-7" role="img" aria-label="Telegram"><circle cx="12" cy="12" r="12" fill="#ffffff" /><path fill="#229ED9" d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg></a><a href="mailto:mdovkhan01@gmail.com" aria-label="Email support mdovkhan01@gmail.com" title="mdovkhan01@gmail.com" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition hover:scale-105"><svg viewBox="0 0 24 24" className="h-7 w-7" role="img" aria-label="Gmail"><rect x="2" y="4" width="20" height="16" rx="2" fill="#ffffff" stroke="#dadce0" /><path fill="#4285F4" d="M2 6.6 6.5 9.8V20H4a2 2 0 0 1-2-2V6.6Z" /><path fill="#34A853" d="M22 6.6 17.5 9.8V20H20a2 2 0 0 0 2-2V6.6Z" /><path fill="#C5221F" d="M2 4h4.5v5.8L2 6.6V4Z" /><path fill="#FBBC04" d="M22 4h-4.5v5.8L22 6.6V4Z" /><path fill="#EA4335" d="M6.5 4 12 8.6 17.5 4v5.8L12 14.4 6.5 9.8V4Z" /></svg></a></div>); } function SnapLedgerApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null); const [emailVerified, setEmailVerified] = useState(false); const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [vendorRules, setVendorRules] = useState<VendorRule[]>([]);
  const [mileageTrips, setMileageTrips] = useState<MileageTrip[]>([]);
  const [usage, setUsage] = useState<UsageSummary>(DEFAULT_USAGE);

  const [activeScreen, setActiveScreen] = useState<ScreenKey>('dashboard');
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    });
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser); setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileLoaded(false);
        setReceipts([]);
        setVendorRules([]);
        setMileageTrips([]);
        setUsage(DEFAULT_USAGE);
        setActiveScreen('dashboard');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    setProfileLoaded(false);

    const unsubProfile = subscribeUserProfile(user.uid, (nextProfile) => {
      setProfile(localStorage.getItem('snapledger-onboarding-' + user.uid) === 'complete' ? { uid: user.uid, email: user.email || 'user@example.com', displayName: user.displayName || 'SnapLedger User', profileType: nextProfile?.profileType || 'freelancer', currency: nextProfile?.currency || 'USD', taxYear: nextProfile?.taxYear || new Date().getFullYear(), onboardingComplete: true } : nextProfile);
      setProfileLoaded(true);
    });

    void fetchServerUsage()
      .then((serverUsage) => setUsage(serverUsage))
      .catch((err) => console.warn('Unable to fetch initial usage:', err));

    return () => {
      unsubProfile();
    };
  }, [user]);

  useEffect(() => {
    if (!user || !profile?.onboardingComplete) return;

    const unsubReceipts = subscribeReceipts(user.uid, setReceipts);
    const unsubRules = subscribeVendorRules(user.uid, setVendorRules);
    const unsubMileage = subscribeMileageTrips(user.uid, setMileageTrips);

    return () => {
      unsubReceipts();
      unsubRules();
      unsubMileage();
    };
  }, [user, profile?.onboardingComplete]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    const isMobileBrowser =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
    try {
      if (isMobileBrowser) {
        // Popup sign-in is unreliable on mobile browsers; use the full-page redirect flow.
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code.includes('popup-blocked') ||
        code.includes('popup-closed-by-user') ||
        code.includes('cancelled-popup-request')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailAuth = async (email: string, password: string, mode: 'signin' | 'signup') => {
    setSigningIn(true);
    setAuthError(null);
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password); try { await sendEmailVerification(cred.user); setVerifyMsg(`We sent a verification email to ${email.trim()}. You can add Starter receipts and mileage now; they are saved on this device until you verify, then they sync to your account.`); } catch { setVerifyMsg('Your account was created, but the verification email could not be sent. Use Resend verification email below.'); }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      let msg = err instanceof Error ? err.message : 'Email sign-in failed.';
      if (code.includes('email-already-in-use')) msg = 'That email already has an account. Try signing in instead.';
      else if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
        msg = 'Email or password is not correct. Check them and try again, or create a new account.';
      else if (code.includes('weak-password')) msg = 'Password is too weak. Use at least 6 characters.';
      else if (code.includes('invalid-email')) msg = 'That email address does not look valid.';
      else if (code.includes('operation-not-allowed')) msg = 'Email sign-in is not enabled yet. Please use Google sign-in.';
      else if (code.includes('too-many-requests')) msg = 'Too many attempts. Wait a few minutes and try again.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleResendVerification = async () => { if (!auth.currentUser) return; try { await sendEmailVerification(auth.currentUser); setVerifyMsg(`Verification email sent to ${auth.currentUser.email}. Check your inbox and spam folder.`); } catch { setVerifyMsg('The verification email could not be sent right now. Wait a few minutes and try again.'); } }; const handleCheckVerification = async () => { if (!auth.currentUser) return; try { await auth.currentUser.reload(); const verified = Boolean(auth.currentUser.emailVerified); setEmailVerified(verified); if (!verified) { setVerifyMsg('Your email is not verified yet. Open the link in the verification email, then tap I have verified again.'); return; } if (profile) await saveUserProfile(profile); const moved = await migrateLocalLedger(auth.currentUser.uid); setVerifyMsg(moved ? `Email verified. ${moved} entr${moved === 1 ? 'y' : 'ies'} saved on this device ${moved === 1 ? 'has' : 'have'} synced to your account.` : 'Email verified. Your entries now sync to your account.'); } catch { setVerifyMsg('We could not check verification right now. Check your connection and try again.'); } }; useEffect(() => { if (user && emailVerified) { void migrateLocalLedger(user.uid).then((moved) => { if (moved) setVerifyMsg(`Email verified. ${moved} entr${moved === 1 ? 'y' : 'ies'} saved on this device ${moved === 1 ? 'has' : 'have'} synced to your account.`); }).catch(() => setVerifyMsg('Email verified, but entries saved on this device could not sync yet. They are still shown here; try reloading.')); } }, [user, emailVerified]); const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleOnboardingComplete = async (data: {
    profileType: ProfileType;
    currency: CurrencyCode;
    taxYear: number;
    loadSamples: boolean;
  }) => {
    if (!user) return;
    setProfile({ uid: user.uid, email: user.email || 'user@example.com', displayName: user.displayName || 'SnapLedger User', profileType: data.profileType, currency: data.currency, taxYear: data.taxYear, onboardingComplete: true }); setProfileLoaded(true); setActiveScreen('dashboard'); try { localStorage.setItem('snapledger-onboarding-' + user.uid, 'complete'); } catch {} try { await Promise.race([saveUserProfile({
      uid: user.uid,
      email: user.email || 'user@example.com',
      displayName: user.displayName || 'SnapLedger User',
      profileType: data.profileType,
      currency: data.currency,
      taxYear: data.taxYear,
      onboardingComplete: true }), new Promise((resolve) => setTimeout(resolve, 8000))]); } catch (err) { console.warn('Profile save delayed; dashboard opened anyway.', err); }

    if (data.loadSamples) {
      try { await Promise.race([seedSampleDataForUser({
        uid: user.uid,
        profileType: data.profileType,
        currency: data.currency,
        taxYear: data.taxYear }), new Promise((resolve) => setTimeout(resolve, 8000))]); } catch (err) { console.warn('Sample seed delayed; dashboard opened anyway.', err); } }

    setActiveScreen('dashboard');
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    await deleteAllUserData(user.uid);
    await deleteServerAccountData().catch((err) =>
      console.warn('Server usage cleanup warning:', err)
    );
    try {
      await deleteUser(user);
    } catch (err) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        err.code === 'auth/requires-recent-login'
      ) {
        await reauthenticateWithPopup(user, googleProvider);
        await deleteUser(user);
      } else {
        throw err;
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>Loading SnapLedger AI...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <><SupportPill /><LandingScreen
        onSignIn={() => void handleGoogleSignIn()}
        onEmailAuth={(email, password, mode) => void handleEmailAuth(email, password, mode)}
        signingIn={signingIn}
        authError={authError} /></>);
  }

  if (!profileLoaded) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>Loading your ledger workspace...</span>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboardingComplete) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900">SnapLedger AI</span>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Sign Out
          </button>
        </header>
        <SupportPill /><main className="flex-1 px-4 py-6">
          <OnboardingScreen
            userEmail={user.email || ''}
            initialDisplayName={user.displayName || ''}
            onComplete={handleOnboardingComplete}
          />
        </main>
        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row justify-between gap-2">
          <span>SnapLedger AI — Expense &amp; Receipt Organization Tool</span>
          <span>Not tax or legal advice; verify categories with your accountant.</span>
        </footer>
      </div>
    );
  }

  return (
    <AppShell
      activeScreen={activeScreen}
      onNavigate={(next) => setActiveScreen(next)}
      userEmail={user.email || ''}
      profile={profile}
      usage={usage}
      onSignOut={() => void handleSignOut()}
    >
      <SupportPill />{!emailVerified && user.email ? (<div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert"><p className="font-semibold">Verify your email to sync your ledger</p><p className="mt-1">We sent a verification link to {user.email}. You can use Starter now: receipts and mileage you add are saved on this device, show in your dashboard and exports, and sync to your account after you verify. Do not clear browser data before verifying.</p>{verifyMsg && <p className="mt-2 font-medium">{verifyMsg}</p>}<div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void handleResendVerification()} className="rounded-full bg-amber-600 px-4 py-2 font-semibold text-white">Resend verification email</button><button type="button" onClick={() => void handleCheckVerification()} className="rounded-full border border-amber-300 bg-white px-4 py-2 font-semibold">I have verified</button></div></div>) : verifyMsg ? (<div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900" role="status">{verifyMsg}</div>) : null}{activeScreen === 'dashboard' && (
        <DashboardScreen
          profile={profile}
          receipts={receipts}
          mileageTrips={mileageTrips}
          usage={usage}
          onNavigate={setActiveScreen}
          onInspectReceipt={(id) => {
            setSelectedReceiptId(id);
            setActiveScreen('receipts');
          }}
        />
      )}

      {activeScreen === 'scan' && (
        <ScanScreen
          uid={user.uid}
          profile={profile}
          vendorRules={vendorRules}
          usage={usage}
          onUsageUpdated={setUsage}
          onSaved={setActiveScreen}
        />
      )}

      {activeScreen === 'receipts' && (
        <ReceiptsScreen
          uid={user.uid}
          profile={profile}
          receipts={receipts}
          vendorRules={vendorRules}
          initialSelectedReceiptId={selectedReceiptId}
          onClearInitialSelected={() => setSelectedReceiptId(null)}
          onNavigate={setActiveScreen}
        />
      )}

      {activeScreen === 'mileage' && (
        <MileageScreen
          uid={user.uid}
          profile={profile}
          mileageTrips={mileageTrips}
        />
      )}

      {activeScreen === 'export' && (
        <ExportSettingsScreen
          uid={user.uid}
          userEmail={user.email || ''}
          profile={profile}
          receipts={receipts}
          mileageTrips={mileageTrips}
          usage={usage}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SnapLedgerApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
