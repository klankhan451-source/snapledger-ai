import React, { useState } from 'react';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import {
  CURRENCY_META,
  PROFILE_OPTIONS,
  type CurrencyCode,
  type ProfileType,
} from '../types/ledger';

interface OnboardingScreenProps {
  userEmail: string;
  initialDisplayName: string;
  onComplete: (data: {
    profileType: ProfileType;
    currency: CurrencyCode;
    taxYear: number;
    loadSamples: boolean;
  }) => Promise<void>;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  userEmail,
  initialDisplayName,
  onComplete,
}) => {
  const [profileType, setProfileType] = useState<ProfileType>('freelancer');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [taxYear, setTaxYear] = useState<number>(2026);
  const [loadSamples, setLoadSamples] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onComplete({ profileType, currency, taxYear, loadSamples });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save setup.');
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-4 sm:py-8">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-8"
      >
        <div className="space-y-2 border-b border-slate-100 pb-6">
          <p className="text-xs font-medium text-emerald-700">
            Account Setup · {initialDisplayName || userEmail}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Tailor your Schedule C workspace
          </h1>
          <p className="text-sm text-slate-600">
            Tell us how you earn so SnapLedger AI suggests the most accurate deduction categories and business-use percentages.
          </p>
        </div>

        {/* Step 1: Profile Type */}
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-slate-900">
            01. What best describes your work?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {PROFILE_OPTIONS.map((opt) => {
              const selected = profileType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProfileType(opt.id)}
                  className={`text-left rounded-xl border p-4 transition-colors space-y-1.5 ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{opt.title}</span>
                    {selected && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-600">{opt.subtitle}</p>
                  <p className="text-[11px] text-slate-500 pt-1">{opt.defaultCategories}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2 & 3: Currency & Tax Year */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label htmlFor="onboarding-currency" className="block text-sm font-semibold text-slate-900">
              02. Home Currency
            </label>
            <select
              id="onboarding-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_META[code].label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-900">
              03. Active Tax Year
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[2026, 2025, 2024].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setTaxYear(yr)}
                  className={`min-h-[44px] rounded-lg border font-mono tabular-nums text-sm font-semibold transition-colors ${
                    taxYear === yr
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sample data toggle */}
        <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={loadSamples}
            onChange={(e) => setLoadSamples(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          <div className="text-xs space-y-0.5">
            <span className="font-semibold text-slate-900 block">
              Include 3 sample receipts &amp; 2 mileage trips to explore right away
            </span>
            <span className="text-slate-600 block">
              Sample entries are clearly labeled and can be cleared in one click from Settings.
            </span>
          </div>
        </label>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Preparing Workspace...
              </>
            ) : (
              <>
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
