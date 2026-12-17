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

/* Minimal real .xlsx writer (Office Open XML in a store-only ZIP) so Excel export needs no extra dependency. */ type ExcelCell = string | number; const xmlEscape = (value: ExcelCell): string => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); function excelColumn(index: number): string { let name = ''; let x = index + 1; while (x > 0) { const mod = (x - 1) % 26; name = String.fromCharCode(65 + mod) + name; x = Math.floor((x - 1) / 26); } return name; } function excelSheetXml(rows: ExcelCell[][]): string { const body = rows.map((row, r) => `<row r="${r + 1}">${row.map((cell, c) => typeof cell === 'number' && Number.isFinite(cell) ? `<c r="${excelColumn(c)}${r + 1}"><v>${cell}</v></c>` : `<c r="${excelColumn(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`).join('')}</row>`).join(''); return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`; } const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); function crc32(bytes: Uint8Array): number { let crc = 0xffffffff; for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; } function zipStoreBlob(files: { name: string; content: string }[]): Blob { const encoder = new TextEncoder(); const chunks: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0; for (const file of files) { const nameBytes = encoder.encode(file.name); const data = encoder.encode(file.content); const crc = crc32(data); const local = new Uint8Array(30); const lv = new DataView(local.buffer); lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(12, 0x21, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, nameBytes.length, true); chunks.push(local, nameBytes, data); const cen = new Uint8Array(46); const cv = new DataView(cen.buffer); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(14, 0x21, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true); central.push(cen, nameBytes); offset += local.length + nameBytes.length + data.length; } const centralSize = central.reduce((sum, part) => sum + part.length, 0); const end = new Uint8Array(22); const ev = new DataView(end.buffer); ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); return new Blob([...chunks, ...central, end] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); } export function buildLedgerExcelBlob(params: { receipts: ReceiptRecord[]; mileageTrips: MileageTrip[]; taxYear: number }): Blob { const receiptTotal = params.receipts.reduce((sum, r) => sum + r.total, 0); const receiptDeductible = params.receipts.reduce((sum, r) => sum + r.deductibleAmount, 0); const mileageDeductible = params.mileageTrips.reduce((sum, m) => sum + m.deductibleAmount, 0); const summary: ExcelCell[][] = [['SnapLedger AI Report', params.taxYear], ['Receipts', params.receipts.length], ['Receipt total', Number(receiptTotal.toFixed(2))], ['Receipt estimated deductible', Number(receiptDeductible.toFixed(2))], ['Mileage trips', params.mileageTrips.length], ['Business miles', Number(params.mileageTrips.reduce((sum, m) => sum + m.miles, 0).toFixed(1))], ['Mileage estimated deductible', Number(mileageDeductible.toFixed(2))], ['Estimated deductible total', Number((receiptDeductible + mileageDeductible).toFixed(2))], ['Disclaimer', 'SnapLedger AI Expense & Receipt Organization Tool — Not tax or legal advice; verify categories with your accountant.']]; const receipts: ExcelCell[][] = [['Date', 'Merchant', 'Schedule C Category', 'Currency', 'Subtotal', 'Tax', 'Total', 'Business Use %', 'Estimated Deductible', 'Payment Last 4', 'Notes'], ...params.receipts.map((r) => [r.date, r.merchant, r.category, r.currency, r.subtotal, r.tax, r.total, r.businessUsePercent, r.deductibleAmount, r.paymentLast4 ? `**** ${r.paymentLast4}` : '', r.notes] as ExcelCell[])]; const mileage: ExcelCell[][] = [['Date', 'From', 'To', 'Miles', 'Rate Per Mile', 'Estimated Deductible', 'Purpose'], ...params.mileageTrips.map((m) => [m.date, m.fromLocation, m.toLocation, m.miles, m.ratePerMile, m.deductibleAmount, m.purpose] as ExcelCell[])]; return zipStoreBlob([{ name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' }, { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' }, { name: 'xl/workbook.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Receipts" sheetId="2" r:id="rId2"/><sheet name="Mileage" sheetId="3" r:id="rId3"/></sheets></workbook>' }, { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>' }, { name: 'xl/worksheets/sheet1.xml', content: excelSheetXml(summary) }, { name: 'xl/worksheets/sheet2.xml', content: excelSheetXml(receipts) }, { name: 'xl/worksheets/sheet3.xml', content: excelSheetXml(mileage) }]); } export function downloadBlobFile(filename: string, blob: Blob): void { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.setAttribute('download', filename); document.body.appendChild(link); link.click(); document.body.removeChild(link); window.setTimeout(() => URL.revokeObjectURL(url), 1000); } export function buildReportSummary(params: { receipts: ReceiptRecord[]; mileageTrips: MileageTrip[]; taxYear: number }): string { const receiptTotal = params.receipts.reduce((sum, r) => sum + r.total, 0); const deductible = params.receipts.reduce((sum, r) => sum + r.deductibleAmount, 0) + params.mileageTrips.reduce((sum, m) => sum + m.deductibleAmount, 0); const lines = [`SnapLedger AI report for tax year ${params.taxYear}`, `Receipts: ${params.receipts.length} totaling ${formatMoney(receiptTotal)}`, ...params.receipts.map((r) => `- ${r.date} ${r.merchant}: ${formatMoney(r.total, r.currency)} (estimated deductible ${formatMoney(r.deductibleAmount, r.currency)})`), `Mileage trips: ${params.mileageTrips.length}`, ...params.mileageTrips.map((m) => `- ${m.date} ${m.fromLocation} -> ${m.toLocation}: ${m.miles.toFixed(1)} mi @ $${m.ratePerMile.toFixed(2)} = ${formatMoney(m.deductibleAmount)}`), `Estimated deductible total: ${formatMoney(deductible)}`, 'Attach the downloaded Excel, CSV, or PDF report file to this email before sending.', 'SnapLedger AI is an organization tool, not tax or legal advice.']; return lines.join(String.fromCharCode(10)); } export function downloadCsvFile(filename: string, csvContent: string): void {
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
