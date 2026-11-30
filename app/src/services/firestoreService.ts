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
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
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

function makeSafeId(prefix: string): string {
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
        onData(null);
        return;
      }
      onData(snap.data() as UserProfile);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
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
  const ref = doc(db, 'users', params.uid);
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
  const path = `users/${uid}/receipts`;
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
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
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
    await setDoc(doc(db, 'users', uid, 'receipts', receiptId), {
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
    await updateDoc(doc(db, 'users', uid, 'receipts', receiptId), {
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
    await deleteDoc(doc(db, 'users', uid, 'receipts', receiptId));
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
  const path = `users/${uid}/vendorRules`;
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
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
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
  const merchantKey = normalizeMerchantKey(params.merchant);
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
  const path = `users/${uid}/mileage`;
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
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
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
    await setDoc(doc(db, 'users', uid, 'mileage', tripId), {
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
    await deleteDoc(doc(db, 'users', uid, 'mileage', tripId));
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

export async function clearSampleDataForUser(uid: string): Promise<void> {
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

export async function deleteAllUserData(uid: string): Promise<void> {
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
