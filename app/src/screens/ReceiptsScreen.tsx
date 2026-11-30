import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Eye,
  Pencil,
  ReceiptText,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteReceipt,
  deleteVendorRule,
  updateReceipt,
  upsertVendorRule,
} from '../services/firestoreService';
import {
  SCHEDULE_C_CATEGORIES,
  type ReceiptRecord,
  type ScreenKey,
  type UserProfile,
  type VendorRule,
} from '../types/ledger';
import { computeDeductible, formatMoney } from '../utils/exportUtils';

interface ReceiptsScreenProps {
  uid: string;
  profile: UserProfile;
  receipts: ReceiptRecord[];
  vendorRules: VendorRule[];
  initialSelectedReceiptId?: string | null;
  onClearInitialSelected?: () => void;
  onNavigate: (screen: ScreenKey) => void;
}

export const ReceiptsScreen: React.FC<ReceiptsScreenProps> = ({
  uid,
  profile,
  receipts,
  vendorRules,
  initialSelectedReceiptId,
  onClearInitialSelected,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeTab, setActiveTab] = useState<'ledger' | 'rules'>('ledger');

  const [viewingImageReceipt, setViewingImageReceipt] = useState<ReceiptRecord | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<ReceiptRecord | null>(null);
  const [deletingReceipt, setDeletingReceipt] = useState<ReceiptRecord | null>(null);
  const [editOriginalCategory, setEditOriginalCategory] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialSelectedReceiptId) {
      const target = receipts.find((r) => r.id === initialSelectedReceiptId);
      if (target) {
        setEditingReceipt({ ...target });
        setEditOriginalCategory(target.category);
      }
      onClearInitialSelected?.();
    }
  }, [initialSelectedReceiptId, receipts, onClearInitialSelected]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    receipts.forEach((r) => {
      if (r.date.length >= 7) set.add(r.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (monthFilter !== 'all' && !r.date.startsWith(monthFilter)) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.merchant.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.paymentLast4.includes(q)
      );
    });
  }, [receipts, searchQuery, monthFilter, categoryFilter]);

  const filteredTotal = useMemo(
    () => filteredReceipts.reduce((sum, r) => sum + (r.total || 0), 0),
    [filteredReceipts]
  );
  const filteredDeductible = useMemo(
    () => filteredReceipts.reduce((sum, r) => sum + (r.deductibleAmount || 0), 0),
    [filteredReceipts]
  );

  const openEditModal = (receipt: ReceiptRecord) => {
    setEditingReceipt({ ...receipt });
    setEditOriginalCategory(receipt.category);
    setStatusMessage(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReceipt) return;
    setBusy(true);
    try {
      await updateReceipt(uid, editingReceipt.id, {
        merchant: editingReceipt.merchant,
        date: editingReceipt.date,
        currency: editingReceipt.currency,
        subtotal: editingReceipt.subtotal,
        tax: editingReceipt.tax,
        total: editingReceipt.total,
        paymentLast4: editingReceipt.paymentLast4,
        category: editingReceipt.category,
        businessUsePercent: editingReceipt.businessUsePercent,
        notes: editingReceipt.notes,
        lowConfidenceFields: [],
      });

      if (editingReceipt.category !== editOriginalCategory && editingReceipt.merchant.trim()) {
        await upsertVendorRule(uid, {
          merchant: editingReceipt.merchant,
          category: editingReceipt.category,
          businessUsePercent: editingReceipt.businessUsePercent,
        });
        setStatusMessage(
          `Updated receipt and saved Vendor Auto-Rule: "${editingReceipt.merchant}" -> ${editingReceipt.category}.`
        );
      } else {
        setStatusMessage(`Updated "${editingReceipt.merchant}".`);
      }

      setEditingReceipt(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingReceipt) return;
    setBusy(true);
    try {
      await deleteReceipt(uid, deletingReceipt.id, deletingReceipt.storagePath);
      setStatusMessage(`Deleted "${deletingReceipt.merchant}".`);
      setDeletingReceipt(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Receipts &amp; Vendor Rules
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Re-categorizing a merchant automatically teaches SnapLedger AI to tag future receipts the same way.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'ledger'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ledger ({receipts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'rules'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vendor Rules ({vendorRules.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Snap
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'ledger' ? (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search merchant, notes, or card last-4..."
                className="w-full min-h-[42px] rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Filter by month"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="all">All Months</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by Schedule C category"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="all">All Schedule C Categories</option>
                {SCHEDULE_C_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <span>
              Showing <strong className="font-mono tabular-nums text-slate-900">{filteredReceipts.length}</strong> entries
            </span>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span>Gross: <strong className="text-slate-900">{formatMoney(filteredTotal, profile.currency)}</strong></span>
              <span>Deductible: <strong className="text-emerald-700">{formatMoney(filteredDeductible, profile.currency)}</strong></span>
            </div>
          </div>

          {filteredReceipts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
              <ReceiptText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-800">No matching receipts found</p>
              <p className="text-xs text-slate-500">
                Try clearing your filters or snap a new receipt to add it to your ledger.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Merchant</th>
                      <th className="py-3 px-4">Schedule C Category</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Deductible</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredReceipts.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                          {r.date}
                        </td>
                        <td className="py-3 px-4 max-w-[240px]">
                          <div className="font-medium text-slate-900 truncate">{r.merchant}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {r.paymentLast4 ? `•••• ${r.paymentLast4}` : 'No card last-4'}
                            {r.notes ? ` · ${r.notes}` : ''}
                            {r.isSample ? ' · Sample' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <div>{r.category}</div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-400">
                            {r.businessUsePercent}% business use
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatMoney(r.total, r.currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                          {formatMoney(r.deductibleAmount, r.currency)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {r.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setViewingImageReceipt(r)}
                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                title="View original receipt"
                                aria-label={`View image for ${r.merchant}`}
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit receipt"
                              aria-label={`Edit ${r.merchant}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingReceipt(r)}
                              className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                              title="Delete receipt"
                              aria-label={`Delete ${r.merchant}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Tap List */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredReceipts.map((r) => (
                  <div key={r.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{r.merchant}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{r.date}</span> · {r.category}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatMoney(r.total, r.currency)}
                        </p>
                        <p className="font-mono tabular-nums text-[11px] text-emerald-700">
                          {formatMoney(r.deductibleAmount, r.currency)} ded.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      {r.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setViewingImageReceipt(r)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          <Eye className="w-3.5 h-3.5" /> Image
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingReceipt(r)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Vendor Auto-Rules Tab */
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="space-y-1 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              Learned Vendor Auto-Rules
            </h2>
            <p className="text-xs text-slate-500">
              Whenever you change a receipt&apos;s category, SnapLedger saves a rule here and applies it automatically to future scans from that merchant.
            </p>
          </div>

          {vendorRules.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No vendor rules saved yet</p>
              <p className="text-xs text-slate-500">
                Edit any receipt&apos;s category to create an automatic rule for that merchant.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {vendorRules.map((rule) => (
                <div
                  key={rule.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{rule.merchantDisplay}</p>
                    <p className="text-xs text-slate-500">
                      Auto-tags as <strong className="text-slate-700">{rule.category}</strong> ·{' '}
                      <span className="font-mono tabular-nums">{rule.businessUsePercent}%</span> business use
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteVendorRule(uid, rule.id)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* View Original Image Modal */}
      {viewingImageReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {viewingImageReceipt.merchant}
                </h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {viewingImageReceipt.date} · {formatMoney(viewingImageReceipt.total, viewingImageReceipt.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingImageReceipt(null)}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
              {viewingImageReceipt.storagePath.endsWith('.pdf') ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-slate-700">Stored PDF Invoice</p>
                  <a
                    href={viewingImageReceipt.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
                  >
                    Open PDF Document
                  </a>
                </div>
              ) : (
                <img
                  src={viewingImageReceipt.imageUrl}
                  alt={`Receipt from ${viewingImageReceipt.merchant}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-contain rounded"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Receipt Modal */}
      {editingReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xl my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Edit Receipt Entry</h3>
              <button
                type="button"
                onClick={() => setEditingReceipt(null)}
                className="p-2 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Merchant</label>
                <input
                  type="text"
                  required
                  value={editingReceipt.merchant}
                  onChange={(e) =>
                    setEditingReceipt({ ...editingReceipt, merchant: e.target.value })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={editingReceipt.date}
                  onChange={(e) => setEditingReceipt({ ...editingReceipt, date: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Schedule C Category
                </label>
                <select
                  value={editingReceipt.category}
                  onChange={(e) =>
                    setEditingReceipt({ ...editingReceipt, category: e.target.value })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {SCHEDULE_C_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Use %
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingReceipt.businessUsePercent}
                  onChange={(e) =>
                    setEditingReceipt({
                      ...editingReceipt,
                      businessUsePercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subtotal</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editingReceipt.subtotal}
                  onChange={(e) =>
                    setEditingReceipt({ ...editingReceipt, subtotal: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tax</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editingReceipt.tax}
                  onChange={(e) =>
                    setEditingReceipt({ ...editingReceipt, tax: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Total</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={editingReceipt.total}
                  onChange={(e) =>
                    setEditingReceipt({ ...editingReceipt, total: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Card Last 4</label>
                <input
                  type="text"
                  maxLength={4}
                  value={editingReceipt.paymentLast4}
                  onChange={(e) =>
                    setEditingReceipt({
                      ...editingReceipt,
                      paymentLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                    })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={500}
                  value={editingReceipt.notes}
                  onChange={(e) => setEditingReceipt({ ...editingReceipt, notes: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {editingReceipt.category !== editOriginalCategory && (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Changing category will also save a Vendor Auto-Rule for <strong>{editingReceipt.merchant}</strong>.
              </p>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Deductible:{' '}
                <strong className="font-mono text-emerald-700">
                  {formatMoney(
                    computeDeductible(editingReceipt.total, editingReceipt.businessUsePercent),
                    editingReceipt.currency
                  )}
                </strong>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReceipt(null)}
                  className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Delete Receipt?</h3>
            <p className="text-xs text-slate-600">
              Permanently delete <strong>{deletingReceipt.merchant}</strong> ({formatMoney(deletingReceipt.total, deletingReceipt.currency)}) from your ledger?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingReceipt(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={busy}
                className="min-h-[40px] rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busy ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
