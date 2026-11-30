import React from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { UsageSummary } from '../types/ledger';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  usage: UsageSummary;
  onManualEntry?: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  open,
  onClose,
  usage,
  onManualEntry,
}) => {
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <Lock className="w-3.5 h-3.5" />
              <span>Free Scan Limit Reached ({usage.scansUsed} of {usage.scanLimit} used)</span>
            </div>
            <h2 id="upgrade-modal-title" className="text-xl font-bold text-slate-900">
              Upgrade to SnapLedger Pro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close upgrade dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Your account has used all {usage.scanLimit} complimentary AI receipt extractions. You can continue organizing existing receipts, logging mileage, exporting CSV/PDF reports, or entering receipts manually at no cost.
        </p>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-slate-900">SnapLedger Pro</span>
            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">$12 / month</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Unlimited AI receipt & PDF invoice extractions</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Automatic vendor category learning across tax years</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Excel, Google Sheets & QuickBooks CSV + print packs</span>
            </li>
          </ul>
          <p className="text-xs text-slate-500 pt-1 border-t border-slate-200">
            Self-serve card billing is not enabled in this preview environment. No charges are processed here.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {onManualEntry && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onManualEntry();
              }}
              className="flex-1 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Enter Receipt Manually
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Back to Ledger
          </button>
        </div>
      </div>
    </div>
  );
};
