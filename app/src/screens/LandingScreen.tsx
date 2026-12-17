import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileSpreadsheet,
  Loader2,
  ReceiptText,
  Sparkles,
} from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { runDemoExtract } from '../services/apiService';
import {
  SAMPLE_RECEIPT_IMAGES,
  SCHEDULE_C_CATEGORIES,
  type ExtractedReceipt,
} from '../types/ledger';
import { computeDeductible, formatMoney } from '../utils/exportUtils';

interface LandingScreenProps {
  onSignIn: () => void;
  onEmailAuth: (email: string, password: string, mode: 'signin' | 'signup') => void;
  signingIn: boolean;
  authError: string | null;
}

type SampleKey = 'hardware' | 'fuel' | 'shipping';

const SAMPLE_PRESETS: Record<
  SampleKey,
  {
    label: string;
    role: string;
    image: string;
    initial: ExtractedReceipt;
  }
> = {
  hardware: {
    label: 'Harbor Supply Co',
    role: 'Solo Contractor',
    image: SAMPLE_RECEIPT_IMAGES.hardware,
    initial: {
      merchant: 'Harbor Supply Co',
      date: '2026-11-18',
      currency: 'USD',
      subtotal: 62.5,
      tax: 5.16,
      total: 67.66,
      paymentLast4: '4821',
      category: 'Tools & Equipment',
      businessUsePercent: 100,
      notes: 'Milwaukee Drill Bit Set (18 pc), Heavy Duty Tarps',
      lowConfidenceFields: [],
    },
  },
  fuel: {
    label: 'Crestline Fuel #104',
    role: 'Gig Driver',
    image: SAMPLE_RECEIPT_IMAGES.fuel,
    initial: {
      merchant: 'Crestline Fuel Station #104',
      date: '2026-11-22',
      currency: 'USD',
      subtotal: 41.8,
      tax: 3.92,
      total: 45.72,
      paymentLast4: '9014',
      category: 'Car & Truck Expenses',
      businessUsePercent: 85,
      notes: 'Unleaded Regular 11.420 gal — delivery shift',
      lowConfidenceFields: ['businessUsePercent'],
    },
  },
  shipping: {
    label: 'Metro Parcel & Box',
    role: 'E-Commerce Seller',
    image: SAMPLE_RECEIPT_IMAGES.shipping,
    initial: {
      merchant: 'Metro Parcel & Box',
      date: '2026-11-25',
      currency: 'USD',
      subtotal: 42.5,
      tax: 3.4,
      total: 45.9,
      paymentLast4: '4821',
      category: 'Shipping & Postage',
      businessUsePercent: 100,
      notes: '25x Poly Mailers 10x13, Priority Mail Label 2-Day',
      lowConfidenceFields: [],
    },
  },
};

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onSignIn,
  onEmailAuth,
  signingIn,
  authError,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [selectedSample, setSelectedSample] = useState<SampleKey>('fuel');
  const [demoData, setDemoData] = useState<ExtractedReceipt>(SAMPLE_PRESETS.fuel.initial);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const handleSelectSample = (key: SampleKey) => {
    setSelectedSample(key);
    setDemoData(SAMPLE_PRESETS[key].initial);
    setDemoError(null);
  };

  const handleRunLiveDemo = async () => {
    setDemoLoading(true);
    setDemoError(null);
    try {
      const extracted = await runDemoExtract(selectedSample);
      setDemoData(extracted);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Unable to run live extraction.');
    } finally {
      setDemoLoading(false);
    }
  };

  const isLowConf = (field: string) => demoData.lowConfidenceFields.includes(field);
  const deductible = computeDeductible(demoData.total, demoData.businessUsePercent);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SnapLedger AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#demo" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Sample Demo
            </a>
            <a href="#workflow" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#categories" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Categories
            </a>
            <a href="#pricing" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>Sign In with Google</>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-16 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
              <div className="space-y-5">
                <p className="text-xs font-medium text-emerald-700 tracking-tight">
                  Expense &amp; Receipt Organization Tool · For Freelancers, Gig Drivers &amp; Sellers
                </p>
                <h1
                  className="font-display font-bold tracking-tight text-slate-900 leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  Turn messy receipts into tax-ready spreadsheets in 3 seconds
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Snap a crumpled paper receipt or upload a PDF invoice. SnapLedger AI extracts totals, maps US Schedule C categories, flags uncertain fields for quick review, and exports clean CSVs for your accountant—without linking your bank account.
                </p>
              </div>

              <div className="space-y-4">
                {authError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="min-h-[48px] inline-flex items-center gap-2.5 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    Start Free with Google (5 Scans Included)
                  </button>
                  <a
                    href="#demo"
                    className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Try Sample Demo
                  </a>
                  <PWAInstallButton variant="compact" />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onEmailAuth(email, password, emailMode);
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 max-w-md"
                >
                  <p className="text-xs font-semibold text-slate-700">
                    Or {emailMode === 'signin' ? 'sign in' : 'create an account'} with email &amp; password
                  </p>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (6+ characters)"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                  />
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full min-h-[44px] inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
                  >
                    {signingIn
                      ? 'Please wait...'
                      : emailMode === 'signin'
                        ? 'Sign in with Email'
                        : 'Create Account with Email'}
                  </button>
                  <p className="text-center text-xs text-slate-500">
                    {emailMode === 'signin' ? (
                      <>
                        New here?{' '}
                        <button
                          type="button"
                          onClick={() => setEmailMode('signup')}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Create an account
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => setEmailMode('signin')}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Sign in
                        </button>
                      </>
                    )}
                  </p>
                </form>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>No bank linking</span>
                  <span aria-hidden="true">·</span>
                  <span>No money movement</span>
                  <span aria-hidden="true">·</span>
                  <span>Private per-user storage</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl border border-slate-200 bg-white overflow-hidden">
                {!heroImgError ? (
                  <img
                    src={SAMPLE_RECEIPT_IMAGES.hero}
                    alt="Freelancer scanning a paper hardware receipt on a clean desk next to a financial spreadsheet"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full lg:h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[320px] bg-slate-100 flex flex-col items-center justify-center p-8 text-center">
                    <ReceiptText className="w-10 h-10 text-emerald-600 mb-3" />
                    <p className="text-sm font-semibold text-slate-900">
                      Instant Receipt &amp; Invoice Organization
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Capture on phone, verify confidence flags, export to CSV.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Proof Strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-8">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="font-mono tabular-nums text-lg font-semibold text-slate-900">1400px JPEG</p>
              <p className="text-xs text-slate-600 mt-1">
                Client-side canvas compression before upload keeps mobile capture fast.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="font-mono tabular-nums text-lg font-semibold text-slate-900">14 Schedule C</p>
              <p className="text-xs text-slate-600 mt-1">
                Categorized to standard US Schedule C expense lines with business-use %.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="font-mono tabular-nums text-lg font-semibold text-slate-900">Amber Review</p>
              <p className="text-xs text-slate-600 mt-1">
                Low-confidence fields are flagged visually so nothing slips past you.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="font-mono tabular-nums text-lg font-semibold text-slate-900">CSV + Print PDF</p>
              <p className="text-xs text-slate-600 mt-1">
                Accountant-ready spreadsheets for Excel, Google Sheets, and QuickBooks.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Sample-Receipt Demo */}
        <section id="demo" className="border-y border-slate-200 bg-white py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Interactive Sample Receipt Demo
                </h2>
                <p className="text-sm text-slate-600 max-w-2xl">
                  Select a sample receipt below, run live Gemini extraction on our server, and edit any field—including amber-highlighted items flagged for review.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                {(Object.keys(SAMPLE_PRESETS) as SampleKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectSample(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      selectedSample === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {SAMPLE_PRESETS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Sample Image Column */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{SAMPLE_PRESETS[selectedSample].role} Sample</span>
                  <span>{SAMPLE_PRESETS[selectedSample].label}</span>
                </div>
                <div className="aspect-[3/4] max-h-[420px] mx-auto rounded-lg overflow-hidden border border-slate-200 bg-white">
                  <img
                    src={SAMPLE_PRESETS[selectedSample].image}
                    alt={`Sample receipt from ${SAMPLE_PRESETS[selectedSample].label}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunLiveDemo()}
                  disabled={demoLoading}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  {demoLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Extracting via Gemini AI...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      Run Live AI Extraction on This Receipt
                    </>
                  )}
                </button>
                {demoError && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {demoError}
                  </p>
                )}
              </div>

              {/* Editable Confidence-Highlighted Card */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Confidence-Highlighted Review Card
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Amber fields indicate lower extraction confidence and ask for human verification.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">Estimated Deductible</span>
                    <span className="font-mono tabular-nums text-lg font-bold text-emerald-700">
                      {formatMoney(deductible, demoData.currency)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Merchant</span>
                      {isLowConf('merchant') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Verify
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={demoData.merchant}
                      onChange={(e) => setDemoData({ ...demoData, merchant: e.target.value })}
                      className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        isLowConf('merchant')
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Date</span>
                      {isLowConf('date') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Verify
                        </span>
                      )}
                    </label>
                    <input
                      type="date"
                      value={demoData.date}
                      onChange={(e) => setDemoData({ ...demoData, date: e.target.value })}
                      className={`w-full rounded-lg border px-3 py-2 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        isLowConf('date')
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Schedule C Category</span>
                      {isLowConf('category') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Verify
                        </span>
                      )}
                    </label>
                    <select
                      value={demoData.category}
                      onChange={(e) => setDemoData({ ...demoData, category: e.target.value })}
                      className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        isLowConf('category')
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-slate-200 bg-white'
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
                      <span>Business Use (%)</span>
                      {isLowConf('businessUsePercent') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Verify
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={demoData.businessUsePercent}
                      onChange={(e) =>
                        setDemoData({
                          ...demoData,
                          businessUsePercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className={`w-full rounded-lg border px-3 py-2 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        isLowConf('businessUsePercent')
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Subtotal</label>
                      <input
                        type="number"
                        step="0.01"
                        value={demoData.subtotal}
                        onChange={(e) => setDemoData({ ...demoData, subtotal: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Tax</label>
                      <input
                        type="number"
                        step="0.01"
                        value={demoData.tax}
                        onChange={(e) => setDemoData({ ...demoData, tax: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
                      />
                    </div>
                    <div>
                      <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                        <span>Total</span>
                        {isLowConf('total') && <AlertTriangle className="w-3 h-3 text-amber-700" />}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={demoData.total}
                        onChange={(e) => setDemoData({ ...demoData, total: Number(e.target.value) || 0 })}
                        className={`w-full rounded-lg border px-3 py-2 font-mono tabular-nums text-sm font-semibold ${
                          isLowConf('total') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                      <span>Card Last 4</span>
                      {isLowConf('paymentLast4') && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Verify
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={demoData.paymentLast4}
                      placeholder="e.g. 4821"
                      onChange={(e) =>
                        setDemoData({ ...demoData, paymentLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })
                      }
                      className={`w-full rounded-lg border px-3 py-2 font-mono tabular-nums text-sm ${
                        isLowConf('paymentLast4') ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Item Summary</label>
                    <input
                      type="text"
                      value={demoData.notes}
                      onChange={(e) => setDemoData({ ...demoData, notes: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Sign in to save scanned receipts, build vendor auto-rules, and export your ledger.
                  </span>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                  >
                    Save Your Own Receipts
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works & Categories */}
        <section id="workflow" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Built for solo operators who hate shoebox bookkeeping
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Whether you drive deliveries, sell custom goods online, or run independent client projects, SnapLedger AI keeps receipts, mileage, and Schedule C categories organized in one place.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <span className="font-mono text-xs font-semibold text-emerald-700">01. Capture</span>
                <h3 className="text-base font-semibold text-slate-900">Phone Camera or PDF Invoice</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Images compress automatically in your browser (max 1400px JPEG) before secure server extraction.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <span className="font-mono text-xs font-semibold text-emerald-700">02. Review</span>
                <h3 className="text-base font-semibold text-slate-900">Confidence-Flagged Editing</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Low-confidence fields highlight in amber so you verify tricky totals or partial card numbers in seconds.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <span className="font-mono text-xs font-semibold text-emerald-700">03. Learn</span>
                <h3 className="text-base font-semibold text-slate-900">Automatic Vendor Rules</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Re-categorize a merchant once and every future scan from that vendor auto-tags with your rule.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <span className="font-mono text-xs font-semibold text-emerald-700">04. Export</span>
                <h3 className="text-base font-semibold text-slate-900">Spreadsheets &amp; Print Summaries</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Download Excel, Google Sheets, and QuickBooks-ready CSVs or print an accountant summary pack.
                </p>
              </div>
            </div>
          </div>

          <div id="categories" className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Supported US Schedule C Expense Categories
              </h2>
              <span className="text-xs text-slate-500">
                Verify final classifications with your tax preparer
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
              {SCHEDULE_C_CATEGORIES.map((category) => (
                <div
                  key={category}
                  className="flex items-center gap-2 text-xs text-slate-700 py-1.5 border-b border-slate-100"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{category}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-t border-slate-200 bg-white py-14">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Simple, Transparent Quota
              </h2>
              <p className="text-sm text-slate-600">
                Start organizing immediately with 5 complimentary server-verified AI receipt scans.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">For trying your first receipts</p>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">Starter</h3>
                    <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
                      $0 <span className="text-xs font-sans font-normal text-slate-500">free forever</span>
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>5 free AI receipt &amp; PDF invoice scans per account</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Unlimited manual receipt &amp; mileage log entries</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>CSV export &amp; printable PDF tax summary</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full min-h-[44px] rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  Get Started with Google
                </button>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-white p-6 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-emerald-700">For year-round solo operators</p>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">SnapLedger Pro</h3>
                    <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
                      $27 <span className="text-xs font-sans font-normal text-slate-500">one-time via WarriorPlus</span>
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Unlimited AI receipt &amp; PDF invoice scans</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Automatic merchant categorization rules</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Multi-year archive &amp; accountant print packs</span>
                    </li>
                  </ul>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Start on Starter free with 5 AI scans; upgrade options appear inside Settings once you reach the limit.
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <span className="font-display font-semibold text-slate-900">SnapLedger AI</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Expense &amp; Receipt Organization Tool</span>
          </div>
          <p>Not tax or legal advice; verify categories with your accountant.</p>
        </div>
      </footer>
    </div>
  );
};
