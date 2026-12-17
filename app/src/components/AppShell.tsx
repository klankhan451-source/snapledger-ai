import React from 'react';
import {
  Camera,
  Car,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  ReceiptText,
} from 'lucide-react';
import type { ScreenKey, UsageSummary, UserProfile } from '../types/ledger';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  activeScreen: ScreenKey;
  onNavigate: (screen: ScreenKey) => void;
  userEmail: string;
  profile: UserProfile | null;
  usage: UsageSummary;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  key: Exclude<ScreenKey, 'onboarding'>;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { key: 'scan', label: 'Snap Receipt', mobileLabel: 'Scan', icon: Camera },
  { key: 'receipts', label: 'Receipts', mobileLabel: 'Receipts', icon: ReceiptText },
  { key: 'mileage', label: 'Mileage', mobileLabel: 'Mileage', icon: Car },
  { key: 'export', label: 'Export & Settings', mobileLabel: 'Export', icon: FileSpreadsheet },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  onNavigate,
  userEmail,
  profile,
  usage,
  onSignOut,
  children,
}) => {
  const currentTitle =
    NAV_ITEMS.find((item) => item.key === activeScreen)?.label ?? 'Workspace Setup';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white">
        <div className="px-6 py-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
          >
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              SnapLedger AI
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{usage.plan === 'pro' ? 'Pro Plan' : 'Free AI Scans'}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {usage.plan === 'pro' ? 'Unlimited' : usage.scansUsed + '/' + usage.scanLimit}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  usage.remaining === 0 ? 'bg-amber-600' : 'bg-emerald-600'
                }`}
                style={{
                  width: `${Math.min(100, (usage.scansUsed / Math.max(1, usage.scanLimit)) * 100)}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {usage.plan === 'pro' ? 'Unlimited AI scans on Pro' : usage.remaining + (usage.remaining === 1 ? ' scan' : ' scans') + ' remaining on Starter'}
            </p>
          </div>

          <PWAInstallButton variant="full" />

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-900 truncate">
                {profile?.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Bar (<= 52px) */}
        <header className="no-print md:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-3">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            SnapLedger AI
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Desktop Header */}
        <header className="no-print hidden md:flex items-center justify-between gap-8 px-8 py-4 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-900">{currentTitle}</span>
            {profile && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-xs">
                  Tax Year {profile.taxYear} · {profile.currency}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            Snap Receipt
          </button>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>

        {/* Quiet Legal Disclaimer Footer */}
        <footer className="no-print border-t border-slate-200 bg-white px-4 py-4 pb-20 md:px-8 md:pb-4">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <span>SnapLedger AI — Expense &amp; Receipt Organization Tool</span>
            <span>Not tax or legal advice; verify categories with your accountant.</span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar (56px height, well under 15% cap) */}
      <nav
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.key)}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight leading-none">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
