export type BillingFrequency = 'Monthly' | 'Quarterly' | 'Yearly';

export interface RecurringScheduleInput {
  id: string;
  frequency?: BillingFrequency | string;
  dayOfMonth?: number;
  nextBillingDate?: string; // Optional YYYY-MM-DD next due / anchor date
}

export interface RecurringScheduleStatus {
  isDue: boolean;
  isDoneInTargetMonth: boolean;
  isOverdue: boolean;
  dueDate: string; // Valid YYYY-MM-DD
  nextDueDate: string; // Valid YYYY-MM-DD
  lastBilledDate?: string;
}

export const getFrequencyMonths = (frequency?: string): number => {
  if (frequency === 'Yearly') return 12;
  if (frequency === 'Quarterly') return 3;
  return 1;
};

export const addMonthsToYm = (ym: string, monthsToAdd: number): string => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const d = new Date(y, m - 1 + monthsToAdd, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const buildClampedMonthDate = (ym: string, dayOfMonth: number = 1): string => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return `${ym}-01`;
  const daysInMonth = new Date(y, m, 0).getDate();
  const safeDay = Math.min(Math.max(1, Number(dayOfMonth) || 1), daysInMonth);
  return `${y}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
};

export const computeNextBillingDateAfterGeneration = (
  billedDateStr: string,
  frequency?: string,
  dayOfMonth: number = 1
): string => {
  const ym = billedDateStr.slice(0, 7);
  const nextYm = addMonthsToYm(ym, getFrequencyMonths(frequency));
  return buildClampedMonthDate(nextYm, dayOfMonth);
};

/**
 * Evaluates whether a Monthly / Quarterly / Yearly recurring template is due in targetMonth ('YYYY-MM').
 * Respects explicit `nextBillingDate` overrides as well as the last generated/posted record date + billing interval.
 */
export const getRecurringScheduleStatus = (
  template: RecurringScheduleInput,
  historyDates: string[],
  targetMonth: string
): RecurringScheduleStatus => {
  const intervalMonths = getFrequencyMonths(template.frequency);
  const dayOfMonth = Number(template.dayOfMonth) || 1;
  const validDates = historyDates
    .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d))
    .map((d) => d.slice(0, 10))
    .sort();

  const lastBilledDate = validDates.length > 0 ? validDates[validDates.length - 1] : undefined;
  const isDoneInTargetMonth = validDates.some((d) => d.startsWith(targetMonth));

  if (isDoneInTargetMonth) {
    const nextYm = addMonthsToYm(targetMonth, intervalMonths);
    const nextDueDate = buildClampedMonthDate(nextYm, dayOfMonth);
    return {
      isDue: false,
      isDoneInTargetMonth: true,
      isOverdue: false,
      dueDate: nextDueDate,
      nextDueDate,
      lastBilledDate,
    };
  }

  let cycleDueYm: string;
  let cycleDueDate: string;

  const hasValidExplicitNext =
    typeof template.nextBillingDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(template.nextBillingDate);

  if (
    hasValidExplicitNext &&
    (!lastBilledDate || template.nextBillingDate!.slice(0, 7) > lastBilledDate.slice(0, 7))
  ) {
    cycleDueDate = template.nextBillingDate!.slice(0, 10);
    cycleDueYm = cycleDueDate.slice(0, 7);
  } else if (lastBilledDate) {
    cycleDueYm = addMonthsToYm(lastBilledDate.slice(0, 7), intervalMonths);
    cycleDueDate = buildClampedMonthDate(cycleDueYm, dayOfMonth);
  } else {
    cycleDueYm = targetMonth;
    cycleDueDate = buildClampedMonthDate(targetMonth, dayOfMonth);
  }

  if (targetMonth < cycleDueYm) {
    return {
      isDue: false,
      isDoneInTargetMonth: false,
      isOverdue: false,
      dueDate: cycleDueDate,
      nextDueDate: cycleDueDate,
      lastBilledDate,
    };
  }

  const effectiveDueDate =
    intervalMonths === 1
      ? buildClampedMonthDate(targetMonth, dayOfMonth)
      : cycleDueDate;

  return {
    isDue: true,
    isDoneInTargetMonth: false,
    isOverdue: intervalMonths > 1 && targetMonth > cycleDueYm,
    dueDate: effectiveDueDate,
    nextDueDate: effectiveDueDate,
    lastBilledDate,
  };
};
