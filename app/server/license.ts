import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LICENSE_FILE = path.join(DATA_DIR, 'licenses.json');

interface LicenseState {
  claimedByEmail: Record<string, string>;
  activatedBy: Record<string, { uid: string; email: string; at: string }>;
}

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => T): Promise<T> {
  const next = writeQueue.then(() => fn());
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function loadPool(): string[] {
  return (process.env.LICENSE_POOL ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

export function claimKeyValid(key: unknown): boolean {
  const expected = (process.env.CLAIM_KEY ?? '').trim();
  const given = typeof key === 'string' ? key.trim() : '';
  return expected.length >= 8 && given === expected;
}

function ensureState(): LicenseState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LICENSE_FILE)) {
    const empty: LicenseState = { claimedByEmail: {}, activatedBy: {} };
    fs.writeFileSync(LICENSE_FILE, JSON.stringify(empty, null, 2), 'utf-8');
    return empty;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf-8')) as LicenseState;
    if (parsed && typeof parsed === 'object') {
      return {
        claimedByEmail: parsed.claimedByEmail ?? {},
        activatedBy: parsed.activatedBy ?? {},
      };
    }
  } catch {
    /* fall through to empty state */
  }
  return { claimedByEmail: {}, activatedBy: {} };
}

function writeState(state: LicenseState): void {
  const tmpFile = `${LICENSE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, LICENSE_FILE);
}

export async function claimCode(
  emailRaw: unknown,
  keyRaw: unknown
): Promise<{ code: string } | { error: string }> {
  if (!claimKeyValid(keyRaw)) {
    return { error: 'Invalid claim key. Please use the link from your purchase delivery.' };
  }
  const email = typeof emailRaw === 'string' ? emailRaw.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return { error: 'Please enter a valid email address.' };
  }
  return enqueue(() => {
    const state = ensureState();
    const existing = state.claimedByEmail[email];
    if (existing) {
      return { code: existing };
    }
    const used = new Set<string>([
      ...Object.values(state.claimedByEmail),
      ...Object.keys(state.activatedBy),
    ]);
    const next = loadPool().find((c) => !used.has(c));
    if (!next) {
      return { error: 'No license codes are currently available. Please contact support.' };
    }
    state.claimedByEmail[email] = next;
    writeState(state);
    return { code: next };
  });
}

export function demoExpiry(codeRaw: unknown): string | null {
  const code = typeof codeRaw === 'string' ? codeRaw.trim().toUpperCase() : '';
  for (const part of (process.env.DEMO_LICENSE_EXPIRY ?? '').split(',')) {
    const [c, exp] = part.split('=').map((x) => x?.trim());
    if (c?.toUpperCase() === code && exp) return exp;
  }
  return null;
}
export async function activateCode(
  uid: string,
  email: string,
  codeRaw: unknown
): Promise<{ ok: true } | { error: string }> {
  const code = typeof codeRaw === 'string' ? codeRaw.trim().toUpperCase() : '';
  if (!code || !loadPool().includes(code)) {
    return { error: 'This license code is not valid.' };
  }
  const exp = demoExpiry(code);
  if (exp && Date.now() > Date.parse(exp)) return { error: 'This demo license has expired.' };
  return enqueue(() => {
    const state = ensureState();
    const existing = state.activatedBy[code];
    if (existing && existing.uid !== uid) {
      return { error: 'This license code has already been used on another account.' };
    }
    state.activatedBy[code] = { uid, email, at: new Date().toISOString() };
    writeState(state);
    return { ok: true as const };
  });
}
