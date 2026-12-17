import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { UpgradeModal } from '../components/UpgradeModal';
import { scanReceiptViaServer, ScanLimitError } from '../services/apiService';
import { createReceipt, isCloudVerified, plainSaveError, upsertVendorRule } from '../services/firestoreService';
import {
  prepareReceiptFile,
  uploadReceiptToStorage,
  type PreparedUpload,
} from '../services/storageService';
import {
  SCHEDULE_C_CATEGORIES,
  type ExtractedReceipt,
  type ScreenKey,
  type UsageSummary,
  type UserProfile,
  type VendorRule,
} from '../types/ledger';
import { computeDeductible, formatMoney, normalizeMerchantKey } from '../utils/exportUtils';

interface ScanScreenProps {
  uid: string;
  profile: UserProfile;
  vendorRules: VendorRule[];
  usage: UsageSummary;
  onUsageUpdated: (usage: UsageSummary) => void;
  onSaved: (nextScreen: ScreenKey) => void;
}

function emptyDraft(currency: string): ExtractedReceipt {
  return {
    merchant: '',
    date: new Date().toISOString().slice(0, 10),
    currency,
    subtotal: 0,
    tax: 0,
    total: 0,
    paymentLast4: '',
    category: 'Supplies & Materials',
    businessUsePercent: 100,
    notes: '',
    lowConfidenceFields: [],
  };
}

export const ScanScreen: React.FC<ScanScreenProps> = ({
  uid,
  profile,
  vendorRules,
  usage,
  onUsageUpdated,
  onSaved,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [prepared, setPrepared] = useState<PreparedUpload | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ruleAppliedBanner, setRuleAppliedBanner] = useState<string | null>(null);
  const [aiOriginalCategory, setAiOriginalCategory] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExtractedReceipt | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  useEffect(() => {
    return () => {
      if (prepared?.previewUrl) {
        URL.revokeObjectURL(prepared.previewUrl);
      }
    };
  }, [prepared]);

  const applyVendorRuleIfMatched = (extracted: ExtractedReceipt): ExtractedReceipt => {
    const key = normalizeMerchantKey(extracted.merchant);
    const matched = vendorRules.find((r) => r.merchantKey === key);
    if (matched) {
      setRuleAppliedBanner(
        `Auto-tagged "${extracted.merchant}" as ${matched.category} (${matched.businessUsePercent}% business use) from your saved vendor rule.`
      );
      return {
        ...extracted,
        category: matched.category,
        businessUsePercent: matched.businessUsePercent,
      };
    }
    setRuleAppliedBanner(null);
    return extracted;
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setRuleAppliedBanner(null);

    if (usage.plan !== 'pro' && usage.remaining <= 0) {
      setShowUpgradeModal(true);
      return;
    }

    setScanning(true);
    try {
      const upload = await prepareReceiptFile(file);
      if (prepared?.previewUrl) {
        URL.revokeObjectURL(prepared.previewUrl);
      }
      setPrepared(upload);

      const { extracted, usage: updatedUsage } = await scanReceiptViaServer({
        base64Data: upload.base64Data,
        mimeType: upload.mimeType,
        profileType: profile.profileType,
        defaultCurrency: profile.currency,
      });

      onUsageUpdated(updatedUsage);
      setAiOriginalCategory(extracted.category);
      setDraft(applyVendorRuleIfMatched(extracted));
    } catch (err) {
      if (err instanceof ScanLimitError) {
        onUsageUpdated(err.usage);
        setShowUpgradeModal(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to scan receipt.');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleManualEntry = () => {
    setError(null);
    setRuleAppliedBanner(null);
    setAiOriginalCategory(null);
    setPrepared(null);
    setDraft(emptyDraft(profile.currency));
  };

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.merchant.trim()) {
      setError('Please enter a merchant name before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const receiptId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      let imageUrl = '';
      let storagePath = '';

      if (prepared && isCloudVerified()) {
        const uploaded = await uploadReceiptToStorage({
          uid,
          receiptId,
          blob: prepared.blob,
          mimeType: prepared.mimeType,
        });
        imageUrl = uploaded.imageUrl;
        storagePath = uploaded.storagePath;
      }

      await createReceipt(uid, {
        id: receiptId,
        merchant: draft.merchant,
        date: draft.date,
        currency: draft.currency || profile.currency,
        subtotal: draft.subtotal,
        tax: draft.tax,
        total: draft.total,
        paymentLast4: draft.paymentLast4,
        category: draft.category,
        businessUsePercent: draft.businessUsePercent,
        notes: prepared && !isCloudVerified() ? `${draft.notes} Receipt image can be added after email verification.`.trim() : draft.notes,
        imageUrl,
        storagePath,
        isSample: false,
        lowConfidenceFields: [],
      });

      // Learn vendor rule automatically if user re-categorized from AI suggestion
      if (aiOriginalCategory && draft.category !== aiOriginalCategory && draft.merchant.trim()) {
        await upsertVendorRule(uid, {
          merchant: draft.merchant,
          category: draft.category,
          businessUsePercent: draft.businessUsePercent,
        });
      }

      onSaved('receipts');
    } catch (err) {
      setError(plainSaveError(err, 'receipt'));
      setSaving(false);
    }
  };

  const isLowConf = (field: string) => draft?.lowConfidenceFields.includes(field) ?? false;
  const deductible = draft ? computeDeductible(draft.total, draft.businessUsePercent) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Snap or Upload Receipt
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Client-side compression (max 1400px JPEG) · {usage.plan === 'pro' ? 'Pro Plan · Unlimited AI scans' : usage.remaining + ' of ' + usage.scanLimit + ' free AI scans remaining'}
          </p>
        </div>

        {!draft && !scanning && (
          <button
            type="button"
            onClick={handleManualEntry}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            Enter Manually Instead
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Capture / Upload State */}
      {!draft && !scanning && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 sm:p-12 text-center space-y-6">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Camera className="w-6 h-6" />
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-slate-900">
              Capture a paper receipt or upload a PDF invoice
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Supports phone camera photos, JPEG/PNG/WebP screenshots, and PDF invoices up to 5 MB. Gemini AI extracts totals and flags any unclear fields in amber.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              <Camera className="w-4 h-4" />
              Take Photo
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Upload Image or PDF
            </button>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {/* Scanning State */}
      {scanning && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-semibold text-slate-900">
              Extracting receipt fields &amp; checking Schedule C category...
            </p>
            <p className="text-xs text-slate-500">
              Compressed image sent securely to SnapLedger AI server.
            </p>
          </div>
        </div>
      )}

      {/* Side-by-Side Review Form */}
      {draft && !scanning && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Receipt Preview */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{prepared ? prepared.fileName : 'Manual Entry'}</span>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setPrepared(null);
                  setError(null);
                }}
                className="text-emerald-700 font-medium hover:underline"
              >
                Scan Another
              </button>
            </div>

            {prepared ? (
              prepared.isPdf ? (
                <div className="aspect-[3/4] max-h-[440px] rounded-lg border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <FileText className="w-10 h-10 text-slate-400" />
                  <p className="text-sm font-medium text-slate-800">{prepared.fileName}</p>
                  <p className="text-xs text-slate-500">PDF invoice attached for storage</p>
                </div>
              ) : (
                <div className="aspect-[3/4] max-h-[480px] rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                  <img
                    src={prepared.previewUrl}
                    alt="Compressed receipt preview"
                    className="w-full h-full object-contain"
                  />
                </div>
              )
            ) : (
              <div className="aspect-[4/3] rounded-lg border border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <FileText className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-xs text-slate-500">
                  No receipt image attached (manual ledger entry)
                </p>
              </div>
            )}
          </div>

          {/* Right: Editable Confidence-Highlighted Card */}
          <form
            onSubmit={(e) => void handleSaveReceipt(e)}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Review &amp; Save Expense
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Amber fields indicate low confidence and need verification before saving.
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 block">Estimated Deductible</span>
                <span className="font-mono tabular-nums text-lg font-bold text-emerald-700">
                  {formatMoney(deductible, draft.currency)}
                </span>
              </div>
            </div>

            {ruleAppliedBanner && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{ruleAppliedBanner}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Merchant *</span>
                  {isLowConf('merchant') && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="w-3 h-3" /> Low confidence
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  required
                  value={draft.merchant}
                  onChange={(e) => setDraft({ ...draft, merchant: e.target.value })}
                  className={`w-full min-h-[42px] rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                    isLowConf('merchant') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                  }`}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Date *</span>
                  {isLowConf('date') && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="w-3 h-3" /> Low confidence
                    </span>
                  )}
                </label>
                <input
                  type="date"
                  required
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className={`w-full min-h-[42px] rounded-lg border px-3 py-2 font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                    isLowConf('date') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                  }`}
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Schedule C Category</span>
                  {isLowConf('category') && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="w-3 h-3" /> Low confidence
                    </span>
                  )}
                </label>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  className={`w-full min-h-[42px] rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                    isLowConf('category') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                  }`}
                >
                  {SCHEDULE_C_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Business Use %</span>
                  {isLowConf('businessUsePercent') && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="w-3 h-3" /> Low confidence
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.businessUsePercent}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      businessUsePercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className={`w-full min-h-[42px] rounded-lg border px-3 py-2 font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                    isLowConf('businessUsePercent')
                      ? 'border-amber-400 bg-amber-50'
                      : 'border-slate-200'
                  }`}
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm"
                  >
                    <option value="USD">USD</option>
                    <option value="CAD">CAD</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                    <option value="AUD">AUD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subtotal</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={draft.subtotal}
                    onChange={(e) => setDraft({ ...draft, subtotal: Number(e.target.value) || 0 })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tax</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={draft.tax}
                    onChange={(e) => setDraft({ ...draft, tax: Number(e.target.value) || 0 })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
                  />
                </div>
                <div>
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                    <span>Total *</span>
                    {isLowConf('total') && <AlertTriangle className="w-3 h-3 text-amber-700" />}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={draft.total}
                    onChange={(e) => setDraft({ ...draft, total: Number(e.target.value) || 0 })}
                    className={`w-full min-h-[42px] rounded-lg border px-3 py-2 font-mono tabular-nums text-sm font-semibold ${
                      isLowConf('total') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Payment Last 4</span>
                  {isLowConf('paymentLast4') && (
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="w-3 h-3" /> Low confidence
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="Optional"
                  value={draft.paymentLast4}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      paymentLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                    })
                  }
                  className={`w-full min-h-[42px] rounded-lg border px-3 py-2 font-mono tabular-nums text-sm ${
                    isLowConf('paymentLast4') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Items</label>
                <input
                  type="text"
                  maxLength={500}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {aiOriginalCategory && draft.category !== aiOriginalCategory && (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Saving will also create a Vendor Auto-Rule for <strong>{draft.merchant}</strong> so future receipts auto-tag as <strong>{draft.category}</strong>.
              </p>
            )}

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setPrepared(null);
                }}
                className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save to Ledger'
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <UpgradeModal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        usage={usage}
        onManualEntry={handleManualEntry}
      />
    </div>
  );
};
