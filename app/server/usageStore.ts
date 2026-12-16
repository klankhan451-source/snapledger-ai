import fs from 'node:fs';
import path from 'node:path';
import { FREE_SCAN_LIMIT } from './config.ts';

export interface UserUsageRecord {
  scansUsed: number;
  plan: 'free' | 'pro';
  updatedAt: string;
  proExpiresAt?: string;
}

export interface UsageSummary {
  scansUsed: number;
  scanLimit: number;
  remaining: number;
  plan: 'free' | 'pro';
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const USAGE_FILE = path.join(DATA_DIR, 'scan-usage.json');

let writeQueue: Promise<void> = Promise.resolve();

function ensureStore(): Record<string, UserUsageRecord> {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USAGE_FILE)) {
    fs.writeFileSync(USAGE_FILE, JSON.stringify({}, null, 2), 'utf-8');
    return {};
  }
  try {
    const raw = fs.readFileSync(USAGE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, UserUsageRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(data: Record<string, UserUsageRecord>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${USAGE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, USAGE_FILE);
}

function enqueue<T>(fn: () => T): Promise<T> {
  const next = writeQueue.then(() => fn());
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function toSummary(record?: UserUsageRecord): UsageSummary {
  const scansUsed = record?.scansUsed ?? 0;
  const expired = record?.proExpiresAt && Date.now() > Date.parse(record.proExpiresAt);
  const plan = expired ? 'free' : (record?.plan ?? 'free');
  return {
    scansUsed,
    scanLimit: FREE_SCAN_LIMIT,
    remaining: Math.max(0, FREE_SCAN_LIMIT - scansUsed),
    plan,
  };
}

export async function getUserUsage(uid: string): Promise<UsageSummary> {
  return enqueue(() => {
    const store = ensureStore();
    return toSummary(store[uid]);
  });
}

export async function checkCanScan(uid: string): Promise<{ allowed: boolean; usage: UsageSummary }> {
  return enqueue(() => {
    const store = ensureStore();
    const record = store[uid];
    const summary = toSummary(record);
    const allowed = summary.plan === 'pro' || summary.scansUsed < FREE_SCAN_LIMIT;
    return { allowed, usage: summary };
  });
}

export async function incrementScanUsage(uid: string): Promise<UsageSummary> {
  return enqueue(() => {
    const store = ensureStore();
    const existing = store[uid] ?? { scansUsed: 0, plan: 'free', updatedAt: new Date().toISOString() };
    const updated: UserUsageRecord = {
      scansUsed: existing.scansUsed + 1,
      plan: existing.plan,
      ...(existing.proExpiresAt ? { proExpiresAt: existing.proExpiresAt } : {}),
      updatedAt: new Date().toISOString(),
    };
    store[uid] = updated;
    writeStore(store);
    return toSummary(updated);
  });
}

export async function deleteUserUsage(uid: string): Promise<void> {
  return enqueue(() => {
    const store = ensureStore();
    if (uid in store) {
      delete store[uid];
      writeStore(store);
    }
  });
}

export async function setUserPlanPro(uid: string, proExpiresAt?: string | null): Promise<UsageSummary> {
  return enqueue(() => {
    const store = ensureStore();
    const existing = store[uid] ?? { scansUsed: 0, plan: 'free' as const, updatedAt: new Date().toISOString() };
    const updated: UserUsageRecord = {
      scansUsed: existing.scansUsed,
      plan: 'pro',
      ...(proExpiresAt ? { proExpiresAt } : {}),
      updatedAt: new Date().toISOString(),
    };
    store[uid] = updated;
    writeStore(store);
    return toSummary(updated);
  });
}
