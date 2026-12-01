/**
 * Date utility for formatting dates across the entire application.
 * Consistent standard format: DD MM YYYY (e.g. 18 Oct 2026)
 */

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const formatDateDMY = (dateInput: string | Date | null | undefined): string => {
  if (!dateInput) return '';

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed) return '';

    // If already in DD MMM YYYY format (e.g. "18 Oct 2026" or "05 Sep 2026")
    if (/^\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}$/.test(trimmed)) {
      const parts = trimmed.split(/\s+/);
      const day = parts[0].padStart(2, '0');
      const monthStr = parts[1].slice(0, 3);
      const monthCapitalized = monthStr.charAt(0).toUpperCase() + monthStr.slice(1).toLowerCase();
      return `${day} ${monthCapitalized} ${parts[2]}`;
    }

    // In YYYY-MM-DD or ISO format YYYY-MM-DDTHH:mm:ss...
    const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      const monthIdx = parseInt(month, 10) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day.padStart(2, '0')} ${MONTHS_SHORT[monthIdx]} ${year}`;
      }
    }

    // In DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (dmyMatch) {
      const [, day, month, year] = dmyMatch;
      const monthIdx = parseInt(month, 10) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${day.padStart(2, '0')} ${MONTHS_SHORT[monthIdx]} ${year}`;
      }
    }
  }

  try {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);
    const day = String(d.getDate()).padStart(2, '0');
    const month = MONTHS_SHORT[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return String(dateInput);
  }
};

/**
 * Alias to formatDateDMY for consistent DD MM YYYY formatting
 */
export const formatDateDDMMYYYY = formatDateDMY;

export const formatMonthYear = (monthStr: string): string => {
  if (!monthStr) return '';
  try {
    const [y, m] = monthStr.split('-').map(Number);
    if (!y || !m) return monthStr;
    const date = new Date(y, m - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  } catch {
    return monthStr;
  }
};

export const getYearMonthStr = (date: Date = new Date()): string => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export const formatISODateLocal = (date: Date): string => {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/**
 * Indian Financial Year runs April 1 of Year Y to March 31 of Year Y+1.
 * Example: April 2026 – March 2027 returns 2026 (FY 2026-27).
 */
export const getFinancialYearStart = (date: Date = new Date()): number => {
  const month = date.getMonth() + 1; // 1-12
  return month >= 4 ? date.getFullYear() : date.getFullYear() - 1;
};

export const getFinancialYearLabel = (fyStartYear: number): string => {
  const fyEnd2 = String((fyStartYear + 1) % 100).padStart(2, '0');
  return `FY ${fyStartYear}-${fyEnd2}`;
};

export const getFinancialYearShortRange = (fyStartYear: number): string => {
  return `Apr ${fyStartYear} – Mar ${fyStartYear + 1}`;
};

export const getFinancialYearDateRange = (fyStartYear: number) => {
  const start = new Date(fyStartYear, 3, 1, 0, 0, 0, 0); // April 1
  const end = new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999); // March 31
  const fyEnd2 = String((fyStartYear + 1) % 100).padStart(2, '0');
  return {
    fyStartYear,
    fyEndYear: fyStartYear + 1,
    fyLabel: `FY ${fyStartYear}-${fyEnd2}`,
    fyShortSpan: `Apr ${String(fyStartYear).slice(-2)} - Mar ${fyEnd2}`,
    start,
    end,
    startStr: `${fyStartYear}-04-01`,
    endStr: `${fyStartYear + 1}-03-31`,
  };
};

export interface FinancialQuarterInfo {
  fyStartYear: number;
  fyLabel: string;
  quarterNum: 1 | 2 | 3 | 4;
  monthsShort: string;
  label: string;
  fullLabel: string;
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
  monthPrefixes: [string, string, string];
}

/**
 * Indian Financial Year Quarters:
 * - Q1: April – June
 * - Q2: July – September
 * - Q3: October – December
 * - Q4: January – March (next calendar year, same FY)
 */
export const getFinancialQuarterInfo = (date: Date = new Date()): FinancialQuarterInfo => {
  const month = date.getMonth() + 1; // 1-12
  const fyStartYear = getFinancialYearStart(date);
  const fyEnd2 = String((fyStartYear + 1) % 100).padStart(2, '0');
  const fyLabel = `FY ${fyStartYear}-${fyEnd2}`;
  const quarterNum = (Math.floor(((month + 8) % 12) / 3) + 1) as 1 | 2 | 3 | 4;

  const calYear = quarterNum === 4 ? fyStartYear + 1 : fyStartYear;
  const startMonthIdx =
    quarterNum === 1 ? 3 : quarterNum === 2 ? 6 : quarterNum === 3 ? 9 : 0;
  const monthsShort =
    quarterNum === 1
      ? 'Apr - Jun'
      : quarterNum === 2
      ? 'Jul - Sep'
      : quarterNum === 3
      ? 'Oct - Dec'
      : 'Jan - Mar';

  const start = new Date(calYear, startMonthIdx, 1, 0, 0, 0, 0);
  const end = new Date(calYear, startMonthIdx + 3, 0, 23, 59, 59, 999);
  const monthPrefixes: [string, string, string] = [
    `${calYear}-${String(startMonthIdx + 1).padStart(2, '0')}`,
    `${calYear}-${String(startMonthIdx + 2).padStart(2, '0')}`,
    `${calYear}-${String(startMonthIdx + 3).padStart(2, '0')}`,
  ];

  return {
    fyStartYear,
    fyLabel,
    quarterNum,
    monthsShort,
    label: `Q${quarterNum} ${fyStartYear}-${fyEnd2}`,
    fullLabel: `Q${quarterNum} ${fyStartYear}-${fyEnd2} (${monthsShort})`,
    start,
    end,
    startStr: formatISODateLocal(start),
    endStr: formatISODateLocal(end),
    monthPrefixes,
  };
};

export const getPreviousFinancialQuarterInfo = (date: Date = new Date()): FinancialQuarterInfo => {
  const currentQ = getFinancialQuarterInfo(date);
  const prevStart = new Date(currentQ.start.getFullYear(), currentQ.start.getMonth() - 3, 1);
  return getFinancialQuarterInfo(prevStart);
};
