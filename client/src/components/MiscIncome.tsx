import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Coins,
  Calendar,
  Search,
  X,
  Tag,
  Download,
  Building2,
  User,
  CheckCircle2,
  Sparkles,
  Filter,
  ChevronDown,
  FileText,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import { MiscIncomePDF } from './MiscIncomePDF';
import { getStoredBillingProfiles } from '../data/profile';
import {
  MiscIncomeEntry,
  getStoredMiscIncome,
  saveStoredMiscIncome,
  getStoredMiscIncomeCategories,
  saveStoredMiscIncomeCategories,
  STORAGE_KEY_MISC_INCOME,
  STORAGE_KEY_MISC_INCOME_CATEGORIES,
} from '../data/miscIncome';
import { formatDateDMY, formatISODateLocal, getYearMonthStr } from '../utils/date';
import { syncIfStale } from '../services/api';

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);

const MiscIncome: React.FC = () => {
  const [entries, setEntries] = useState<MiscIncomeEntry[]>(() => getStoredMiscIncome());
  const [categories, setCategories] = useState<string[]>(() => getStoredMiscIncomeCategories());

  // Filters
  const thisMonthYm = getYearMonthStr(new Date());
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [accountFilter, setAccountFilter] = useState<'ALL' | 'COMPANY' | 'PERSONAL'>('ALL');

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<Partial<MiscIncomeEntry>>({
    date: formatISODateLocal(new Date()),
    account: 'COMPANY',
  });

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setExportDropdownOpen(false);
      }
    };
    if (exportDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [exportDropdownOpen]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    const refreshEntries = () => setEntries(getStoredMiscIncome());
    const refreshCats = () => setCategories(getStoredMiscIncomeCategories());
    const handleStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === STORAGE_KEY_MISC_INCOME) refreshEntries();
      if (!ev.key || ev.key === STORAGE_KEY_MISC_INCOME_CATEGORIES) refreshCats();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshEntries();
        refreshCats();
        syncIfStale().catch(() => {});
      }
    };

    window.addEventListener('misc_income_updated', refreshEntries);
    window.addEventListener('misc_income_categories_updated', refreshCats);
    window.addEventListener('cloud_sync_complete', refreshEntries);
    window.addEventListener('cloud_sync_complete', refreshCats);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);
    syncIfStale().catch(() => {});
    return () => {
      window.removeEventListener('misc_income_updated', refreshEntries);
      window.removeEventListener('misc_income_categories_updated', refreshCats);
      window.removeEventListener('cloud_sync_complete', refreshEntries);
      window.removeEventListener('cloud_sync_complete', refreshCats);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      if (e.date && e.date.length >= 7) set.add(e.date.trim().slice(0, 7));
    });
    set.add(thisMonthYm);
    return Array.from(set)
      .sort()
      .reverse()
      .map((val) => {
        const [y, m] = val.split('-').map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', {
          month: 'short',
          year: 'numeric',
        });
        return { value: val, label };
      });
  }, [entries, thisMonthYm]);

  const overviewMetrics = useMemo(() => {
    const scoped =
      selectedMonth === 'ALL'
        ? entries
        : entries.filter((e) => (e.date || '').trim().startsWith(selectedMonth));

    const total = scoped.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const companyTotal = scoped
      .filter((e) => (e.account || 'COMPANY') === 'COMPANY')
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const personalTotal = scoped
      .filter((e) => e.account === 'PERSONAL')
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const byCat = new Map<string, number>();
    scoped.forEach((e) => {
      const cat = e.category || 'Other Income';
      byCat.set(cat, (byCat.get(cat) || 0) + (Number(e.amount) || 0));
    });
    const topCategory = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    return {
      total,
      count: scoped.length,
      companyTotal,
      personalTotal,
      topCategoryName: topCategory ? topCategory[0] : '—',
      topCategoryAmount: topCategory ? topCategory[1] : 0,
    };
  }, [entries, selectedMonth]);

  const filteredEntries = useMemo(() => {
    return entries
      .filter((e) => {
        if (selectedMonth !== 'ALL' && !(e.date || '').trim().startsWith(selectedMonth)) return false;
        if (accountFilter !== 'ALL' && (e.account || 'COMPANY') !== accountFilter) return false;
        if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchDesc = (e.description || '').toLowerCase().includes(q);
          const matchCat = (e.category || '').toLowerCase().includes(q);
          const matchRef = (e.reference || '').toLowerCase().includes(q);
          const matchAmt = String(e.amount).includes(q);
          const matchDate = (e.date || '').includes(q) || formatDateDMY(e.date).toLowerCase().includes(q);
          if (!matchDesc && !matchCat && !matchRef && !matchAmt && !matchDate) return false;
        }
        return true;
      })
      .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
  }, [entries, selectedMonth, accountFilter, categoryFilter, searchQuery]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormState({
      date: formatISODateLocal(new Date()),
      category: categories[0] || 'Affiliate Commission',
      account: 'COMPANY',
      description: '',
      amount: undefined,
      reference: '',
      notes: '',
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (entry: MiscIncomeEntry) => {
    setEditingId(entry.id);
    setFormState({ ...entry });
    setIsFormModalOpen(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = (formState.description || '').trim();
    const amount = Number(formState.amount);
    if (!desc || Number.isNaN(amount) || amount <= 0) {
      alert('Please enter a valid description and positive amount.');
      return;
    }

    const category = (formState.category || categories[0] || 'Other Income').trim();
    if (!categories.includes(category)) {
      const nextCats = [...categories, category];
      setCategories(nextCats);
      saveStoredMiscIncomeCategories(nextCats);
    }

    const payload: MiscIncomeEntry = {
      id: editingId || `misc-inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: formState.date || formatISODateLocal(new Date()),
      description: desc,
      category,
      amount,
      account: formState.account === 'PERSONAL' ? 'PERSONAL' : 'COMPANY',
      reference: (formState.reference || '').trim() || undefined,
      notes: (formState.notes || '').trim() || undefined,
    };

    const updated = editingId
      ? entries.map((item) => (item.id === editingId ? payload : item))
      : [payload, ...entries];

    setEntries(updated);
    saveStoredMiscIncome(updated);
    setIsFormModalOpen(false);
    setEditingId(null);
    showToast(editingId ? 'Miscellaneous income updated.' : 'Miscellaneous income recorded and synced to Reports.');
  };

  const handleDeleteEntry = (entry: MiscIncomeEntry) => {
    if (!window.confirm(`Delete "${entry.description}" (${formatCurrency(entry.amount)})?`)) return;
    const updated = entries.filter((item) => item.id !== entry.id);
    setEntries(updated);
    saveStoredMiscIncome(updated);
    showToast('Miscellaneous income entry deleted.');
  };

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
    saveStoredMiscIncomeCategories(updated);
    setNewCategoryName('');
    setCategoryError(null);
  };

  const handleRemoveCategory = (catToRemove: string) => {
    if (categories.length <= 1) {
      alert('At least one category must remain.');
      return;
    }
    const inUse = entries.filter((e) => e.category === catToRemove).length;
    const fallback = categories.find((c) => c !== catToRemove) || 'Other Income';
    if (inUse > 0) {
      if (
        !window.confirm(
          `"${catToRemove}" is used by ${inUse} entry(ies). Move them to "${fallback}" and remove this category?`
        )
      ) {
        return;
      }
      const reassigned = entries.map((e) =>
        e.category === catToRemove ? { ...e, category: fallback } : e
      );
      setEntries(reassigned);
      saveStoredMiscIncome(reassigned);
    }
    const updated = categories.filter((c) => c !== catToRemove);
    setCategories(updated);
    saveStoredMiscIncomeCategories(updated);
    if (categoryFilter === catToRemove) setCategoryFilter('All');
  };

  const handleExportCsv = () => {
    const escape = (v: string | number | undefined) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = ['Date', 'Description', 'Category', 'Account', 'Reference', 'Amount (INR)', 'Notes'];
    const rows = filteredEntries.map((e) => [
      e.date,
      e.description,
      e.category,
      e.account === 'PERSONAL' ? 'Personal' : 'Company',
      e.reference || '',
      e.amount,
      e.notes || '',
    ]);
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `misc_income_${selectedMonth.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportPdf = async () => {
    try {
      setIsExportingPdf(true);
      const companyProfile = getStoredBillingProfiles().company;
      const doc = (
        <MiscIncomePDF
          entries={filteredEntries}
          selectedMonth={selectedMonth}
          companyName={companyProfile.legalName || companyProfile.tradeName}
        />
      );
      const blob = await pdf(doc).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `misc_income_${selectedMonth.toLowerCase()}_${formatISODateLocal(new Date())}.pdf`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setExportDropdownOpen(false);
    } catch (err) {
      console.error('Failed to generate Misc Income PDF:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-gray-900 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-xl border border-gray-800">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-bold text-gray-900">Miscellaneous Income</h1>
          <p className="text-xs text-gray-500 mt-1">
            Track non-invoice receipts such as Affiliate Commissions, ITR Refunds, Bank Interest, and Referrals.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg px-3 py-2 shadow-2xs whitespace-nowrap">
            <Calendar className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span className="text-xs font-semibold text-gray-600">Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs font-semibold text-gray-800 focus:outline-none cursor-pointer"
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
                className="text-gray-400 hover:text-rose-600"
                title="Show all months"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setCategoryError(null);
              setIsCategoryModalOpen(true);
            }}
            className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
          >
            <Tag className="w-3.5 h-3.5 text-emerald-600" />
            <span>Categories ({categories.length})</span>
          </button>

          {/* Unified Export Button with Dropdown (PDF & CSV) */}
          <div className="relative" ref={exportDropdownRef}>
            <button
              type="button"
              onClick={() => setExportDropdownOpen((prev) => !prev)}
              className="flex items-center gap-1.5 bg-white border border-gray-300 hover:border-emerald-400 hover:bg-gray-50 text-gray-700 px-3 py-2 rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
              title="Export Miscellaneous Income"
            >
              <Download className="w-3.5 h-3.5 text-gray-600" />
              <span>Export</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-150 ${
                  exportDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {exportDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 z-50">
                <div className="px-3.5 py-1.5 text-[10px] uppercase font-bold text-gray-400 tracking-wider border-b border-gray-100 mb-1">
                  Choose Export Format
                </div>

                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportPdf}
                  className="w-full text-left px-3.5 py-2 hover:bg-indigo-50/60 flex items-center gap-3 transition-colors group cursor-pointer disabled:opacity-60"
                >
                  <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0 group-hover:bg-rose-100 transition-colors">
                    {isExportingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-gray-900 group-hover:text-indigo-600">
                      {isExportingPdf ? 'Generating PDF...' : 'Download as PDF'}
                    </div>
                    <div className="text-[10px] text-gray-500">Summary & receipt register</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleExportCsv();
                    setExportDropdownOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-emerald-50/60 flex items-center gap-3 transition-colors group cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0 group-hover:bg-emerald-100 transition-colors">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-gray-900 group-hover:text-emerald-700">
                      Download as CSV
                    </div>
                    <div className="text-[10px] text-gray-500">Spreadsheet for Excel / Sheets</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Misc Income</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Total Misc. Income</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(overviewMetrics.total)}</div>
            <div className="flex items-center justify-between mt-1.5 text-[11px]">
              <span className="font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full">
                {overviewMetrics.count} {overviewMetrics.count === 1 ? 'Receipt' : 'Receipts'}
              </span>
              <span className="text-gray-400">Non-Invoice Inflow</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Company Account</span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(overviewMetrics.companyTotal)}</div>
            <span className="text-[11px] text-gray-400 mt-1.5 block">Credited to Company bank</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Personal Account</span>
            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(overviewMetrics.personalTotal)}</div>
            <span className="text-[11px] text-gray-400 mt-1.5 block">Credited to Personal bank</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Top Income Source</span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-gray-900 truncate" title={overviewMetrics.topCategoryName}>
              {overviewMetrics.topCategoryName}
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">
              {overviewMetrics.topCategoryAmount > 0
                ? `${formatCurrency(overviewMetrics.topCategoryAmount)} collected`
                : 'No entries yet'}
            </span>
          </div>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-2xs flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search description, reference, category..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-sm bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs">
            {(['ALL', 'COMPANY', 'PERSONAL'] as const).map((acc) => (
              <button
                key={acc}
                type="button"
                onClick={() => setAccountFilter(acc)}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  accountFilter === acc ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {acc === 'ALL' ? 'All Accounts' : acc === 'COMPANY' ? 'Company' : 'Personal'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent font-medium text-gray-700 focus:outline-none cursor-pointer"
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/90 border-b border-gray-200 text-xs font-heading font-semibold text-gray-600 uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                <th className="py-3.5 px-4">Description</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Category</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Account</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Amount</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredEntries.map((item) => (
                <tr key={item.id} className="hover:bg-emerald-50/20 transition-colors">
                  <td className="py-3.5 px-4 text-gray-700 whitespace-nowrap font-medium">
                    {formatDateDMY(item.date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-gray-900">{item.description}</div>
                    {(item.reference || item.notes) && (
                      <div className="text-xs text-gray-500 mt-0.5">
                        {item.reference ? `Ref: ${item.reference}` : ''}
                        {item.reference && item.notes ? ' • ' : ''}
                        {item.notes || ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full">
                      {item.category}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
                        item.account === 'PERSONAL'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      }`}
                    >
                      {item.account === 'PERSONAL' ? 'Personal' : 'Company'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-bold text-emerald-700 whitespace-nowrap">
                    +{formatCurrency(item.amount)}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 border border-gray-200 hover:border-indigo-200 transition-colors"
                        title="Edit entry"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors"
                        title="Delete entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-gray-500">
                    <Coins className="w-9 h-9 mx-auto text-gray-300 mb-2" />
                    <p className="font-heading font-semibold text-gray-700">No miscellaneous income recorded</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Record affiliate payouts, ITR refunds, interest, or rebates to include them in financial reports.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Misc Income Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-heading font-bold text-gray-900">
                {editingId ? 'Edit Miscellaneous Income' : 'Record Miscellaneous Income'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Receipt Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.date || ''}
                    onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Amount Received (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={formState.amount ?? ''}
                    onChange={(e) => setFormState({ ...formState, amount: parseFloat(e.target.value) })}
                    placeholder="e.g. 12500"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Description / Source <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.description || ''}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  placeholder="e.g. Amazon Affiliate Commission (Nov), ITR Refund FY25-26"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Category</label>
                  <select
                    value={formState.category || categories[0] || 'Other Income'}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Credited Account</label>
                  <select
                    value={formState.account || 'COMPANY'}
                    onChange={(e) =>
                      setFormState({ ...formState, account: e.target.value as 'COMPANY' | 'PERSONAL' })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="COMPANY">Company Account</option>
                    <option value="PERSONAL">Personal Account</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Reference / Transaction ID (Optional)</label>
                <input
                  type="text"
                  value={formState.reference || ''}
                  onChange={(e) => setFormState({ ...formState, reference: e.target.value })}
                  placeholder="e.g. UTR / ARN / Payout Ref"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={formState.notes || ''}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder="Any tax or accounting remarks..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-gray-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700 shadow-sm"
                >
                  {editingId ? 'Save Changes' : 'Save Income'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-heading font-bold text-gray-900">Manage Misc. Income Categories</h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value);
                    setCategoryError(null);
                  }}
                  placeholder="New category name..."
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  Add
                </button>
              </form>
              {categoryError && <p className="text-xs text-rose-600">{categoryError}</p>}

              <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-lg">
                {categories.map((cat) => (
                  <div key={cat} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-800">{cat}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(cat)}
                      className="text-gray-400 hover:text-rose-600 p-1"
                      title={`Remove ${cat}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MiscIncome;
