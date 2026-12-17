import React from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { UsageSummary } from '../types/ledger';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  usage: UsageSummary;
  onManualEntry?: () => void;  onUpgrade?: () => void;
}

}
export const UpgradeModal: React.FC<UpgradeModalProps> = ({ open, onClose, usage, onManualEntry }) => {
  if (!open) return null;
  const limitReached = usage.scansUsed >= usage.scanLimit;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" role="dialog" aria-modal="true" aria-labelledby="upgrade-modal-title">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <Lock className="w-3.5 h-3.5" />
              <span>{limitReached ? `Free scans used: ${usage.scansUsed} of ${usage.scanLimit}` : `Free scans: ${usage.scansUsed} of ${usage.scanLimit} used`}</span>
            </div>
            <h2 id="upgrade-modal-title" className="text-xl font-bold text-slate-900">Upgrade to SnapLedger Pro</h2>
          </div>
          <button type="button" onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="Close upgrade dialog"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{limitReached ? 'You have used all your free AI scans. Manual receipt and mileage entry still work. To keep using AI scans, get Pro below.' : 'Pro removes the free AI scan limit. Manual receipt and mileage entry stay available either way.'}</p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-slate-900">SnapLedger Pro</span>
            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">$27 one-time</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Unlimited AI receipt &amp; PDF invoice extractions</span></li>
            <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>One-time payment through WarriorPlus — no monthly billing</span></li>
            <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>No card is charged inside this app</span></li>
          </ul>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">Buy SnapLedger AI Pro for $27 one-time on WarriorPlus, then activate your licence in Settings. Need help? Email <a className="underline" href="mailto:mdovkhan01@gmail.com">mdovkhan01@gmail.com</a> or message us on <a className="underline" href="https://t.me/+ZN7rZTqNhyA0ODk1" target="_blank" rel="noreferrer">Telegram</a>.</p>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onClose} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold">Got it — $27 one-time on WarriorPlus</button>
          {onManualEntry && <button type="button" onClick={() => { onClose(); onManualEntry(); }} className="w-full min-h-[44px] rounded-lg border border-slate-200 text-sm font-medium text-slate-700">Continue with manual entry</button>}
        </div>
      </div>
    </div>
  );
};
