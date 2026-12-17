import { auth } from '../lib/firebase';
import type { ExtractedReceipt, ProfileType, UsageSummary } from '../types/ledger';

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to continue.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export class ScanLimitError extends Error {
  usage: UsageSummary;
  constructor(message: string, usage: UsageSummary) {
    super(message);
    this.name = 'ScanLimitError';
    this.usage = usage;
  }
}

export async function fetchServerUsage(): Promise<UsageSummary> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/usage', { method: 'GET', headers });
  const data = (await res.json()) as { usage?: UsageSummary; error?: string };
  if (!res.ok || !data.usage) {
    throw new Error(data.error || 'Failed to check scan quota.');
  }
  return data.usage;
}

export async function scanReceiptViaServer(params: {
  base64Data: string;
  mimeType: string;
  profileType: ProfileType;
  defaultCurrency: string;
}): Promise<{ extracted: ExtractedReceipt; usage: UsageSummary }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/scan-receipt', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as {
    extracted?: ExtractedReceipt;
    usage?: UsageSummary;
    code?: string;
    error?: string;
  };

  if (res.status === 402 && data.code === 'FREE_SCAN_LIMIT_REACHED' && data.usage) {
    throw new ScanLimitError(data.error || 'Free plan scan limit reached.', data.usage);
  }

  if (!res.ok || !data.extracted || !data.usage) {
    console.error('Receipt scan failed', data.error); throw new Error('AI scan is unavailable right now. Your receipt was not saved by AI scan. Enter it manually instead, or try again later.');
  }

  return { extracted: data.extracted, usage: data.usage };
}

export async function runDemoExtract(sampleId: 'hardware' | 'fuel' | 'shipping'): Promise<ExtractedReceipt> {
  const res = await fetch('/api/demo-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sampleId }),
  });
  const data = (await res.json()) as { extracted?: ExtractedReceipt; error?: string };
  if (!res.ok || !data.extracted) {
    throw new Error(data.error || 'Sample receipt extraction failed.');
  }
  return data.extracted;
}

export async function deleteServerAccountData(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account/data', {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to delete server usage record.');
  }
}

export async function activateLicense(code: string): Promise<UsageSummary> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/license/activate', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code }),
  });
  const data = (await res.json()) as { usage?: UsageSummary; error?: string };
  if (!res.ok || !data.usage) {
    throw new Error(data.error || 'License activation failed.');
  }
  return data.usage;
}
