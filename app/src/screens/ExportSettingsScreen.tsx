import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { UpgradeModal } from '../components/UpgradeModal';
import {
  clearSampleDataForUser,
  saveUserProfile,
} from '../services/firestoreService';
import {
  CURRENCY_META,
  PROFILE_OPTIONS,
  type CurrencyCode,
  type MileageTrip,
  type ProfileType,
  type ReceiptRecord,
  type UsageSummary,
  type UserProfile,
} from '../types/ledger';
import { buildLedgerCsv, buildLedgerExcelBlob, buildReportSummary, downloadBlobFile, downloadCsvFile, formatMoney } from '../utils/exportUtils';
import { activateLicense } from '../services/apiService';

interface ExportSettingsScreenProps {
  uid: string;
  userEmail: string;
  profile: UserProfile;
  receipts: ReceiptRecord[];
  mileageTrips: MileageTrip[];
  usage: UsageSummary;
  onDeleteAccount: () => Promise<void>;
}

export const ExportSettingsScreen: React.FC<ExportSettingsScreenProps> = ({
  uid,
  userEmail,
  profile,
  receipts,
  mileageTrips,
  usage,
  onDeleteAccount,
}) => {
  const [startDate, setStartDate] = useState(`${profile.taxYear}-01-01`);
  const [endDate, setEndDate] = useState(`${profile.taxYear}-12-31`);

  const [editProfileType, setEditProfileType] = useState<ProfileType>(profile.profileType);
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>(profile.currency);
  const [editTaxYear, setEditTaxYear] = useState<number>(profile.taxYear);
  const [savingSettings, setSavingSettings] = useState(false);
  const [clearingSamples, setClearingSamples] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null); const [exportNotice, setExportNotice] = useState<string | null>(null); const [emailTo, setEmailTo] = useState(userEmail);

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
    const [licenseCode, setLicenseCode] = useState('');
    const [licenseBusy, setLicenseBusy] = useState(false);
    const [licenseMessage, setLicenseMessage] = useState<string | null>(null);
    const [licenseError, setLicenseError] = useState<string | null>(null);

    const handleActivateLicense = async () => {
          const code = licenseCode.trim();
          if (!code) {
                  setLicenseError('Please enter your license code.');
                  return;
          }
          setLicenseBusy(true);
          setLicenseMessage(null);
          setLicenseError(null);
          try {
                  await activateLicense(code);
                  setLicenseMessage('Pro activated! Your account now has unlimited AI scans. Reloading...');
                  setTimeout(() => window.location.reload(), 1200);
          } catch (err) {
                  setLicenseError(err instanceof Error ? err.message : 'License activation failed.');
          } finally {
                  setLicenseBusy(false);
          }
    };
       
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const rangeReceipts = useMemo(
    () => receipts.filter((r) => r.date >= startDate && r.date <= endDate),
    [receipts, startDate, endDate]
  );

  const rangeTrips = useMemo(
    () => mileageTrips.filter((t) => t.date >= startDate && t.date <= endDate),
    [mileageTrips, startDate, endDate]
  );

  const categorySummary = useMemo(() => {
    const map = new Map<string, { count: number; gross: number; deductible: number }>();
    for (const r of rangeReceipts) {
      const prev = map.get(r.category) ?? { count: 0, gross: 0, deductible: 0 };
      map.set(r.category, {
        count: prev.count + 1,
        gross: prev.gross + (r.total || 0),
        deductible: prev.deductible + (r.deductibleAmount || 0),
      });
    }
    return Array.from(map.entries())
      .map(([category, stats]) => ({ category, ...stats }))
      .sort((a, b) => b.deductible - a.deductible);
  }, [rangeReceipts]);

  const totalReceiptGross = useMemo(
    () => rangeReceipts.reduce((s, r) => s + (r.total || 0), 0),
    [rangeReceipts]
  );
  const totalReceiptDeductible = useMemo(
    () => rangeReceipts.reduce((s, r) => s + (r.deductibleAmount || 0), 0),
    [rangeReceipts]
  );
  const totalMileageMiles = useMemo(
    () => rangeTrips.reduce((s, t) => s + (t.miles || 0), 0),
    [rangeTrips]
  );
  const totalMileageDeductible = useMemo(
    () => rangeTrips.reduce((s, t) => s + (t.deductibleAmount || 0), 0),
    [rangeTrips]
  );

  const hasSampleData = useMemo(
    () => receipts.some((r) => r.isSample) || mileageTrips.some((t) => t.isSample),
    [receipts, mileageTrips]
  );

  const handleDownloadCsv = () => {
    const csv = buildLedgerCsv({
      receipts: rangeReceipts,
      mileageTrips: rangeTrips,
      taxYear: profile.taxYear,
    });
    downloadCsvFile(`snapledger-${startDate}-to-${endDate}.csv`, csv);
  };

  const reportParams = () => ({ receipts: rangeReceipts, mileageTrips: rangeTrips, taxYear: profile.taxYear }); const excelFilename = () => `snapledger-${startDate}-to-${endDate}.xlsx`; const handleDownloadExcel = () => { downloadBlobFile(excelFilename(), buildLedgerExcelBlob(reportParams())); setExportNotice('Excel report downloaded (.xlsx) with Summary, Receipts, and Mileage sheets.'); }; const handleSaveToDrive = async () => { const blob = buildLedgerExcelBlob(reportParams()); const filename = excelFilename(); const file = new File([blob], filename, { type: blob.type }); if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'SnapLedger AI report', text: buildReportSummary(reportParams()) }); setExportNotice('Choose Google Drive in the share sheet to save the Excel report to Drive.'); return; } catch (err) { if (err instanceof Error && err.name === 'AbortError') return; } } downloadBlobFile(filename, blob); window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener,noreferrer'); setExportNotice('Excel report downloaded and Google Drive opened. In Drive, choose New, then File upload, and select the downloaded .xlsx file.'); }; const handleEmailReport = () => { const to = emailTo.trim(); if (!to.includes('@')) { setExportNotice('Enter a valid email address for the report, then tap Email report again.'); return; } downloadBlobFile(excelFilename(), buildLedgerExcelBlob(reportParams())); const subject = encodeURIComponent(`SnapLedger AI report ${startDate} to ${endDate}`); const body = encodeURIComponent(buildReportSummary(reportParams())); window.location.href = `mailto:${to}?subject=${subject}&body=${body}`; setExportNotice('Excel report downloaded and your email app opened with the report summary. Attach the downloaded .xlsx file before sending. SnapLedger does not send email directly from the browser.'); }; const handlePrintPdf = () => {
    window.print();
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsNotice(null);
    try {
      await saveUserProfile({
        uid,
        email: profile.email || userEmail,
        displayName: profile.displayName,
        profileType: editProfileType,
        currency: editCurrency,
        taxYear: editTaxYear,
        onboardingComplete: true,
      });
      setStartDate(`${editTaxYear}-01-01`);
      setEndDate(`${editTaxYear}-12-31`);
      setSettingsNotice('Workspace preferences saved.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearSamples = async () => {
    setClearingSamples(true);
    try {
      await clearSampleDataForUser(uid);
      setSettingsNotice('Sample receipts and sample mileage trips cleared.');
    } finally {
      setClearingSamples(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await onDeleteAccount();
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Unable to delete account. Please sign in again and retry.'
      );
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Screen Header (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Export &amp; Settings
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Download Excel (.xlsx), CSV, and printable PDF reports, save to Google Drive, or email a report summary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF</button><button type="button" onClick={handleDownloadExcel} className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap">Export to Excel (.xlsx)</button><button type="button" onClick={() => void handleSaveToDrive()} className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap">Save to Google Drive</button><button type="button" onClick={handleEmailReport} className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap">Email report
          </button>
        </div>
      </div>

      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 space-y-3"><div className="flex flex-col sm:flex-row sm:items-end gap-3"><label className="flex-1 text-xs font-medium text-slate-700">Email report to<input type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="you@example.com" className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label><p className="flex-1 text-xs text-slate-600">Excel (.xlsx) includes Summary, Receipts, and Mileage sheets. Save to Google Drive downloads the Excel file and opens Drive for upload (or uses your device share sheet). Email report downloads the Excel file and opens your email app with the summary; attach the .xlsx file before sending.</p></div>{exportNotice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900" role="status">{exportNotice}</p>}</section>{/* Date Range & Category Summary (Visible in both screen & print!) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium text-emerald-700">
              SnapLedger AI · Schedule C Expense &amp; Mileage Summary
            </p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {profile.displayName || userEmail} ({startDate} to {endDate})
            </h2>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Export start date"
              className="min-h-[38px] rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Export end date"
              className="min-h-[38px] rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const ym = now.toISOString().slice(0, 7);
                setStartDate(`${ym}-01`);
                setEndDate(now.toISOString().slice(0, 10));
              }}
              className="min-h-[38px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              This Month
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Schedule C Category</th>
                <th className="py-2.5 px-4 text-right">Entries</th>
                <th className="py-2.5 px-4 text-right">Gross Spend</th>
                <th className="py-2.5 pl-4 text-right">Est. Deductible</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {categorySummary.map((row) => (
                <tr key={row.category}>
                  <td className="py-3 pr-4 font-medium text-slate-900">{row.category}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {row.count}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatMoney(row.gross, profile.currency)}
                  </td>
                  <td className="py-3 pl-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatMoney(row.deductible, profile.currency)}
                  </td>
                </tr>
              ))}
              {rangeTrips.length > 0 && (
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    Standard Business Mileage ({totalMileageMiles.toFixed(1)} mi)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {rangeTrips.length}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                    —
                  </td>
                  <td className="py-3 pl-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatMoney(totalMileageDeductible, profile.currency)}
                  </td>
                </tr>
              )}
              {categorySummary.length === 0 && rangeTrips.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                    No receipts or mileage trips fall within {startDate} to {endDate}.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                <td className="py-3 pr-4">Combined Summary Total</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">
                  {rangeReceipts.length + rangeTrips.length}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">
                  {formatMoney(totalReceiptGross, profile.currency)}
                </td>
                <td className="py-3 pl-4 text-right font-mono tabular-nums text-emerald-700">
                  {formatMoney(totalReceiptDeductible + totalMileageDeductible, profile.currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
          Expense &amp; Receipt Organization Tool · Not tax or legal advice; verify categories with your accountant.
        </p>
      </section>

      {/* Print-Only Itemized Appendix */}
      {rangeReceipts.length > 0 && (
        <section className="hidden print-only space-y-4 pt-4">
          <h3 className="text-base font-bold text-slate-900">Itemized Receipts Appendix</h3>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-300">
                <th className="py-2 pr-2">Date</th>
                <th className="py-2 px-2">Merchant</th>
                <th className="py-2 px-2">Category</th>
                <th className="py-2 px-2 text-right">Total</th>
                <th className="py-2 pl-2 text-right">Deductible</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rangeReceipts.map((r) => (
                <tr key={r.id} className="print-break-inside-avoid">
                  <td className="py-1.5 pr-2 font-mono tabular-nums">{r.date}</td>
                  <td className="py-1.5 px-2">{r.merchant}</td>
                  <td className="py-1.5 px-2">{r.category}</td>
                  <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                    {formatMoney(r.total, r.currency)}
                  </td>
                  <td className="py-1.5 pl-2 text-right font-mono tabular-nums">
                    {formatMoney(r.deductibleAmount, r.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Subscription Status & Workspace Settings (hidden on print) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Subscription Status */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Plan &amp; Scan Quota</h2>
            <span className="font-mono text-xs font-semibold text-emerald-700">
              {usage.plan === 'pro' ? 'Pro Plan' : 'Starter Free'}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Server-verified AI scans used: <strong className="font-mono tabular-nums text-slate-900">{usage.scansUsed} of {usage.scanLimit}</strong>. Manual receipt logging, mileage tracking, and CSV/PDF exports are always included.
          </p>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full ${usage.remaining === 0 ? 'bg-amber-600' : 'bg-emerald-600'}`}
              style={{ width: `${Math.min(100, (usage.scansUsed / Math.max(1, usage.scanLimit)) * 100)}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowUpgradeModal(true)}
            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
          >
            View Pro Plan Details
          </button>
          {usage.plan !== 'pro' && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                                <label className="block text-xs font-medium text-slate-700">
                                                Have a Pro license code?
                                </label>
                                  <div className="flex gap-2">
                                                  <input
                                                                      type="text"
                                                                      value={licenseCode}
                                                                      onChange={(e) => setLicenseCode(e.target.value)}
                                                                      placeholder="SLG-XXXXXX-XXXXXX"
                                                                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase placeholder:normal-case"
                                                                    />
                                                  <button
                                                                      type="button"
                                                                      disabled={licenseBusy}
                                                                      onClick={() => void handleActivateLicense()}
                                                                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                                                                    >
                                                    {licenseBusy ? 'Activating...' : 'Activate'}
                                                  </button>
                                  </div>
                    {licenseMessage && (
                                    <p className="text-xs font-medium text-emerald-700">{licenseMessage}</p>
                                  )}
                    {licenseError && (
                                    <p className="text-xs font-medium text-red-600">{licenseError}</p>
                                  )}
                  </div>
          )}
        </section>

        {/* Preferences & Sample Cleanup */}
        <form
          onSubmit={(e) => void handleSavePreferences(e)}
          className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Workspace Preferences</h2>

          {settingsNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              {settingsNotice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Profile Type</label>
              <select
                value={editProfileType}
                onChange={(e) => setEditProfileType(e.target.value as ProfileType)}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {PROFILE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Home Currency</label>
              <select
                value={editCurrency}
                onChange={(e) => setEditCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_META[c].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax Year</label>
              <select
                value={editTaxYear}
                onChange={(e) => setEditTaxYear(Number(e.target.value))}
                className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs bg-white"
              >
                <option value={2026}>2026</option>
                <option value={2025}>2025</option>
                <option value={2024}>2024</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            {hasSampleData ? (
              <button
                type="button"
                onClick={() => void handleClearSamples()}
                disabled={clearingSamples}
                className="min-h-[40px] rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {clearingSamples ? 'Clearing...' : 'Clear Sample Data'}
              </button>
            ) : (
              <span className="text-xs text-slate-400">No sample rows remaining</span>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[40px] rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingSettings ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>

      {/* Delete Account & Data */}
      <section className="no-print rounded-xl border border-red-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">Delete Account &amp; Data</h2>
          <p className="text-xs text-slate-600">
            Permanently remove your profile, receipts, uploaded receipt files, vendor rules, mileage logs, and scan quota record.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDeleteConfirmText('');
            setDeleteError(null);
            setShowDeleteModal(true);
          }}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete Account &amp; Data
        </button>
      </section>

      <UpgradeModal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        usage={usage}
      />

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-slate-900">
                  Permanently Delete Account?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Close delete confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              This action cannot be undone. All your saved receipts, vendor auto-rules, mileage logs, and uploaded files will be deleted immediately. Type <strong>DELETE</strong> below to confirm.
            </p>

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />

            {deleteError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {deleteError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAccount()}
                disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || deletingAccount}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Everything
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
