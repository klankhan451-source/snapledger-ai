import React, { useMemo } from 'react';
import { ArrowRight, Camera, Car, FileSpreadsheet, ReceiptText } from 'lucide-react';
import type {
  MileageTrip,
  ReceiptRecord,
  ScreenKey,
  UsageSummary,
  UserProfile,
} from '../types/ledger';
import { formatMoney } from '../utils/exportUtils';

interface DashboardScreenProps {
  profile: UserProfile;
  receipts: ReceiptRecord[];
  mileageTrips: MileageTrip[];
  usage: UsageSummary;
  onNavigate: (screen: ScreenKey) => void;
  onInspectReceipt: (receiptId: string) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  profile,
  receipts,
  mileageTrips,
  usage,
  onNavigate,
  onInspectReceipt,
}) => {
  const yearStr = String(profile.taxYear);
  const currentMonthStr = new Date().toISOString().slice(0, 7);

  const yearReceipts = useMemo(
    () => receipts.filter((r) => r.date.startsWith(yearStr)),
    [receipts, yearStr]
  );

  const yearTrips = useMemo(
    () => mileageTrips.filter((t) => t.date.startsWith(yearStr)),
    [mileageTrips, yearStr]
  );

  const totalTracked = useMemo(
    () => yearReceipts.reduce((sum, r) => sum + (r.total || 0), 0),
    [yearReceipts]
  );

  const receiptDeductible = useMemo(
    () => yearReceipts.reduce((sum, r) => sum + (r.deductibleAmount || 0), 0),
    [yearReceipts]
  );

  const mileageDeductible = useMemo(
    () => yearTrips.reduce((sum, t) => sum + (t.deductibleAmount || 0), 0),
    [yearTrips]
  );

  const estimatedDeductible = receiptDeductible + mileageDeductible;

  const receiptsThisMonth = useMemo(
    () => receipts.filter((r) => r.date.startsWith(currentMonthStr)),
    [receipts, currentMonthStr]
  );

  const monthSpend = useMemo(
    () => receiptsThisMonth.reduce((sum, r) => sum + (r.total || 0), 0),
    [receiptsThisMonth]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of yearReceipts) {
      const prev = map.get(r.category) ?? { total: 0, count: 0 };
      map.set(r.category, {
        total: prev.total + (r.deductibleAmount || 0),
        count: prev.count + 1,
      });
    }
    if (mileageDeductible > 0) {
      const prev = map.get('Car & Truck Expenses') ?? { total: 0, count: 0 };
      map.set('Car & Truck Expenses', {
        total: prev.total + mileageDeductible,
        count: prev.count + yearTrips.length,
      });
    }
    const items = Array.from(map.entries())
      .map(([category, info]) => ({ category, ...info }))
      .sort((a, b) => b.total - a.total);
    const maxVal = items[0]?.total || 1;
    return items.map((item) => ({
      ...item,
      percentOfTop: Math.max(4, Math.round((item.total / maxVal) * 100)),
      shareOfTotal: estimatedDeductible > 0 ? Math.round((item.total / estimatedDeductible) * 1000) / 10 : 0,
    }));
  }, [yearReceipts, mileageDeductible, yearTrips.length, estimatedDeductible]);

  const recentEntries = useMemo(() => receipts.slice(0, 5), [receipts]);

  return (
    <div className="space-y-8">
      {/* Primary Action Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            Tax Year {profile.taxYear} · {profile.profileType.replace('_', ' ')} · {usage.plan === 'pro' ? 'Pro Plan · Unlimited AI scans' : usage.remaining + ' of ' + usage.scanLimit + ' free AI scans left'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Expense &amp; Deduction Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className="min-h-[48px] inline-flex items-center gap-2.5 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            Snap Receipt
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mileage')}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Car className="w-4 h-4 text-slate-500" />
            Log Mileage
          </button>
          <button
            type="button"
            onClick={() => onNavigate('export')}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-500" />
            Export
          </button>
        </div>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500">Total Tracked ({profile.taxYear})</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-slate-900">
            {formatMoney(totalTracked, profile.currency)}
          </p>
          <p className="text-xs text-slate-500">
            Across {yearReceipts.length} {yearReceipts.length === 1 ? 'receipt' : 'receipts'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500">Estimated Deductible</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-700">
            {formatMoney(estimatedDeductible, profile.currency)}
          </p>
          <p className="text-xs text-slate-500">
            Includes {formatMoney(mileageDeductible, profile.currency)} standard mileage
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <p className="text-xs font-medium text-slate-500">Receipts This Month</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-slate-900">
            {receiptsThisMonth.length}
          </p>
          <p className="font-mono tabular-nums text-xs text-slate-500">
            {formatMoney(monthSpend, profile.currency)} logged in {currentMonthStr}
          </p>
        </div>
      </div>

      {/* Category Breakdown + Last 5 Entries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Category Breakdown Bars */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Schedule C Category Breakdown
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {profile.taxYear} Deductible
            </span>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <ReceiptText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-600">
                No expenses recorded for {profile.taxYear} yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Snap Your First Receipt
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 truncate pr-2">
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 shrink-0">
                      {formatMoney(item.total, profile.currency)} · {item.shareOfTotal.toFixed(1)}% of deductible
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${item.percentOfTop}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Last 5 Entries */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Recent Entries</h2>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentEntries.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                Your latest scanned receipts and invoices will appear here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Camera className="w-3.5 h-3.5" />
                Snap Receipt
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentEntries.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onInspectReceipt(r.id)}
                  className="w-full py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {r.merchant}
                      </span>
                      {r.isSample && (
                        <span className="text-[11px] text-slate-400 shrink-0">· Sample</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{r.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{r.category}</span>
                      {r.lowConfidenceFields.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-medium">Review needed</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 block">
                      {formatMoney(r.total, r.currency)}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-emerald-700">
                      {r.businessUsePercent}% biz
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
