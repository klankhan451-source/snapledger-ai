import { CURRENCY_META, type CurrencyCode, type MileageTrip, type ReceiptRecord } from '../types/ledger';

export function formatMoney(amount: number, currency: string = 'USD'): string {
  const meta = CURRENCY_META[currency as CurrencyCode];
  const symbol = meta?.symbol ?? '$';
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function normalizeMerchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100) || 'unknown_merchant';
}

export function computeDeductible(total: number, businessUsePercent: number): number {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const safePct = Math.min(100, Math.max(0, Number.isFinite(businessUsePercent) ? businessUsePercent : 0));
  return Math.round((safeTotal * safePct) / 100 * 100) / 100;
}

export function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLedgerCsv(params: {
  receipts: ReceiptRecord[];
  mileageTrips: MileageTrip[];
  taxYear: number;
}): string {
  const header = [
    'Record Type',
    'Date',
    'Merchant / Route',
    'Schedule C Category',
    'Currency',
    'Subtotal',
    'Tax',
    'Total / Miles',
    'Business Use %',
    'Estimated Deductible',
    'Payment Last 4',
    'Notes / Purpose',
  ].map(escapeCsvCell).join(',');

  const receiptRows = params.receipts.map((r) =>
    [
      'Expense Receipt',
      r.date,
      r.merchant,
      r.category,
      r.currency,
      r.subtotal.toFixed(2),
      r.tax.toFixed(2),
      r.total.toFixed(2),
      `${r.businessUsePercent}%`,
      r.deductibleAmount.toFixed(2),
      r.paymentLast4 ? `**** ${r.paymentLast4}` : '',
      r.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const mileageRows = params.mileageTrips.map((m) =>
    [
      'Business Mileage',
      m.date,
      `${m.fromLocation} -> ${m.toLocation}`,
      'Car & Truck Expenses (Standard Mileage)',
      'USD',
      '0.00',
      '0.00',
      `${m.miles.toFixed(1)} mi @ $${m.ratePerMile.toFixed(3)}`,
      '100%',
      m.deductibleAmount.toFixed(2),
      '',
      m.purpose,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const disclaimerRow = [
    'Disclaimer',
    '',
    'SnapLedger AI Expense & Receipt Organization Tool — Not tax or legal advice; verify categories with your accountant.',
  ]
    .map(escapeCsvCell)
    .join(',');

  return [header, ...receiptRows, ...mileageRows, '', disclaimerRow].join('\r\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
