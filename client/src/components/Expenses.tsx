import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Plus,
  Edit,
  Trash2,
  IndianRupee,
  Filter,
  Calendar,
  X,
  Repeat,
  CheckCircle2,
  AlertCircle,
  Zap,
  Layers,
  Clock,
  Search,
  Wallet,
  TrendingUp,
  TrendingDown,
  CalendarClock,
  ArrowRight,
  Tag,
} from 'lucide-react';
import {
  formatDateDMY,
  formatMonthYear,
  getYearMonthStr,
} from '../utils/date';
import {
  getRecurringScheduleStatus,
  computeNextBillingDateAfterGeneration,
} from '../utils/recurring';
import {
  getStoredExpenses,
  saveStoredExpenses,
  getStoredExpenseTemplates,
  saveStoredExpenseTemplates,
  getStoredExpenseCategories,
  saveStoredExpenseCategories,
  STORAGE_KEY_EXPENSE_CATEGORIES,
} from '../data/expenses';
import { syncIfStale } from '../services/api';

export interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  date: string;
  isRecurring?: boolean;
  recurringTemplateId?: string;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  category: string;
  amount: number;
  dayOfMonth: number;
  frequency: 'Monthly' | 'Quarterly' | 'Yearly';
  nextBillingDate?: string;
  isActive: boolean;
  notes?: string;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);
};

const Expenses: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [expenses, setExpenses] = useState<Expense[]>(() => getStoredExpenses());
  const [recurringTemplates, setRecurringTemplates] = useState<RecurringTemplate[]>(() => getStoredExpenseTemplates());
  const [activeTab, setActiveTab] = useState<'ledger' | 'templates'>('ledger');

  // Synchronize active tab from URL query params (e.g. from alerts / notifications)
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'templates' || tabParam === 'recurring' || tabParam === 'subscriptions') {
      setActiveTab('templates');
    } else if (tabParam === 'ledger') {
      setActiveTab('ledger');
    }
  }, [searchParams]);

  const shouldPersistExpensesRef = useRef(false);
  const shouldPersistTemplatesRef = useRef(false);

  // Listen for cloud sync & cross-tab updates
  useEffect(() => {
    const syncCategoriesFromExpensesIfUnset = () => {
      try {
        if (!localStorage.getItem(STORAGE_KEY_EXPENSE_CATEGORIES)) {
          const fromData = Array.from(
            new Set([
              ...getStoredExpenseCategories(),
              ...getStoredExpenses().map((e) => e.category).filter(Boolean),
              ...getStoredExpenseTemplates().map((t) => t.category).filter(Boolean),
            ])
          );
          if (fromData.length > 0) {
            setCategories(fromData);
          }
        }
      } catch {
        // Ignore storage read errors
      }
    };
    const handleExpenseSync = () => {
      shouldPersistExpensesRef.current = false;
      setExpenses(getStoredExpenses());
      syncCategoriesFromExpensesIfUnset();
    };
    const handleTemplateSync = () => {
      shouldPersistTemplatesRef.current = false;
      setRecurringTemplates(getStoredExpenseTemplates());
      syncCategoriesFromExpensesIfUnset();
    };
    const handleCategorySync = () => {
      setCategories(getStoredExpenseCategories());
    };
    const handleStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === 'shankara_expenses_data') handleExpenseSync();
      if (!ev.key || ev.key === 'shankara_recurring_expense_templates') handleTemplateSync();
      if (!ev.key || ev.key === STORAGE_KEY_EXPENSE_CATEGORIES) handleCategorySync();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleExpenseSync();
        handleTemplateSync();
        handleCategorySync();
        syncIfStale().catch(() => {});
      }
    };
    window.addEventListener('expenses_updated', handleExpenseSync);
    window.addEventListener('expense_templates_updated', handleTemplateSync);
    window.addEventListener('expense_categories_updated', handleCategorySync);
    window.addEventListener('cloud_sync_complete', handleExpenseSync);
    window.addEventListener('cloud_sync_complete', handleTemplateSync);
    window.addEventListener('cloud_sync_complete', handleCategorySync);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);
    syncIfStale().catch(() => {});
    return () => {
      window.removeEventListener('expenses_updated', handleExpenseSync);
      window.removeEventListener('expense_templates_updated', handleTemplateSync);
      window.removeEventListener('expense_categories_updated', handleCategorySync);
      window.removeEventListener('cloud_sync_complete', handleExpenseSync);
      window.removeEventListener('cloud_sync_complete', handleTemplateSync);
      window.removeEventListener('cloud_sync_complete', handleCategorySync);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!shouldPersistExpensesRef.current) return;
    shouldPersistExpensesRef.current = false;
    saveStoredExpenses(expenses);
  }, [expenses]);

  useEffect(() => {
    if (!shouldPersistTemplatesRef.current) return;
    shouldPersistTemplatesRef.current = false;
    saveStoredExpenseTemplates(recurringTemplates);
  }, [recurringTemplates]);

  // Modal states for One-Time Expense
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [newExpense, setNewExpense] = useState<Partial<Expense> & { saveAsRecurring?: boolean }>({});

  // Modal states for Recurring Template
  const [isAddingTemplate, setIsAddingTemplate] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [newTemplate, setNewTemplate] = useState<Partial<RecurringTemplate>>({
    frequency: 'Monthly',
    dayOfMonth: 1,
    isActive: true,
  });

  // Filter & Category Management states
  const [categories, setCategories] = useState<string[]>(() => getStoredExpenseCategories());
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Recurring' | 'One-Time'>('All');

  // Unified Month Filter ('ALL' or 'YYYY-MM'), mirrored after Invoices tab
  const nowDate = new Date();
  const thisMonthYm = getYearMonthStr(new Date(nowDate.getFullYear(), nowDate.getMonth(), 1));
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [targetPostingMonth, setTargetPostingMonth] = useState<string>(thisMonthYm);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Search and filter states
  const [expenseSearch, setExpenseSearch] = useState<string>('');
  const [recurringSearch, setRecurringSearch] = useState<string>('');
  const [recurringCategoryFilter, setRecurringCategoryFilter] = useState<string>('All');
  const [recurringStatusFilter, setRecurringStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');

  // Category Management Handlers
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;

    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setCategoryError('This category already exists.');
      return;
    }

    const updated = [...categories, trimmed];
    setCategories(updated);
    saveStoredExpenseCategories(updated);
    setNewCategoryName('');
    setCategoryError(null);

    if (isAddingExpense) {
      setNewExpense((prev) => ({ ...prev, category: trimmed }));
    }
    if (isAddingTemplate) {
      setNewTemplate((prev) => ({ ...prev, category: trimmed }));
    }
  };

  const handleRemoveCategory = (catToRemove: string) => {
    if (categories.length <= 1) {
      alert('You must maintain at least one expense category.');
      return;
    }

    const expInUse = expenses.filter((e) => e.category === catToRemove).length;
    const tplInUse = recurringTemplates.filter((t) => t.category === catToRemove).length;
    const totalInUse = expInUse + tplInUse;
    const fallback = categories.find((c) => c !== catToRemove) || 'Office';

    if (totalInUse > 0) {
      const confirmed = window.confirm(
        `Category "${catToRemove}" is currently used by ${totalInUse} expense/template record(s). If deleted, those records will be moved to "${fallback}". Continue?`
      );
      if (!confirmed) return;

      if (expInUse > 0) {
        shouldPersistExpensesRef.current = true;
        setExpenses((prev) =>
          prev.map((e) => (e.category === catToRemove ? { ...e, category: fallback } : e))
        );
      }
      if (tplInUse > 0) {
        shouldPersistTemplatesRef.current = true;
        setRecurringTemplates((prev) =>
          prev.map((t) => (t.category === catToRemove ? { ...t, category: fallback } : t))
        );
      }
    }

    const updated = categories.filter((c) => c !== catToRemove);
    setCategories(updated);
    saveStoredExpenseCategories(updated);

    if (categoryFilter === catToRemove) setCategoryFilter('All');
    if (recurringCategoryFilter === catToRemove) setRecurringCategoryFilter('All');
    if (newExpense.category === catToRemove) setNewExpense((prev) => ({ ...prev, category: fallback }));
    if (newTemplate.category === catToRemove) setNewTemplate((prev) => ({ ...prev, category: fallback }));
  };

  // Check how many active recurring items are actually due & pending for target month
  const pendingTemplatesForTargetMonth = useMemo(() => {
    return recurringTemplates.filter((template) => {
      if (!template.isActive) return false;
      const historyDates = expenses
        .filter((exp) => exp.recurringTemplateId === template.id)
        .map((exp) => exp.date);
      return getRecurringScheduleStatus(template, historyDates, targetPostingMonth).isDue;
    });
  }, [recurringTemplates, expenses, targetPostingMonth]);

  const totalMonthlyCommitment = useMemo(() => {
    return recurringTemplates
      .filter((t) => t.isActive && t.frequency === 'Monthly')
      .reduce((sum, curr) => sum + curr.amount, 0);
  }, [recurringTemplates]);

  // Derive unique months from all expenses + current month (descending order)
  const availableMonths = useMemo(() => {
    const monthSet = new Set<string>();
    expenses.forEach((e) => {
      if (e.date && e.date.length >= 7) {
        monthSet.add(e.date.substring(0, 7));
      }
    });
    monthSet.add(thisMonthYm);
    const sorted = Array.from(monthSet).sort().reverse();
    return sorted.map((val) => {
      const [y, m] = val.split('-').map(Number);
      const date = new Date(y, m - 1, 1);
      const label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      return { value: val, label };
    });
  }, [expenses, thisMonthYm]);

  const selectedMonthLabel = useMemo(() => {
    if (selectedMonth === 'ALL') return 'All Months (All Time)';
    const match = availableMonths.find((m) => m.value === selectedMonth);
    return match ? match.label : selectedMonth;
  }, [selectedMonth, availableMonths]);

  // Calculated metrics for the 4 Overview Cards based on selectedMonth
  const overviewMetrics = useMemo(() => {
    const isAllMonths = selectedMonth === 'ALL';
    const periodLabel = isAllMonths ? 'All Months (All Time)' : formatMonthYear(selectedMonth);
    const rangeExpenses = isAllMonths
      ? expenses
      : expenses.filter((e) => (e.date || '').startsWith(selectedMonth));

    const totalExpense = rangeExpenses.reduce((sum, e) => sum + e.amount, 0);
    const recurringExpenseLogged = rangeExpenses
      .filter((e) => e.isRecurring)
      .reduce((sum, e) => sum + e.amount, 0);
    const oneTimeExpenseLogged = rangeExpenses
      .filter((e) => !e.isRecurring)
      .reduce((sum, e) => sum + e.amount, 0);

    const activeMonthToCheck = isAllMonths ? thisMonthYm : selectedMonth;
    const isCurrentOrFutureMonth = !isAllMonths && selectedMonth >= thisMonthYm;

    const pendingRecurringForMonth = recurringTemplates
      .filter((t) => {
        if (!t.isActive) return false;
        const historyDates = expenses
          .filter((e) => e.recurringTemplateId === t.id)
          .map((e) => e.date);
        return getRecurringScheduleStatus(t, historyDates, activeMonthToCheck).isDue;
      })
      .reduce((sum, t) => sum + t.amount, 0);

    // Displayed recurring expenses:
    // If viewing current/future month and recurring templates haven't been posted yet, preview monthly commitments
    const showingUnpostedCommitments =
      isCurrentOrFutureMonth && recurringExpenseLogged === 0 && pendingRecurringForMonth > 0;

    const displayRecurringExpense = showingUnpostedCommitments
      ? pendingRecurringForMonth
      : recurringExpenseLogged;

    const recurringPercentage =
      totalExpense > 0
        ? Math.round((recurringExpenseLogged / totalExpense) * 100)
        : showingUnpostedCommitments
          ? 100
          : 0;

    const oneTimePercentage =
      totalExpense > 0
        ? Math.round((oneTimeExpenseLogged / totalExpense) * 100)
        : 0;

    // Forecasted Expense formula (transparently surfaced on Card 4):
    // - Current/Future Month: Logged expenses so far + active Monthly recurring commitments not yet posted
    // - Past Closed Month: Actual closed expenses recorded in that month
    // - All Time: Total recorded expenses + pending Monthly recurring commitments for the current month
    let forecastAmount = totalExpense;
    let forecastSubtitle = '';
    let forecastBadge = 'Month-End Run-rate';

    if (isAllMonths) {
      forecastAmount = totalExpense + pendingRecurringForMonth;
      forecastBadge = pendingRecurringForMonth > 0 ? 'Incl. Pending This Month' : 'Actual + Commitments';
      forecastSubtitle =
        pendingRecurringForMonth > 0
          ? `Recorded (${formatCurrency(totalExpense)}) + Pending ${formatMonthYear(thisMonthYm)} (${formatCurrency(pendingRecurringForMonth)})`
          : totalExpense > 0
            ? `All active ${formatMonthYear(thisMonthYm)} commitments posted`
            : 'No expenses or commitments recorded';
    } else if (isCurrentOrFutureMonth) {
      forecastAmount = totalExpense + pendingRecurringForMonth;
      forecastBadge = 'Month-End Run-rate';
      forecastSubtitle =
        pendingRecurringForMonth > 0
          ? `Logged (${formatCurrency(totalExpense)}) + Pending Recurring (${formatCurrency(pendingRecurringForMonth)})`
          : forecastAmount > 0
            ? `All active monthly commitments posted (${formatCurrency(totalMonthlyCommitment)})`
            : 'No expenses or commitments recorded';
    } else {
      forecastAmount = totalExpense;
      forecastBadge = 'Actual Closed';
      forecastSubtitle =
        totalExpense > 0
          ? `Closed actuals for ${periodLabel}`
          : `No expenses recorded for ${periodLabel}`;
    }

    return {
      periodLabel,
      totalExpense,
      recurringExpenseLogged,
      displayRecurringExpense,
      showingUnpostedCommitments,
      recurringPercentage,
      oneTimeExpenseLogged,
      oneTimePercentage,
      totalEntriesCount: rangeExpenses.length,
      pendingRecurringForMonth,
      forecastAmount,
      forecastSubtitle,
      forecastBadge,
    };
  }, [selectedMonth, thisMonthYm, expenses, recurringTemplates, totalMonthlyCommitment]);

  // Filtered expenses list for table ledger (deduplicated & sorted newest first)
  const filteredExpenses = useMemo(() => {
    const seenIds = new Set<string>();
    return expenses
      .filter((e) => {
        if (!e || (e.id && seenIds.has(e.id))) return false;
        if (e.id) seenIds.add(e.id);
        // Month filter
        if (selectedMonth !== 'ALL' && !(e.date || '').trim().startsWith(selectedMonth)) return false;
        // Search filter
        if (expenseSearch.trim()) {
          const query = expenseSearch.toLowerCase().trim();
          const matchDesc = e.description.toLowerCase().includes(query);
          const matchCat = e.category.toLowerCase().includes(query);
          const matchAmount = e.amount.toString().includes(query) || formatCurrency(e.amount).toLowerCase().includes(query);
          const matchDate = e.date.toLowerCase().includes(query) || formatDateDMY(e.date).toLowerCase().includes(query);
          if (!matchDesc && !matchCat && !matchAmount && !matchDate) return false;
        }
        // Category filter
        if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
        // Type filter
        if (typeFilter === 'Recurring' && !e.isRecurring) return false;
        if (typeFilter === 'One-Time' && e.isRecurring) return false;
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [expenses, selectedMonth, expenseSearch, categoryFilter, typeFilter]);

  // Comparative metrics (compares selected month against its previous calendar month)
  const periodComparison = useMemo(() => {
    if (selectedMonth === 'ALL') {
      return {
        hasComparison: false,
        currentPeriodName: '',
        previousPeriodName: '',
        currentTotal: 0,
        previousTotal: 0,
        diff: 0,
        percentChange: 0,
        pendingNote: undefined as string | undefined,
      };
    }

    const [y, m] = selectedMonth.split('-').map(Number);
    const prevMonthYm = getYearMonthStr(new Date(y, m - 2, 1));

    const baseExpenses = expenses.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (typeFilter === 'Recurring' && !e.isRecurring) return false;
      if (typeFilter === 'One-Time' && e.isRecurring) return false;
      if (expenseSearch.trim()) {
        const query = expenseSearch.toLowerCase().trim();
        const matchDesc = e.description.toLowerCase().includes(query);
        const matchCat = e.category.toLowerCase().includes(query);
        const matchAmount = e.amount.toString().includes(query) || formatCurrency(e.amount).toLowerCase().includes(query);
        if (!matchDesc && !matchCat && !matchAmount) return false;
      }
      return true;
    });

    const currentExpenses = baseExpenses.filter((e) => (e.date || '').startsWith(selectedMonth));
    const previousExpenses = baseExpenses.filter((e) => (e.date || '').startsWith(prevMonthYm));

    const currentTotal = currentExpenses.reduce((s, e) => s + e.amount, 0);
    const previousTotal = previousExpenses.reduce((s, e) => s + e.amount, 0);
    const diff = currentTotal - previousTotal;
    const percentChange = previousTotal > 0 ? Math.round((diff / previousTotal) * 100) : 0;

    let pendingNote: string | undefined = undefined;
    if (selectedMonth >= thisMonthYm && pendingTemplatesForTargetMonth.length > 0) {
      pendingNote = `${pendingTemplatesForTargetMonth.length} recurring commitments pending to post for ${formatMonthYear(targetPostingMonth)}`;
    }

    return {
      hasComparison: true,
      currentPeriodName: formatMonthYear(selectedMonth),
      previousPeriodName: formatMonthYear(prevMonthYm),
      currentTotal,
      previousTotal,
      diff,
      percentChange,
      pendingNote,
    };
  }, [selectedMonth, thisMonthYm, targetPostingMonth, expenses, categoryFilter, typeFilter, expenseSearch, pendingTemplatesForTargetMonth]);

  // 1-Click Apply all recurring expenses due in the selected month
  const handleApplyRecurringForMonth = (monthStr: string) => {
    const itemsToPost = recurringTemplates.filter((t) => {
      if (!t.isActive) return false;
      const historyDates = expenses
        .filter((exp) => exp.recurringTemplateId === t.id)
        .map((exp) => exp.date);
      return getRecurringScheduleStatus(t, historyDates, monthStr).isDue;
    });

    if (itemsToPost.length === 0) {
      setActionMessage(`No recurring expenses are due for ${monthStr}.`);
      setTimeout(() => setActionMessage(null), 4000);
      return;
    }

    const nextDatesMap = new Map<string, string>();
    const newExpenseEntries: Expense[] = itemsToPost.map((t) => {
      const day = String(Math.min(Math.max(t.dayOfMonth, 1), 28)).padStart(2, '0');
      const dateStr = `${monthStr}-${day}`;
      nextDatesMap.set(
        t.id,
        computeNextBillingDateAfterGeneration(dateStr, t.frequency, t.dayOfMonth)
      );
      return {
        id: `rec-entry-${Math.random().toString(36).substr(2, 9)}`,
        description: t.title,
        category: t.category,
        amount: t.amount,
        date: dateStr,
        isRecurring: true,
        recurringTemplateId: t.id,
      };
    });

    shouldPersistExpensesRef.current = true;
    setExpenses((prev) => [...newExpenseEntries, ...prev]);

    shouldPersistTemplatesRef.current = true;
    setRecurringTemplates((prev) =>
      prev.map((t) => {
        const nextDate = nextDatesMap.get(t.id);
        return nextDate ? { ...t, nextBillingDate: nextDate } : t;
      })
    );

    setActionMessage(`Successfully posted ${newExpenseEntries.length} recurring expenses (${formatCurrency(
      newExpenseEntries.reduce((s, c) => s + c.amount, 0)
    )}) for ${monthStr}!`);
    setTimeout(() => setActionMessage(null), 5000);
  };

  // Post a single template immediately for the target month
  const handlePostSingleTemplate = (template: RecurringTemplate) => {
    const alreadyPosted = expenses.some(
      (exp) => exp.recurringTemplateId === template.id && exp.date.startsWith(targetPostingMonth)
    );
    if (alreadyPosted) {
      alert(`"${template.title}" has already been posted for ${targetPostingMonth}.`);
      return;
    }
    const day = String(Math.min(Math.max(template.dayOfMonth, 1), 28)).padStart(2, '0');
    const dateStr = `${targetPostingMonth}-${day}`;
    const newEntry: Expense = {
      id: `rec-entry-${Math.random().toString(36).substr(2, 9)}`,
      description: template.title,
      category: template.category,
      amount: template.amount,
      date: dateStr,
      isRecurring: true,
      recurringTemplateId: template.id,
    };
    shouldPersistExpensesRef.current = true;
    setExpenses((prev) => [newEntry, ...prev]);

    shouldPersistTemplatesRef.current = true;
    setRecurringTemplates((prev) =>
      prev.map((t) =>
        t.id === template.id
          ? {
              ...t,
              nextBillingDate: computeNextBillingDateAfterGeneration(
                dateStr,
                t.frequency,
                t.dayOfMonth
              ),
            }
          : t
      )
    );

    setActionMessage(`Posted "${template.title}" for ${targetPostingMonth}!`);
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Toggle template active / paused
  const handleToggleTemplateActive = (id: string) => {
    shouldPersistTemplatesRef.current = true;
    setRecurringTemplates((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isActive: !t.isActive } : t))
    );
  };

  // Delete recurring template
  const handleDeleteTemplate = (id: string) => {
    if (window.confirm('Are you sure you want to delete this recurring expense?')) {
      shouldPersistTemplatesRef.current = true;
      setRecurringTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  };

  // Filtered recurring templates based on search, category, and status filters
  const filteredRecurringTemplates = useMemo(() => {
    return recurringTemplates.filter((t) => {
      // Search matching across all attributes of recurring expense
      if (recurringSearch.trim()) {
        const query = recurringSearch.toLowerCase().trim();
        const matchTitle = t.title.toLowerCase().includes(query);
        const matchNotes = (t.notes || '').toLowerCase().includes(query);
        const matchCat = t.category.toLowerCase().includes(query);
        const matchAmount = t.amount.toString().includes(query) || formatCurrency(t.amount).toLowerCase().includes(query);
        const matchSchedule = `day ${t.dayOfMonth}`.toLowerCase().includes(query) || t.frequency.toLowerCase().includes(query);
        const isAlreadyPosted = expenses.some(
          (exp) => exp.recurringTemplateId === t.id && exp.date.startsWith(targetPostingMonth)
        );
        const matchStatus = (isAlreadyPosted ? 'posted' : 'pending').includes(query);
        const matchActive = (t.isActive ? 'active' : 'inactive').includes(query);

        if (!matchTitle && !matchNotes && !matchCat && !matchAmount && !matchSchedule && !matchStatus && !matchActive) {
          return false;
        }
      }
      // Category filter
      if (recurringCategoryFilter !== 'All' && t.category !== recurringCategoryFilter) {
        return false;
      }
      // Status filter
      if (recurringStatusFilter === 'Active' && !t.isActive) return false;
      if (recurringStatusFilter === 'Inactive' && t.isActive) return false;

      return true;
    });
  }, [recurringTemplates, recurringSearch, recurringCategoryFilter, recurringStatusFilter, expenses, targetPostingMonth]);

  // Save Recurring Template Modal
  const handleSaveTemplate = () => {
    if (!newTemplate.title || !newTemplate.amount) {
      alert('Please enter a title and amount for the recurring expense.');
      return;
    }

    const cat = newTemplate.category || categories[0] || 'Office';
    if (!categories.includes(cat)) {
      const nextCats = [...categories, cat];
      setCategories(nextCats);
      saveStoredExpenseCategories(nextCats);
    }

    if (editingTemplateId) {
      shouldPersistTemplatesRef.current = true;
      setRecurringTemplates((prev) =>
        prev.map((t) =>
          t.id === editingTemplateId
            ? ({
              ...t,
              ...newTemplate,
              amount: Number(newTemplate.amount),
              dayOfMonth: Number(newTemplate.dayOfMonth || 1),
              category: cat,
            } as RecurringTemplate)
            : t
        )
      );
    } else {
      const created: RecurringTemplate = {
        id: `rec-${Math.random().toString(36).substr(2, 9)}`,
        title: newTemplate.title,
        category: cat,
        amount: Number(newTemplate.amount),
        dayOfMonth: Number(newTemplate.dayOfMonth || 1),
        frequency: (newTemplate.frequency as any) || 'Monthly',
        nextBillingDate: newTemplate.nextBillingDate || undefined,
        isActive: newTemplate.isActive !== false,
        notes: newTemplate.notes || '',
      };
      shouldPersistTemplatesRef.current = true;
      setRecurringTemplates((prev) => [...prev, created]);
    }

    setIsAddingTemplate(false);
    setEditingTemplateId(null);
    setNewTemplate({ frequency: 'Monthly', dayOfMonth: 1, isActive: true });
  };

  // Save Regular Expense Modal
  const handleSaveExpense = () => {
    if (!newExpense.description || !newExpense.amount) {
      alert('Please fill in Description and Amount.');
      return;
    }

    const categoryToSave = newExpense.category || categories[0] || 'Office';
    if (!categories.includes(categoryToSave)) {
      const nextCats = [...categories, categoryToSave];
      setCategories(nextCats);
      saveStoredExpenseCategories(nextCats);
    }

    const expDate = newExpense.date || new Date().toISOString().split('T')[0];

    // If marked to save as recurring template too
    if (newExpense.saveAsRecurring && !editingExpenseId) {
      const templateDay = new Date(expDate).getDate() || 1;
      const createdTemplate: RecurringTemplate = {
        id: `rec-${Math.random().toString(36).substr(2, 9)}`,
        title: newExpense.description,
        category: categoryToSave,
        amount: Number(newExpense.amount),
        dayOfMonth: templateDay,
        frequency: 'Monthly',
        isActive: true,
        notes: 'Created from manual expense entry',
      };
      shouldPersistTemplatesRef.current = true;
      setRecurringTemplates((prev) => [...prev, createdTemplate]);
    }

    if (editingExpenseId) {
      shouldPersistExpensesRef.current = true;
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === editingExpenseId
            ? {
              ...e,
              description: newExpense.description || '',
              category: categoryToSave,
              amount: Number(newExpense.amount),
              date: expDate,
            }
            : e
        )
      );
    } else {
      shouldPersistExpensesRef.current = true;
      setExpenses((prev) => [
        {
          id: Math.random().toString(36).substr(2, 9),
          description: newExpense.description || '',
          category: categoryToSave,
          amount: Number(newExpense.amount),
          date: expDate,
          isRecurring: !!newExpense.saveAsRecurring,
        },
        ...prev,
      ]);
    }

    setIsAddingExpense(false);
    setEditingExpenseId(null);
    setNewExpense({});
  };

  const handleEditExpenseClick = (expense: Expense) => {
    setNewExpense(expense);
    setEditingExpenseId(expense.id);
    setIsAddingExpense(true);
  };

  const handleDeleteExpense = (id: string) => {
    if (window.confirm('Are you sure you want to delete this expense?')) {
      shouldPersistExpensesRef.current = true;
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      {/* Action Notification Toast/Banner */}
      {actionMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center justify-between shadow-sm animate-fade-in">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <span>{actionMessage}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header and Quick Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-heading font-bold text-gray-900">Expenses & Fixed Commitments</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Track operational spending, automate recurring subscriptions & salaries, and review cost allocations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Manage Categories Button */}
          <button
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            className="flex items-center gap-1.5 bg-white border border-gray-300 hover:border-indigo-400 hover:bg-gray-50 text-gray-700 px-3 py-2 rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            title="Add or remove expense categories"
          >
            <Tag className="w-3.5 h-3.5 text-indigo-600" />
            <span>Categories ({categories.length})</span>
          </button>

          {pendingTemplatesForTargetMonth.length > 0 && activeTab === 'ledger' && (
            <button
              onClick={() => setActiveTab('templates')}
              className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3 py-2 rounded-lg text-xs font-semibold transition-colors shadow-2xs"
              title="Click to view and post pending recurring expenses"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>{pendingTemplatesForTargetMonth.length} Recurring Pending ({targetPostingMonth})</span>
            </button>
          )}

          {activeTab === 'ledger' ? (
            <button
              onClick={() => {
                setNewExpense({ date: new Date().toISOString().split('T')[0] });
                setIsAddingExpense(true);
              }}
              className="bg-indigo-600 text-white px-3.5 py-2 rounded-lg font-medium hover:bg-indigo-700 flex items-center gap-2 text-sm shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Expense
            </button>
          ) : (
            <button
              onClick={() => {
                setNewTemplate({ frequency: 'Monthly', dayOfMonth: 1, isActive: true });
                setEditingTemplateId(null);
                setIsAddingTemplate(true);
              }}
              className="bg-indigo-600 text-white px-3.5 py-2 rounded-lg font-medium hover:bg-indigo-700 flex items-center gap-2 text-sm shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Recurring Expense
            </button>
          )}
        </div>
      </div>

      {/* Time Range Selector & High-Level Overview Section */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900 font-heading flex items-center gap-2">
              Expense Overview
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 rounded-full font-sans">
                {overviewMetrics.periodLabel}
              </span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              High-level spending overview, recurring obligations, one-time expenses, and forecasted run-rate.
            </p>
          </div>

          {/* Filter Month Dropdown (aligned with Invoices Tab) */}
          <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg px-3 py-2 shadow-2xs hover:border-gray-400 transition-colors self-start sm:self-auto">
            <Calendar className="w-4 h-4 text-indigo-600 flex-shrink-0" />
            <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">Filter Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedMonth(val);
                if (val !== 'ALL') {
                  setTargetPostingMonth(val);
                }
              }}
              className="bg-transparent text-xs font-semibold text-gray-800 focus:outline-none cursor-pointer pr-1"
            >
              <option value="ALL">All Months (All Time)</option>
              {availableMonths.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            {selectedMonth !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMonth('ALL')}
                className="text-gray-400 hover:text-rose-600 ml-0.5 p-0.5 rounded transition-colors"
                title="Reset to All Months"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 4 Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {/* Card 1: Total Expenses */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Wallet className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
                {overviewMetrics.totalEntriesCount} {overviewMetrics.totalEntriesCount === 1 ? 'Expense' : 'Expenses'}
              </span>
            </div>
            <div className="mt-3">
              <span className="text-xs font-medium text-gray-500 block">Total Expenses</span>
              <h3 className="text-2xl sm:text-[26px] font-bold font-heading text-gray-900 tracking-tight mt-1">
                {formatCurrency(overviewMetrics.totalExpense)}
              </h3>
            </div>
          </div>

          {/* Card 2: Total of Recurring Expenses */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <Repeat className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                {overviewMetrics.showingUnpostedCommitments ? 'Committed' : `${overviewMetrics.recurringPercentage}% of total`}
              </span>
            </div>
            <div className="mt-3">
              <span className="text-xs font-medium text-gray-500 block">Total Recurring Expenses</span>
              <h3 className="text-2xl sm:text-[26px] font-bold font-heading text-gray-900 tracking-tight mt-1">
                {formatCurrency(overviewMetrics.displayRecurringExpense)}
              </h3>
              {overviewMetrics.showingUnpostedCommitments && (
                <p className="text-[11px] text-gray-500 mt-1">
                  Active monthly commitments (not yet posted)
                </p>
              )}
            </div>
          </div>

          {/* Card 3: Total One-time Expense */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                <IndianRupee className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100">
                {overviewMetrics.oneTimePercentage}% of total
              </span>
            </div>
            <div className="mt-3">
              <span className="text-xs font-medium text-gray-500 block">Total One-time Expense</span>
              <h3 className="text-2xl sm:text-[26px] font-bold font-heading text-gray-900 tracking-tight mt-1">
                {formatCurrency(overviewMetrics.oneTimeExpenseLogged)}
              </h3>
            </div>
          </div>

          {/* Card 4: Forecasted Expense */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200/80 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <TrendingUp className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                {overviewMetrics.forecastBadge}
              </span>
            </div>
            <div className="mt-3">
              <span className="text-xs font-medium text-gray-500 block">Forecasted Expense</span>
              <h3 className="text-2xl sm:text-[26px] font-bold font-heading text-gray-900 tracking-tight mt-1">
                {formatCurrency(overviewMetrics.forecastAmount)}
              </h3>
              <p className="text-[11px] text-gray-500 mt-1 leading-snug">
                {overviewMetrics.forecastSubtitle}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-gray-200 gap-1 text-sm font-medium">
        <button
          onClick={() => {
            setActiveTab('ledger');
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.set('tab', 'ledger');
              return next;
            });
          }}
          className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition-colors ${activeTab === 'ledger'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
        >
          <Layers className="w-4 h-4" />
          <span>Expenses Ledger ({filteredExpenses.length})</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('templates');
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.set('tab', 'templates');
              return next;
            });
          }}
          className={`px-4 py-2.5 border-b-2 flex items-center gap-2 transition-colors ${activeTab === 'templates'
              ? 'border-indigo-600 text-indigo-600 font-semibold'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
        >
          <Repeat className="w-4 h-4" />
          <span>Recurring Expenses ({recurringTemplates.length})</span>
        </button>
      </div>

      {/* ===================== VIEW 1: EXPENSES LEDGER ===================== */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-gray-200 shadow-sm text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {/* Search Bar */}
              <div className="relative min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search expenses..."
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                />
                {expenseSearch && (
                  <button
                    onClick={() => setExpenseSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Type Filter */}
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
                <button
                  onClick={() => setTypeFilter('All')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${typeFilter === 'All' ? 'bg-white text-indigo-600 shadow-xs font-bold' : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  All Expenses
                </button>
                <button
                  onClick={() => setTypeFilter('Recurring')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1 ${typeFilter === 'Recurring' ? 'bg-white text-indigo-600 shadow-xs font-bold' : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  <Repeat className="w-3 h-3 text-indigo-500" /> Recurring Only
                </button>
                <button
                  onClick={() => setTypeFilter('One-Time')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${typeFilter === 'One-Time' ? 'bg-white text-indigo-600 shadow-xs font-bold' : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  One-Time Only
                </button>
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-2xs">
                <Filter className="w-3.5 h-3.5 text-gray-400" />
                <select
                  className="focus:outline-none text-xs bg-transparent cursor-pointer font-medium text-gray-700"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {selectedMonth !== 'ALL' && (
                <div className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs px-2.5 py-1 rounded-md font-medium">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{selectedMonthLabel}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedMonth('ALL')}
                    className="hover:text-indigo-900 ml-0.5"
                    title="Clear month filter to show all expenses"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="text-gray-500 font-medium">
              Total In View: <strong className="text-gray-900">{formatCurrency(filteredExpenses.reduce((s, c) => s + c.amount, 0))}</strong>
            </div>
          </div>

          {/* Period Comparison & Variance Summary Banner */}
          {periodComparison.hasComparison && (
            <div className="bg-gradient-to-r from-gray-50 via-indigo-50/20 to-gray-50 p-4 rounded-xl border border-gray-200/90 text-xs shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-lg flex-shrink-0 ${periodComparison.diff <= 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                      }`}
                  >
                    {periodComparison.diff <= 0 ? (
                      <TrendingDown className="w-5 h-5" />
                    ) : (
                      <TrendingUp className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-gray-900 text-sm">
                        {periodComparison.currentPeriodName} vs {periodComparison.previousPeriodName}
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${periodComparison.diff <= 0
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                      >
                        {periodComparison.diff > 0 ? '+' : ''}
                        {formatCurrency(periodComparison.diff)} ({periodComparison.percentChange > 0 ? '+' : ''}
                        {periodComparison.percentChange}%)
                      </span>
                    </div>
                    <p className="text-gray-500 text-xs mt-0.5">
                      Current Period: <strong className="text-gray-800">{formatCurrency(periodComparison.currentTotal)}</strong>
                      {' · '}
                      Previous Period: <strong className="text-gray-800">{formatCurrency(periodComparison.previousTotal)}</strong>
                      {periodComparison.pendingNote && (
                        <span className="text-indigo-600 font-medium ml-1.5">
                          ({periodComparison.pendingNote})
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right self-start sm:self-auto">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-gray-400 block">
                    Net Period Difference
                  </span>
                  <span
                    className={`text-sm font-bold font-heading ${periodComparison.diff <= 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                  >
                    {periodComparison.diff <= 0 ? 'Decreased by ' : 'Increased by '}
                    {formatCurrency(Math.abs(periodComparison.diff))}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Expenses Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50/50">
              <h3 className="font-heading font-bold text-gray-900 text-sm">Expense Records</h3>
              <span className="text-xs text-gray-500">{filteredExpenses.length} entries</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredExpenses.map((expense, idx) => (
                    <tr key={`${expense.id}-${idx}`} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3.5 px-4 text-gray-700 font-medium whitespace-nowrap">
                        {formatDateDMY(expense.date)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-gray-900 flex items-center gap-2">
                        <IndianRupee className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <span>{expense.description}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-[11px] font-medium">
                          {expense.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {expense.isRecurring ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                            <Repeat className="w-3 h-3 text-indigo-600" />
                            Recurring
                          </span>
                        ) : (
                          <span className="text-[11px] text-gray-500 font-medium">One-Time</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900 whitespace-nowrap">
                        ₹{expense.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleEditExpenseClick(expense)}
                          className="text-gray-400 hover:text-indigo-600 transition-colors mr-3"
                          title="Edit Expense"
                        >
                          <Edit className="w-4 h-4 inline" />
                        </button>
                        <button
                          onClick={() => handleDeleteExpense(expense.id)}
                          className="text-gray-400 hover:text-rose-600 transition-colors"
                          title="Delete Expense"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredExpenses.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-500">
                        <AlertCircle className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="font-medium">No expenses found matching the selected filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== VIEW 2: RECURRING EXPENSES ===================== */}
      {activeTab === 'templates' && (
        <div className="space-y-6">
          {/* Dedicated Subscriptions Callout Banner */}
          <div className="bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 border border-indigo-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
            <div className="flex items-start sm:items-center gap-3 text-indigo-950">
              <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg flex-shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-sm block sm:inline">Looking to track Subscriptions & Software Renewals?</span>
                <span className="text-indigo-700 sm:ml-1.5 block sm:inline mt-0.5 sm:mt-0">
                  Track SaaS tools, renewal dates, and billing durations (for Shankara & on behalf of clients) in the dedicated Subscriptions window.
                </span>
              </div>
            </div>
            <Link
              to="/subscriptions"
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-lg font-semibold whitespace-nowrap shadow-2xs transition-colors flex items-center justify-center gap-1.5 self-start sm:self-auto"
            >
              <span>Open Subscriptions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Header Controls Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
            <div>
              <h2 className="text-lg font-heading font-bold text-gray-900">Recurring Expenses</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Manage monthly repeating operational obligations (salaries, office lease, accounting retainer, broadband). Post them directly to your monthly ledger with 1-click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Target Month Picker */}
              <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-lg text-xs font-medium">
                <span className="text-gray-500">Target Month:</span>
                <input
                  type="month"
                  value={targetPostingMonth}
                  onChange={(e) => setTargetPostingMonth(e.target.value)}
                  className="bg-white border border-gray-300 rounded px-2 py-0.5 font-bold text-gray-800 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Post All Pending Button */}
              <button
                onClick={() => handleApplyRecurringForMonth(targetPostingMonth)}
                disabled={pendingTemplatesForTargetMonth.length === 0}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-sm ${pendingTemplatesForTargetMonth.length > 0
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer hover:shadow'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                  }`}
              >
                <Zap className="w-4 h-4" />
                <span>
                  {pendingTemplatesForTargetMonth.length > 0
                    ? `Post All Pending (${pendingTemplatesForTargetMonth.length}) for ${targetPostingMonth}`
                    : `All Posted for ${targetPostingMonth}`}
                </span>
              </button>

              {/* Add Recurring Expense Button */}
              <button
                onClick={() => {
                  setNewTemplate({ frequency: 'Monthly', dayOfMonth: 1, isActive: true });
                  setEditingTemplateId(null);
                  setIsAddingTemplate(true);
                }}
                className="bg-indigo-600 text-white px-3.5 py-2 rounded-lg font-medium hover:bg-indigo-700 flex items-center gap-2 text-xs shadow-sm transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" /> Add Recurring Expense
              </button>
            </div>
          </div>

          {/* Search and Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-gray-200 shadow-sm text-xs">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search recurring expenses..."
                  value={recurringSearch}
                  onChange={(e) => setRecurringSearch(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                />
                {recurringSearch && (
                  <button
                    onClick={() => setRecurringSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-2xs">
                <Filter className="w-3.5 h-3.5 text-gray-400" />
                <select
                  className="focus:outline-none text-xs bg-transparent cursor-pointer font-medium text-gray-700"
                  value={recurringCategoryFilter}
                  onChange={(e) => setRecurringCategoryFilter(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-2xs">
                <span className="text-gray-400">Status:</span>
                <select
                  className="focus:outline-none text-xs bg-transparent cursor-pointer font-medium text-gray-700"
                  value={recurringStatusFilter}
                  onChange={(e) => setRecurringStatusFilter(e.target.value as any)}
                >
                  <option value="All">All Status</option>
                  <option value="Active">Active Only</option>
                  <option value="Inactive">Inactive Only</option>
                </select>
              </div>
            </div>

            <div className="text-gray-500 font-medium">
              Showing <strong>{filteredRecurringTemplates.length}</strong> of {recurringTemplates.length} expenses • Total: <strong className="text-gray-900">{formatCurrency(totalMonthlyCommitment)}/mo</strong>
            </div>
          </div>

          {/* Table / Rows View (Without Checkboxes) */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 uppercase tracking-wider">
                    <th className="py-3 px-4">Recurring Expense & Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4 text-center">Month Status</th>
                    <th className="py-3 px-4 text-center">Active</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredRecurringTemplates.map((template) => {
                    const isTemplateActive = template.isActive === true;
                    const historyDates = expenses
                      .filter((exp) => exp.recurringTemplateId === template.id)
                      .map((exp) => exp.date);
                    const schedule = getRecurringScheduleStatus(template, historyDates, targetPostingMonth);
                    const isAlreadyPosted = schedule.isDoneInTargetMonth;

                    return (
                      <tr key={template.id} className={`hover:bg-gray-50 transition-colors ${!isTemplateActive ? 'opacity-70 bg-gray-50/40' : ''}`}>
                        {/* Title and Notes */}
                        <td className="py-3.5 px-4">
                          <div className="font-heading font-bold text-gray-900 text-sm">{template.title}</div>
                          {template.notes && (
                            <p className="text-gray-500 text-[11px] mt-0.5 line-clamp-1">{template.notes}</p>
                          )}
                        </td>

                        {/* Category */}
                        <td className="py-3.5 px-4">
                          <span className="bg-gray-100 text-gray-700 px-2.5 py-0.5 rounded text-[11px] font-semibold">
                            {template.category}
                          </span>
                        </td>

                        {/* Schedule */}
                        <td className="py-3.5 px-4 text-gray-600">
                          <div className="flex items-center gap-1.5 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-gray-400" />
                            <span>Day {template.dayOfMonth} ({template.frequency})</span>
                          </div>
                          {!isTemplateActive ? (
                            <div className="text-[10px] text-gray-400 mt-0.5 pl-5">
                              Paused / excluded from forecast
                            </div>
                          ) : (
                            schedule.nextDueDate && (
                              <div className="text-[10px] text-gray-400 mt-0.5 pl-5">
                                Next due: {formatDateDMY(schedule.nextDueDate)}
                              </div>
                            )
                          )}
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-4 font-heading font-bold text-gray-900 text-sm">
                          {formatCurrency(template.amount)}
                        </td>

                        {/* Simplified Month Status */}
                        <td className="py-3.5 px-4 text-center">
                          {isAlreadyPosted ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Posted
                            </span>
                          ) : !isTemplateActive ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 bg-gray-100 border border-gray-200 px-2.5 py-0.5 rounded-full">
                              Inactive
                            </span>
                          ) : schedule.isDue ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                              <Clock className="w-3 h-3 text-amber-500" /> Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                              <Clock className="w-3 h-3 text-slate-400" /> Next: {formatDateDMY(schedule.nextDueDate)}
                            </span>
                          )}
                        </td>

                        {/* Interactive Toggle Switch */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isTemplateActive}
                              onClick={() => handleToggleTemplateActive(template.id)}
                              className={`relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 ${isTemplateActive ? 'bg-indigo-600' : 'bg-gray-300'
                                }`}
                              title={isTemplateActive ? 'Active (click to deactivate)' : 'Inactive (click to activate)'}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${isTemplateActive ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                              />
                            </button>
                            <span className={`text-[10px] font-semibold w-12 text-left ${isTemplateActive ? 'text-indigo-600' : 'text-gray-400'}`}>
                              {isTemplateActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isAlreadyPosted ? (
                              <span
                                className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-gray-100 text-gray-400 cursor-default"
                                title={`Already posted for ${targetPostingMonth}`}
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Posted</span>
                              </span>
                            ) : !isTemplateActive ? (
                              <span
                                className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-gray-100 text-gray-400 cursor-not-allowed"
                                title="Activate this recurring expense to post"
                              >
                                <span>Paused</span>
                              </span>
                            ) : (
                              <button
                                onClick={() => handlePostSingleTemplate(template)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors shadow-2xs cursor-pointer"
                                title={`Post to ${targetPostingMonth}`}
                              >
                                <Zap className="w-3 h-3" />
                                <span>Post</span>
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setNewTemplate(template);
                                setEditingTemplateId(template.id);
                                setIsAddingTemplate(true);
                              }}
                              className="text-gray-400 hover:text-indigo-600 p-1"
                              title="Edit Recurring Expense"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteTemplate(template.id)}
                              className="text-gray-400 hover:text-rose-600 p-1"
                              title="Delete Recurring Expense"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRecurringTemplates.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-500">
                        <AlertCircle className="w-7 h-7 text-gray-300 mx-auto mb-1.5" />
                        <p className="font-medium">No recurring expenses found matching your search or filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold text-gray-900">
                    <td className="py-3 px-4 font-heading" colSpan={3}>
                      Total Monthly Commitments ({recurringTemplates.filter((t) => t.isActive).length} Active)
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900" colSpan={4}>
                      {formatCurrency(totalMonthlyCommitment)} / month
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: ADD / EDIT REGULAR EXPENSE ===================== */}
      {isAddingExpense && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-lg font-heading font-bold text-gray-900">
                {editingExpenseId ? 'Edit Expense Record' : 'Record New Expense'}
              </h2>
              <button
                onClick={() => {
                  setIsAddingExpense(false);
                  setEditingExpenseId(null);
                  setNewExpense({});
                }}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Expense Description</label>
                <input
                  type="text"
                  placeholder="e.g. Server hosting, Team lunch, Stationery"
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newExpense.description || ''}
                  onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">Category</label>
                    <button
                      type="button"
                      onClick={() => setIsCategoryModalOpen(true)}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Manage</span>
                    </button>
                  </div>
                  <select
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newExpense.category || categories[0] || ''}
                    onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                  >
                    {newExpense.category && !categories.includes(newExpense.category) && (
                      <option value={newExpense.category}>{newExpense.category}</option>
                    )}
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    placeholder="0"
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newExpense.amount || ''}
                    onChange={(e) => setNewExpense({ ...newExpense, amount: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-gray-700">Date</label>
                  <span className="text-xs text-indigo-600 font-semibold">{formatDateDMY(newExpense.date || new Date())}</span>
                </div>
                <input
                  type="date"
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newExpense.date || ''}
                  onChange={(e) => setNewExpense({ ...newExpense, date: e.target.value })}
                />
              </div>

              {!editingExpenseId && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!newExpense.saveAsRecurring}
                      onChange={(e) => setNewExpense({ ...newExpense, saveAsRecurring: e.target.checked })}
                      className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-indigo-900 flex items-center gap-1">
                        <Repeat className="w-3.5 h-3.5 text-indigo-600" /> Save as Monthly Recurring Expense
                      </span>
                      <p className="text-indigo-700/80 mt-0.5">
                        Automatically adds this to Recurring Expenses & Subscriptions so you can 1-click apply it every month without re-keying.
                      </p>
                    </div>
                  </label>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => {
                  setIsAddingExpense(false);
                  setEditingExpenseId(null);
                  setNewExpense({});
                }}
                className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveExpense}
                className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 shadow-sm"
              >
                {editingExpenseId ? 'Update Expense' : 'Save Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: ADD / EDIT RECURRING TEMPLATE ===================== */}
      {isAddingTemplate && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-lg font-heading font-bold text-gray-900">
                {editingTemplateId ? 'Edit Recurring Expense' : 'Add Recurring Expense'}
              </h2>
              <button
                onClick={() => {
                  setIsAddingTemplate(false);
                  setEditingTemplateId(null);
                }}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Title / Expense Name</label>
                <input
                  type="text"
                  placeholder="e.g. Employee Salaries, AWS Cloud, Office Rent"
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newTemplate.title || ''}
                  onChange={(e) => setNewTemplate({ ...newTemplate, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">Category</label>
                    <button
                      type="button"
                      onClick={() => setIsCategoryModalOpen(true)}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Manage</span>
                    </button>
                  </div>
                  <select
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newTemplate.category || categories[0] || ''}
                    onChange={(e) => setNewTemplate({ ...newTemplate, category: e.target.value })}
                  >
                    {newTemplate.category && !categories.includes(newTemplate.category) && (
                      <option value={newTemplate.category}>{newTemplate.category}</option>
                    )}
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Monthly Amount (₹)</label>
                  <input
                    type="number"
                    placeholder="0"
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newTemplate.amount || ''}
                    onChange={(e) => setNewTemplate({ ...newTemplate, amount: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Monthly Due Day (1-28)</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    placeholder="1"
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={newTemplate.dayOfMonth || 1}
                    onChange={(e) => setNewTemplate({ ...newTemplate, dayOfMonth: parseInt(e.target.value) || 1 })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Frequency</label>
                  <select
                    className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    value={newTemplate.frequency || 'Monthly'}
                    onChange={(e) => setNewTemplate({ ...newTemplate, frequency: e.target.value as any })}
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Next Due Date <span className="text-[10px] font-normal text-gray-400">(Optional — for Quarterly/Yearly cycles)</span>
                </label>
                <input
                  type="date"
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newTemplate.nextBillingDate || ''}
                  onChange={(e) => setNewTemplate({ ...newTemplate, nextBillingDate: e.target.value || undefined })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes / Description (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Details about vendor, plan tier, or employees covered..."
                  className="border border-gray-300 rounded-lg px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={newTemplate.notes || ''}
                  onChange={(e) => setNewTemplate({ ...newTemplate, notes: e.target.value })}
                ></textarea>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="templateActiveCheck"
                  checked={newTemplate.isActive !== false}
                  onChange={(e) => setNewTemplate({ ...newTemplate, isActive: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="templateActiveCheck" className="text-xs font-semibold text-gray-700 cursor-pointer">
                  Active (Included in monthly 1-click generation)
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3 bg-gray-50">
              <button
                onClick={() => {
                  setIsAddingTemplate(false);
                  setEditingTemplateId(null);
                }}
                className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTemplate}
                className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 shadow-sm"
              >
                {editingTemplateId ? 'Update Recurring Expense' : 'Save Recurring Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: MANAGE EXPENSE CATEGORIES ===================== */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-gray-200 flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex-shrink-0 px-5 py-4 bg-gradient-to-r from-indigo-600 to-purple-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5" />
                <div>
                  <h3 className="text-base font-heading font-bold">Manage Expense Categories</h3>
                  <p className="text-[11px] text-indigo-100">Add or remove operational expense categories</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setCategoryError(null);
                  setNewCategoryName('');
                }}
                className="text-white/80 hover:text-white p-1 rounded-lg transition-colors hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <form onSubmit={handleAddCategory} className="space-y-2">
                <label className="block font-semibold text-gray-700">Add New Category</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Legal & Audit, Logistics, Rent..."
                    value={newCategoryName}
                    onChange={(e) => {
                      setNewCategoryName(e.target.value);
                      setCategoryError(null);
                    }}
                    className="flex-1 bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-xs focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium"
                  />
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-lg font-bold flex items-center gap-1 shadow-2xs whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                {categoryError && (
                  <p className="text-[11px] text-rose-600 font-medium">{categoryError}</p>
                )}
              </form>

              <div className="pt-2 border-t border-gray-200">
                <label className="block font-semibold text-gray-700 mb-2">
                  Existing Categories ({categories.length})
                </label>
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {categories.map((cat) => {
                    const usageCount =
                      expenses.filter((e) => e.category === cat).length +
                      recurringTemplates.filter((t) => t.category === cat).length;
                    return (
                      <div
                        key={cat}
                        className="flex items-center justify-between p-2.5 bg-gray-50 hover:bg-gray-100/80 rounded-lg border border-gray-200 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Tag className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                          <span className="font-semibold text-gray-800 truncate">{cat}</span>
                          <span className="text-[10px] text-gray-400 bg-white border border-gray-200 px-1.5 py-0.2 rounded-full">
                            {usageCount} in use
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCategory(cat)}
                          className="text-gray-400 hover:text-rose-600 p-1 rounded transition-colors"
                          title={`Delete "${cat}"`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 p-4 border-t border-gray-200 bg-gray-50 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setCategoryError(null);
                  setNewCategoryName('');
                }}
                className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Expenses;
