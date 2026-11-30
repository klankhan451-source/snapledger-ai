import fs from 'node:fs';
import path from 'node:path';

export const FREE_SCAN_LIMIT = 5;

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

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

export function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json not found');
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}
