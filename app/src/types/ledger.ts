export type ProfileType = 'gig_driver' | 'freelancer' | 'ecommerce_seller' | 'contractor';

export type CurrencyCode = 'USD' | 'CAD' | 'GBP' | 'EUR' | 'AUD';

export type ScreenKey =
  | 'dashboard'
  | 'scan'
  | 'receipts'
  | 'mileage'
  | 'export'
  | 'onboarding';

export const SCHEDULE_C_CATEGORIES = [
  'Car & Truck Expenses',
  'Supplies & Materials',
  'Shipping & Postage',
  'Software & Subscriptions',
  'Advertising & Marketing',
  'Meals (50% Business)',
  'Travel & Lodging',
  'Utilities & Phone',
  'Office Expenses',
  'Repairs & Maintenance',
  'Contract Labor',
  'Tools & Equipment',
  'Insurance & Licenses',
  'Other Business Expense',
] as const;

export type ScheduleCCategory = (typeof SCHEDULE_C_CATEGORIES)[number];

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string }> = {
  USD: { symbol: '$', label: 'USD ($)' },
  CAD: { symbol: 'C$', label: 'CAD (C$)' },
  GBP: { symbol: '£', label: 'GBP (£)' },
  EUR: { symbol: '€', label: 'EUR (€)' },
  AUD: { symbol: 'A$', label: 'AUD (A$)' },
};

export const IRS_MILEAGE_RATES: Record<number, number> = {
  2024: 0.67,
  2025: 0.70,
  2026: 0.76, // Jul 1–Dec 31, 2026 (Jan 1–Jun 30, 2026: 0.725 — see getIrsMileageRate)
};

export function getIrsMileageRate(dateStr: string): number { const year = Number(String(dateStr).slice(0, 4)) || new Date().getFullYear(); if (year === 2026) return String(dateStr) >= '2026-07-01' ? 0.76 : 0.725; return IRS_MILEAGE_RATES[year] ?? IRS_MILEAGE_RATES[2026]; } export const IRS_RATE_LABEL_2026 = '2026 IRS standard mileage rate: $0.725/mi (Jan 1-Jun 30, 2026) / $0.76/mi (Jul 1-Dec 31, 2026)'; export const PROFILE_OPTIONS: Array<{
  id: ProfileType;
  title: string;
  subtitle: string;
  defaultCategories: string;
}> = [
  {
    id: 'gig_driver',
    title: 'Gig Driver',
    subtitle: 'Uber, Lyft, DoorDash, Instacart & local courier',
    defaultCategories: 'Fuel, car washes, phone mounts, mileage tracking',
  },
  {
    id: 'freelancer',
    title: 'Freelancer & Creator',
    subtitle: 'Designers, developers, writers, consultants',
    defaultCategories: 'Software subscriptions, client meals, home office gear',
  },
  {
    id: 'ecommerce_seller',
    title: 'E-Commerce Seller',
    subtitle: 'Etsy, Shopify, eBay & boutique makers',
    defaultCategories: 'Shipping labels, poly mailers, inventory materials',
  },
  {
    id: 'contractor',
    title: 'Solo Contractor',
    subtitle: 'Trades, repairs, landscaping & field services',
    defaultCategories: 'Hardware, job supplies, tools, vehicle mileage',
  },
];

export const SAMPLE_RECEIPT_IMAGES = {
  hardware: '/src/assets/images/sample_receipt_hardware_1796043989962.jpg',
  fuel: '/src/assets/images/sample_receipt_fuel_1796043991075.jpg',
  shipping: '/src/assets/images/sample_receipt_shipping_1796043991343.jpg',
  hero: '/src/assets/images/hero_receipt_desk_1796043989366.jpg',
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  profileType: ProfileType;
  currency: CurrencyCode;
  taxYear: number;
  onboardingComplete: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReceiptRecord {
  id: string;
  userId: string;
  merchant: string;
  date: string;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  paymentLast4: string;
  category: string;
  businessUsePercent: number;
  deductibleAmount: number;
  notes: string;
  imageUrl: string;
  storagePath: string;
  isSample: boolean;
  lowConfidenceFields: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VendorRule {
  id: string;
  userId: string;
  merchantKey: string;
  merchantDisplay: string;
  category: string;
  businessUsePercent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MileageTrip {
  id: string;
  userId: string;
  date: string;
  fromLocation: string;
  toLocation: string;
  miles: number;
  purpose: string;
  ratePerMile: number;
  deductibleAmount: number;
  isSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UsageSummary {
  scansUsed: number;
  scanLimit: number;
  remaining: number;
  plan: 'free' | 'pro';
}

export interface ExtractedReceipt {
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
