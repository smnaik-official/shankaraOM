import { apiBatchSave } from '../services/api';

export interface MiscIncomeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  category: string;
  amount: number;
  account: 'COMPANY' | 'PERSONAL';
  reference?: string;
  notes?: string;
}

export const STORAGE_KEY_MISC_INCOME = 'shankara_misc_income_data';
export const STORAGE_KEY_MISC_INCOME_CATEGORIES = 'shankara_misc_income_categories';

export const DEFAULT_MISC_INCOME_CATEGORIES: string[] = [
  'Affiliate Commission',
  'ITR / Tax Refund',
  'Referral / Finder Fee',
  'Interest Income',
  'Cashback / Rebate',
  'Grant / Incentive',
  'Other Income',
];

const dedupeById = <T extends { id?: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (!item.id) return true;
    const key = String(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const getStoredMiscIncome = (): MiscIncomeEntry[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MISC_INCOME);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? dedupeById(parsed) : [];
  } catch (e) {
    console.error('Failed to read misc income from localStorage:', e);
    return [];
  }
};

export const saveStoredMiscIncome = (entries: MiscIncomeEntry[]): void => {
  try {
    const clean = dedupeById(entries);
    localStorage.setItem(STORAGE_KEY_MISC_INCOME, JSON.stringify(clean));
    window.dispatchEvent(new Event('misc_income_updated'));
    window.dispatchEvent(new CustomEvent('notifications-changed'));
    apiBatchSave('misc_income', clean).catch(console.warn);
  } catch (e) {
    console.error('Failed to save misc income:', e);
  }
};

export const getStoredMiscIncomeCategories = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MISC_INCOME_CATEGORIES);
    if (!raw) return DEFAULT_MISC_INCOME_CATEGORIES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MISC_INCOME_CATEGORIES;
    const normalized = Array.from(
      new Set(
        parsed
          .map((item: any) => (typeof item === 'string' ? item.trim() : String(item?.name || '').trim()))
          .filter(Boolean)
      )
    );
    return normalized.length > 0 ? normalized : DEFAULT_MISC_INCOME_CATEGORIES;
  } catch {
    return DEFAULT_MISC_INCOME_CATEGORIES;
  }
};

export const saveStoredMiscIncomeCategories = (cats: string[]): void => {
  try {
    const normalized = Array.from(new Set(cats.map((c) => c.trim()).filter(Boolean)));
    localStorage.setItem(STORAGE_KEY_MISC_INCOME_CATEGORIES, JSON.stringify(normalized));
    window.dispatchEvent(new Event('misc_income_categories_updated'));
    const docs = normalized.map((name, idx) => ({ id: `misc-inc-cat-${idx + 1}`, name }));
    apiBatchSave('misc_income_categories', docs).catch(console.warn);
  } catch (e) {
    console.error('Failed to save misc income categories:', e);
  }
};
