import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  IRS_MILEAGE_RATES,
  SAMPLE_RECEIPT_IMAGES,
  type CurrencyCode,
  type MileageTrip,
  type ProfileType,
  type ReceiptRecord,
  type UserProfile,
  type VendorRule,
} from '../types/ledger';
import { computeDeductible, normalizeMerchantKey } from '../utils/exportUtils';
import { deleteReceiptFromStorage } from './storageService';

/* Email-verification persistence: Firestore rules require email_verified for cloud receipts/mileage. Before verification, Starter entries save on this device (keyed by user), appear in dashboard/exports only after that save succeeds, and migrate to Firestore once the email is verified. */ const LOCAL_EVENT = 'snapledger-local-ledger-changed'; type LocalLedger = { receipts: ReceiptRecord[]; mileage: MileageTrip[] }; const localKey = (uid: string) => `snapledger-local-${uid}`; function readLocal(uid: string): LocalLedger { try { const p = JSON.parse(localStorage.getItem(localKey(uid)) || '{}'); return { receipts: Array.isArray(p.receipts) ? p.receipts : [], mileage: Array.isArray(p.mileage) ? p.mileage : [] }; } catch { return { receipts: [], mileage: [] }; } } function writeLocal(uid: string, data: LocalLedger) { localStorage.setItem(localKey(uid), JSON.stringify(data)); window.dispatchEvent(new CustomEvent(LOCAL_EVENT)); } export function isCloudVerified(): boolean { return Boolean(auth.currentUser?.emailVerified); } function readLocalProfile(uid: string): Partial<UserProfile> | null { try { return JSON.parse(localStorage.getItem(`snapledger-profile-${uid}`) || 'null'); } catch { return null; } } function writeLocalProfile(uid: string, profile: Partial<UserProfile>) { try { localStorage.setItem(`snapledger-profile-${uid}`, JSON.stringify(profile)); } catch { /* device storage full */ } } export function plainSaveError(err: unknown, what = 'entry'): string { const m = err instanceof Error ? err.message : String(err || ''); if (m.includes('Missing or insufficient permissions') || m.includes('permission-denied')) return `This ${what} was not saved to the cloud because your email is not verified yet. Verify your email, then try again.`; if (m.toLowerCase().includes('network') || m.includes('unavailable')) return `This ${what} was not saved. Check your connection and try again.`; return `This ${what} was not saved. Please check the details and try again.`; } export async function migrateLocalLedger(uid: string): Promise<number> { if (!isCloudVerified()) return 0; const local = readLocal(uid); const localProfile = readLocalProfile(uid); if (localProfile && localProfile.uid) { try { await saveUserProfile(localProfile as Parameters<typeof saveUserProfile>[0]); } catch { /* profile may already exist */ } } let n = 0; for (const r of local.receipts) { await createReceipt(uid, { merchant: r.merchant, date: r.date, currency: r.currency, subtotal: r.subtotal, tax: r.tax, total: r.total, paymentLast4: r.paymentLast4, category: r.category, businessUsePercent: r.businessUsePercent, notes: r.notes, imageUrl: r.imageUrl, storagePath: r.storagePath, isSample: r.isSample, lowConfidenceFields: r.lowConfidenceFields }); n += 1; } for (const t of local.mileage) { await createMileageTrip(uid, { date: t.date, fromLocation: t.fromLocation, toLocation: t.toLocation, miles: t.miles, purpose: t.purpose, ratePerMile: t.ratePerMile, isSample: t.isSample }); n += 1; } if (n) writeLocal(uid, { receipts: [], mileage: [] }); return n; } function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function clampString(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampNumber(value: number, min: number, max: number): number {
  const num = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function normalizeIsoDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  return new Date().toISOString().slice(0, 10);
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        const local = readLocalProfile(uid); onData(local && local.uid ? (local as UserProfile) : null);
        return;
      }
      onData({ ...(snap.data() as UserProfile), ...(isCloudVerified() ? {} : (readLocalProfile(uid) || {})) });
    },
    (error) => {
      console.error('Profile load failed', error); const local = readLocalProfile(uid); onData(local && local.uid ? (local as UserProfile) : null);
    }
  );
}

export async function saveUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  profileType: ProfileType;
  currency: CurrencyCode;
  taxYear: number;
  onboardingComplete: boolean;
}): Promise<void> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid); writeLocalProfile(params.uid, { ...params }); if (!isCloudVerified()) return;
  const safeYear = Math.min(2035, Math.max(2020, Math.trunc(params.taxYear)));

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        email: clampString(params.email, 254, 'user@example.com'),
        displayName: clampString(params.displayName, 120, 'SnapLedger User'),
        profileType: params.profileType,
        currency: params.currency,
        taxYear: safeYear,
        onboardingComplete: params.onboardingComplete,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampString(params.displayName, 120, 'SnapLedger User'),
        profileType: params.profileType,
        currency: params.currency,
        taxYear: safeYear,
        onboardingComplete: params.onboardingComplete,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeReceipts(
  uid: string,
  onData: (receipts: ReceiptRecord[]) => void
): Unsubscribe {
  let remote: ReceiptRecord[] = []; const emit = () => { if (auth.currentUser && auth.currentUser.uid !== uid) return; onData([...readLocal(uid).receipts, ...remote].sort((a, b) => String(b.date).localeCompare(String(a.date)))); }; const onLocal = () => emit(); window.addEventListener(LOCAL_EVENT, onLocal); emit(); const path = `users/${uid}/receipts`;
  const q = query(
    collection(db, 'users', uid, 'receipts'),
    where('userId', '==', uid),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: ReceiptRecord[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ReceiptRecord, 'id'>),
        id: d.id,
      }));
      remote = rows; emit();
    },
    (error) => {
      console.error('Cloud ledger load failed; showing entries saved on this device.', error); emit();
    }
  );
}

export async function createReceipt(
  uid: string,
  input: {
    id?: string;
    merchant: string;
    date: string;
    currency: string;
    subtotal: number;
    tax: number;
    total: number;
    paymentLast4: string;
    category: string;
    businessUsePercent: number;
    notes: string;
    imageUrl: string;
    storagePath: string;
    isSample: boolean;
    lowConfidenceFields: string[];
  }
): Promise<string> {
  const receiptId = input.id ? input.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) : makeSafeId('rec');
  const path = `users/${uid}/receipts/${receiptId}`;
  const total = clampNumber(input.total, 0, 10_000_000);
  const pct = clampNumber(input.businessUsePercent, 0, 100);
  const deductibleAmount = computeDeductible(total, pct);

  try {
    if (!isCloudVerified()) { const local = readLocal(uid); const record: ReceiptRecord = { id: `local_${receiptId}`, userId: uid, merchant: clampString(input.merchant, 120, 'Unknown Merchant'), date: normalizeIsoDate(input.date), currency: clampString(input.currency, 6, 'USD').toUpperCase(), subtotal: clampNumber(input.subtotal, 0, 10_000_000), tax: clampNumber(input.tax, 0, 10_000_000), total, paymentLast4: (input.paymentLast4 || '').replace(/\D/g, '').slice(-4), category: clampString(input.category, 80, 'Other Business Expense'), businessUsePercent: pct, deductibleAmount, notes: clampString(input.notes, 500, ''), imageUrl: clampString(input.imageUrl, 2048, ''), storagePath: clampString(input.storagePath, 512, ''), isSample: Boolean(input.isSample), lowConfidenceFields: (input.lowConfidenceFields || []).slice(0, 12), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; local.receipts = [record, ...local.receipts.filter((r) => r.id !== record.id)]; writeLocal(uid, local); return record.id; } await setDoc(doc(db, 'users', uid, 'receipts', receiptId), {
      userId: uid,
      merchant: clampString(input.merchant, 120, 'Unknown Merchant'),
      date: normalizeIsoDate(input.date),
      currency: clampString(input.currency, 6, 'USD').toUpperCase(),
      subtotal: clampNumber(input.subtotal, 0, 10_000_000),
      tax: clampNumber(input.tax, 0, 10_000_000),
      total,
      paymentLast4: (input.paymentLast4 || '').replace(/\D/g, '').slice(-4),
      category: clampString(input.category, 80, 'Other Business Expense'),
      businessUsePercent: pct,
      deductibleAmount,
      notes: clampString(input.notes, 500, ''),
      imageUrl: clampString(input.imageUrl, 2048, ''),
      storagePath: clampString(input.storagePath, 512, ''),
      isSample: Boolean(input.isSample),
      lowConfidenceFields: (input.lowConfidenceFields || [])
        .filter((f): f is string => typeof f === 'string' && f.length > 0)
        .slice(0, 12),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return receiptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReceipt(
  uid: string,
  receiptId: string,
  updates: {
    merchant: string;
    date: string;
    currency: string;
    subtotal: number;
    tax: number;
    total: number;
    paymentLast4: string;
    category: string;
    businessUsePercent: number;
    notes: string;
    lowConfidenceFields: string[];
  }
): Promise<void> {
  const path = `users/${uid}/receipts/${receiptId}`;
  const total = clampNumber(updates.total, 0, 10_000_000);
  const pct = clampNumber(updates.businessUsePercent, 0, 100);
  const deductibleAmount = computeDeductible(total, pct);

  try {
    if (receiptId.startsWith('local_')) { const local = readLocal(uid); local.receipts = local.receipts.map((r) => r.id === receiptId ? { ...r, merchant: clampString(updates.merchant, 120, 'Unknown Merchant'), date: normalizeIsoDate(updates.date), currency: clampString(updates.currency, 6, 'USD').toUpperCase(), subtotal: clampNumber(updates.subtotal, 0, 10_000_000), tax: clampNumber(updates.tax, 0, 10_000_000), total, paymentLast4: (updates.paymentLast4 || '').replace(/\D/g, '').slice(-4), category: clampString(updates.category, 80, 'Other Business Expense'), businessUsePercent: pct, deductibleAmount, notes: clampString(updates.notes, 500, ''), lowConfidenceFields: (updates.lowConfidenceFields || []).slice(0, 12), updatedAt: new Date().toISOString() } : r); writeLocal(uid, local); return; } await updateDoc(doc(db, 'users', uid, 'receipts', receiptId), {
      merchant: clampString(updates.merchant, 120, 'Unknown Merchant'),
      date: normalizeIsoDate(updates.date),
      currency: clampString(updates.currency, 6, 'USD').toUpperCase(),
      subtotal: clampNumber(updates.subtotal, 0, 10_000_000),
      tax: clampNumber(updates.tax, 0, 10_000_000),
      total,
      paymentLast4: (updates.paymentLast4 || '').replace(/\D/g, '').slice(-4),
      category: clampString(updates.category, 80, 'Other Business Expense'),
      businessUsePercent: pct,
      deductibleAmount,
      notes: clampString(updates.notes, 500, ''),
      lowConfidenceFields: (updates.lowConfidenceFields || [])
        .filter((f): f is string => typeof f === 'string' && f.length > 0)
        .slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReceipt(
  uid: string,
  receiptId: string,
  storagePath?: string
): Promise<void> {
  const path = `users/${uid}/receipts/${receiptId}`;
  try {
    if (receiptId.startsWith('local_')) { const local = readLocal(uid); local.receipts = local.receipts.filter((r) => r.id !== receiptId); writeLocal(uid, local); return; } await deleteDoc(doc(db, 'users', uid, 'receipts', receiptId));
    if (storagePath) {
      await deleteReceiptFromStorage(storagePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeVendorRules(
  uid: string,
  onData: (rules: VendorRule[]) => void
): Unsubscribe {
  let remote: VendorRule[] = []; const emit = () => onData(remote); if (!isCloudVerified()) { emit(); return () => undefined; } const path = `users/${uid}/vendorRules`;
  const q = query(
    collection(db, 'users', uid, 'vendorRules'),
    where('userId', '==', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: VendorRule[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<VendorRule, 'id'>),
        id: d.id,
      }));
      remote = rows; emit();
    },
    (error) => {
      console.error('Cloud ledger load failed; showing entries saved on this device.', error); emit();
    }
  );
}

export async function upsertVendorRule(
  uid: string,
  params: {
    merchant: string;
    category: string;
    businessUsePercent: number;
  }
): Promise<void> {
  if (!isCloudVerified()) return; const merchantKey = normalizeMerchantKey(params.merchant);
  const ruleId = `rule_${merchantKey}`.slice(0, 120);
  const path = `users/${uid}/vendorRules/${ruleId}`;
  const ref = doc(db, 'users', uid, 'vendorRules', ruleId);

  try {
    const snap = await getDoc(ref);
    const pct = clampNumber(params.businessUsePercent, 0, 100);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        merchantKey,
        merchantDisplay: clampString(params.merchant, 120, 'Merchant'),
        category: clampString(params.category, 80, 'Other Business Expense'),
        businessUsePercent: pct,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        merchantDisplay: clampString(params.merchant, 120, 'Merchant'),
        category: clampString(params.category, 80, 'Other Business Expense'),
        businessUsePercent: pct,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVendorRule(uid: string, ruleId: string): Promise<void> {
  const path = `users/${uid}/vendorRules/${ruleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vendorRules', ruleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMileageTrips(
  uid: string,
  onData: (trips: MileageTrip[]) => void
): Unsubscribe {
  let remote: MileageTrip[] = []; const emit = () => { if (auth.currentUser && auth.currentUser.uid !== uid) return; onData([...readLocal(uid).mileage, ...remote].sort((a, b) => String(b.date).localeCompare(String(a.date)))); }; const onLocal = () => emit(); window.addEventListener(LOCAL_EVENT, onLocal); emit(); const path = `users/${uid}/mileage`;
  const q = query(
    collection(db, 'users', uid, 'mileage'),
    where('userId', '==', uid),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: MileageTrip[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<MileageTrip, 'id'>),
        id: d.id,
      }));
      remote = rows; emit();
    },
    (error) => {
      console.error('Cloud ledger load failed; showing entries saved on this device.', error); emit();
    }
  );
}

export async function createMileageTrip(
  uid: string,
  input: {
    date: string;
    fromLocation: string;
    toLocation: string;
    miles: number;
    purpose: string;
    ratePerMile: number;
    isSample?: boolean;
  }
): Promise<string> {
  const tripId = makeSafeId('trip');
  const path = `users/${uid}/mileage/${tripId}`;
  const miles = clampNumber(input.miles, 0.1, 100_000);
  const rate = Math.min(10, Math.max(0, Number.isFinite(input.ratePerMile) ? input.ratePerMile : 0.725));
  const deductibleAmount = Math.round(miles * rate * 100) / 100;

  try {
    if (!isCloudVerified()) { const local = readLocal(uid); const trip: MileageTrip = { id: `local_${tripId}`, userId: uid, date: normalizeIsoDate(input.date), fromLocation: clampString(input.fromLocation, 160, 'Origin'), toLocation: clampString(input.toLocation, 160, 'Destination'), miles, purpose: clampString(input.purpose, 200, 'Business trip'), ratePerMile: rate, deductibleAmount, isSample: Boolean(input.isSample), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; local.mileage = [trip, ...local.mileage.filter((t) => t.id !== trip.id)]; writeLocal(uid, local); return trip.id; } await setDoc(doc(db, 'users', uid, 'mileage', tripId), {
      userId: uid,
      date: normalizeIsoDate(input.date),
      fromLocation: clampString(input.fromLocation, 160, 'Origin'),
      toLocation: clampString(input.toLocation, 160, 'Destination'),
      miles,
      purpose: clampString(input.purpose, 200, 'Business trip'),
      ratePerMile: rate,
      deductibleAmount,
      isSample: Boolean(input.isSample),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tripId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMileageTrip(uid: string, tripId: string): Promise<void> {
  const path = `users/${uid}/mileage/${tripId}`;
  try {
    if (tripId.startsWith('local_')) { const local = readLocal(uid); local.mileage = local.mileage.filter((t) => t.id !== tripId); writeLocal(uid, local); return; } await deleteDoc(doc(db, 'users', uid, 'mileage', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleDataForUser(params: {
  uid: string;
  profileType: ProfileType;
  currency: CurrencyCode;
  taxYear: number;
}): Promise<void> {
  const { uid, currency, taxYear } = params;
  const yearPrefix = String(taxYear);
  const rate = IRS_MILEAGE_RATES[taxYear] ?? 0.725;

  const sampleReceipts = [
    {
      merchant: 'Harbor Supply Co',
      date: `${yearPrefix}-11-18`,
      currency,
      subtotal: 62.5,
      tax: 5.16,
      total: 67.66,
      paymentLast4: '4821',
      category: 'Tools & Equipment',
      businessUsePercent: 100,
      notes: 'Milwaukee Drill Bit Set (18 pc), Heavy Duty Tarps',
      imageUrl: SAMPLE_RECEIPT_IMAGES.hardware,
      storagePath: '',
      isSample: true,
      lowConfidenceFields: [],
    },
    {
      merchant: 'Crestline Fuel Station #104',
      date: `${yearPrefix}-11-22`,
      currency,
      subtotal: 41.8,
      tax: 3.92,
      total: 45.72,
      paymentLast4: '9014',
      category: 'Car & Truck Expenses',
      businessUsePercent: 85,
      notes: 'Unleaded Regular 11.420 gal — client delivery route',
      imageUrl: SAMPLE_RECEIPT_IMAGES.fuel,
      storagePath: '',
      isSample: true,
      lowConfidenceFields: ['businessUsePercent'],
    },
    {
      merchant: 'Metro Parcel & Box',
      date: `${yearPrefix}-11-25`,
      currency,
      subtotal: 42.5,
      tax: 3.4,
      total: 45.9,
      paymentLast4: '4821',
      category: 'Shipping & Postage',
      businessUsePercent: 100,
      notes: '25x Poly Mailers 10x13, Priority Mail Label 2-Day',
      imageUrl: SAMPLE_RECEIPT_IMAGES.shipping,
      storagePath: '',
      isSample: true,
      lowConfidenceFields: [],
    },
  ];

  const sampleTrips = [
    {
      date: `${yearPrefix}-11-18`,
      fromLocation: 'Home Studio',
      toLocation: 'Harbor Supply Co & Client Jobsite',
      miles: 24.6,
      purpose: 'Pick up hardware supplies & on-site installation',
      ratePerMile: rate,
      isSample: true,
    },
    {
      date: `${yearPrefix}-11-25`,
      fromLocation: 'Fulfillment Desk',
      toLocation: 'Metro Parcel & Box Dropoff',
      miles: 11.4,
      purpose: 'Drop off customer orders & purchase shipping mailers',
      ratePerMile: rate,
      isSample: true,
    },
  ];

  await Promise.all([
    ...sampleReceipts.map((r) => createReceipt(uid, r)),
    ...sampleTrips.map((t) => createMileageTrip(uid, t)),
  ]);
}

export async function clearSampleDataForUser(uid: string): Promise<void> { const local = readLocal(uid); writeLocal(uid, { receipts: local.receipts.filter((r) => !r.isSample), mileage: local.mileage.filter((t) => !t.isSample) }); if (!isCloudVerified()) return;
  try {
    const receiptsSnap = await getDocs(
      query(collection(db, 'users', uid, 'receipts'), where('userId', '==', uid), where('isSample', '==', true))
    );
    const mileageSnap = await getDocs(
      query(collection(db, 'users', uid, 'mileage'), where('userId', '==', uid), where('isSample', '==', true))
    );

    const batch = writeBatch(db);
    receiptsSnap.docs.forEach((d) => batch.delete(d.ref));
    mileageSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/sampleData`);
  }
}

export async function deleteAllUserData(uid: string): Promise<void> { writeLocal(uid, { receipts: [], mileage: [] }); try { localStorage.removeItem(`snapledger-profile-${uid}`); } catch { /* ignore */ } if (!isCloudVerified()) return;
  try {
    const [receiptsSnap, rulesSnap, mileageSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'receipts'), where('userId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'vendorRules'), where('userId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'mileage'), where('userId', '==', uid))),
    ]);

    // Delete any Storage objects first
    await Promise.all(
      receiptsSnap.docs.map((d) => {
        const data = d.data() as ReceiptRecord;
        return data.storagePath ? deleteReceiptFromStorage(data.storagePath) : Promise.resolve();
      })
    );

    // Delete subcollection documents while /users/{uid} still exists (Master Gate invariant)
    const batch = writeBatch(db);
    receiptsSnap.docs.forEach((d) => batch.delete(d.ref));
    rulesSnap.docs.forEach((d) => batch.delete(d.ref));
    mileageSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();

    // Finally delete parent user document
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
