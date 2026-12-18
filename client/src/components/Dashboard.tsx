import React, { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  IndianRupee,
  FileText,
  Users,
  Repeat,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Calendar,
  Building2,
  Plus,
  FileCheck,
  Send,
  Wallet,
} from 'lucide-react';
import {
  getStoredInvoices,
  getStoredRecurringTemplates,
  getStoredCreditNotes,
  getInvoicePaidAmount,
  getInvoiceBalance,
  isUnpaidInvoice,
  compareInvoiceNumbers,
} from '../data/invoices';
import { getStoredExpenses } from '../data/expenses';
import { getStoredMiscIncome } from '../data/miscIncome';
import { getStoredAdLedger } from './AdLedger';
import { getStoredClients } from './ClientList';
import { getStoredProposals, calculatePipelineMetrics } from '../data/proposals';
import { formatDateDMY, getFinancialYearStart, getFinancialYearLabel } from '../utils/date';
import { syncIfStale } from '../services/api';

const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload || {};
    const revenue = row.revenue ?? payload.find((p: any) => p.dataKey === 'revenue')?.value ?? 0;
    const profit = row.profit ?? payload.find((p: any) => p.dataKey === 'profit')?.value ?? 0;
    const expenses = row.expenses ?? 0;
    const miscIncome = row.miscIncome ?? 0;

    return (
      <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-lg text-xs space-y-1.5 min-w-[175px]">
        <div className="font-semibold text-gray-900 border-b border-gray-100 pb-1">{label}</div>
        <div className="flex justify-between items-center text-indigo-700">
          <span>Revenue:</span>
          <span className="font-semibold">₹{revenue.toLocaleString()}</span>
        </div>
        {miscIncome > 0 && (
          <div className="flex justify-between items-center text-emerald-700 text-[11px]">
            <span>Incl. Misc. Income:</span>
            <span className="font-semibold">+₹{miscIncome.toLocaleString()}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-slate-600">
          <span>Expenses:</span>
          <span className="font-semibold">₹{expenses.toLocaleString()}</span>
        </div>
        <div className="flex justify-between items-center text-purple-700 border-t border-gray-100 pt-1 font-semibold">
          <span>Net Profit:</span>
          <span>₹{profit.toLocaleString()}</span>
        </div>
      </div>
    );
  }
  return null;
};

const CustomExpensesTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload || {};
    const expenses = row.expenses ?? 0;
    const recurring = row.recurringExpenses ?? 0;
    const oneTime = row.oneTimeExpenses ?? 0;
    const adSpend = row.adSpend ?? 0;

    return (
      <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-lg text-xs space-y-1.5 min-w-[185px]">
        <div className="font-semibold text-gray-900 border-b border-gray-100 pb-1">{label}</div>
        <div className="flex justify-between items-center text-gray-700">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#6a5fa8' }}></span>
            Recurring:
          </span>
          <span className="font-semibold text-gray-900">₹{recurring.toLocaleString()}</span>
        </div>
        <div className="flex justify-between items-center text-gray-700">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#cebbdb' }}></span>
            One-Time:
          </span>
          <span className="font-semibold text-gray-900">₹{oneTime.toLocaleString()}</span>
        </div>
        {adSpend > 0 && (
          <div className="flex justify-between items-center text-gray-500 text-[11px] pl-4">
            <span>Incl. Ad Spend:</span>
            <span>₹{adSpend.toLocaleString()}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-indigo-700 border-t border-gray-100 pt-1 font-semibold">
          <span>Total Expenses:</span>
          <span>₹{expenses.toLocaleString()}</span>
        </div>
      </div>
    );
  }
  return null;
};

const Dashboard: React.FC = () => {
  const [invoices, setInvoices] = useState(() => getStoredInvoices());
  const [recurringTemplates, setRecurringTemplates] = useState(() => getStoredRecurringTemplates());
  const [clients, setClients] = useState(() => getStoredClients());
  const [creditNotes, setCreditNotes] = useState(() => getStoredCreditNotes());
  const [miscIncome, setMiscIncome] = useState(() => getStoredMiscIncome());
  const [expenses, setExpenses] = useState(() => getStoredExpenses());
  const [adLedger, setAdLedger] = useState(() => getStoredAdLedger());
  const [proposals, setProposals] = useState(() => getStoredProposals());

  useEffect(() => {
    const refresh = () => {
      setInvoices(getStoredInvoices());
      setRecurringTemplates(getStoredRecurringTemplates());
      setClients(getStoredClients());
      setCreditNotes(getStoredCreditNotes());
      setMiscIncome(getStoredMiscIncome());
      setExpenses(getStoredExpenses());
      setAdLedger(getStoredAdLedger());
      setProposals(getStoredProposals());
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refresh();
        syncIfStale().catch(() => {});
      }
    };
    const events = [
      'invoices_updated',
      'recurring_invoices_updated',
      'clients_updated',
      'credit_notes_updated',
      'misc_income_updated',
      'expenses_updated',
      'ad_ledger_updated',
      'proposals-changed',
      'cloud_sync_complete',
      'storage',
    ];
    events.forEach((ev) => window.addEventListener(ev, refresh));
    document.addEventListener('visibilitychange', handleVisibility);
    refresh();
    syncIfStale().catch(() => {});
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, refresh));
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const currentYm = new Date().toISOString().slice(0, 7);

  // Financial year & Dashboard period filter (applies to KPI cards & charts)
  type ChartTimeRange = '3M' | '6M' | '9M' | '12M' | 'THIS_FY' | 'LAST_FY';
  const [chartTimeRange, setChartTimeRange] = useState<ChartTimeRange>('THIS_FY');

  const currentFyStart = getFinancialYearStart(new Date());
  const lastFyStart = currentFyStart - 1;
  const currentFyLabel = getFinancialYearLabel(currentFyStart);
  const lastFyLabel = getFinancialYearLabel(lastFyStart);

  const chartRangeOptions: { id: ChartTimeRange; label: string; shortLabel: string }[] = [
    { id: 'THIS_FY', label: `This FY (${currentFyLabel})`, shortLabel: currentFyLabel },
    { id: 'LAST_FY', label: `Last FY (${lastFyLabel})`, shortLabel: lastFyLabel },
    { id: '3M', label: 'Last 3 Months', shortLabel: 'Last 3M' },
    { id: '6M', label: 'Last 6 Months', shortLabel: 'Last 6M' },
    { id: '9M', label: 'Last 9 Months', shortLabel: 'Last 9M' },
    { id: '12M', label: 'Last 1 Year', shortLabel: 'Last 12M' },
  ];

  const activeRangeConfig =
    chartRangeOptions.find((opt) => opt.id === chartTimeRange) || chartRangeOptions[0];
  const activeRangeLabel = activeRangeConfig.label;

  const fullMonthlyHistory = useMemo(() => {
    const now = new Date();
    const startMonth = new Date(lastFyStart, 3, 1); // April of last FY
    const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const months: {
      ym: string;
      fyStartYear: number;
      month: string;
      revenue: number;
      miscIncome: number;
      expenses: number;
      recurringExpenses: number;
      oneTimeExpenses: number;
      operatingExpenses: number;
      adSpend: number;
      profit: number;
    }[] = [];

    for (
      let cursor = new Date(startMonth.getFullYear(), startMonth.getMonth(), 1);
      cursor <= endMonth;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
    ) {
      const d = cursor;
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${d.toLocaleDateString('en-US', { month: 'short' })} ${String(d.getFullYear()).slice(-2)}`;
      const grossRev = invoices
        .filter(
          (inv) =>
            inv.status !== 'Cancelled' &&
            inv.status !== 'Draft' &&
            (inv.date || '').trim().startsWith(ym)
        )
        .reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
      const creditedRev = creditNotes
        .filter((cn) => (cn.date || '').trim().startsWith(ym))
        .reduce((sum, cn) => sum + (Number(cn.amount) || 0), 0);
      const monthMisc = miscIncome
        .filter((m) => (m.date || '').trim().startsWith(ym))
        .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
      const revenue = Math.max(0, grossRev - creditedRev) + monthMisc;
      const monthExpenseItems = expenses.filter((exp) => (exp.date || '').trim().startsWith(ym));
      const recurringExp = monthExpenseItems
        .filter((exp) => exp.isRecurring || Boolean(exp.recurringTemplateId))
        .reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
      const oneTimeOperatingExp = monthExpenseItems
        .filter((exp) => !exp.isRecurring && !exp.recurringTemplateId)
        .reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
      const monthExp = recurringExp + oneTimeOperatingExp;
      const monthAd = adLedger
        .filter((ad) => ad.type === 'Spend' && (ad.date || '').trim().startsWith(ym))
        .reduce((sum, ad) => sum + (Number(ad.amount) || 0), 0);
      const oneTimeExp = oneTimeOperatingExp + monthAd;
      const totalExp = recurringExp + oneTimeExp;
      months.push({
        ym,
        fyStartYear: getFinancialYearStart(d),
        month: label,
        revenue,
        miscIncome: monthMisc,
        expenses: totalExp,
        recurringExpenses: recurringExp,
        oneTimeExpenses: oneTimeExp,
        operatingExpenses: monthExp,
        adSpend: monthAd,
        profit: revenue - totalExp,
      });
    }
    return months;
  }, [invoices, creditNotes, miscIncome, expenses, adLedger, lastFyStart]);

  const monthlyTrendData = useMemo(() => {
    switch (chartTimeRange) {
      case '3M':
        return fullMonthlyHistory.slice(-3);
      case '6M':
        return fullMonthlyHistory.slice(-6);
      case '9M':
        return fullMonthlyHistory.slice(-9);
      case '12M':
        return fullMonthlyHistory.slice(-12);
      case 'LAST_FY':
        return fullMonthlyHistory.filter((d) => d.fyStartYear === lastFyStart);
      case 'THIS_FY':
      default:
        return fullMonthlyHistory.filter((d) => d.fyStartYear === currentFyStart);
    }
  }, [fullMonthlyHistory, chartTimeRange, currentFyStart, lastFyStart]);

  const activePeriodMonths = useMemo(() => {
    return new Set(monthlyTrendData.map((m) => m.ym));
  }, [monthlyTrendData]);

  // Total Expenses for Selected Period (including Ad Ledger spends)
  const periodExpenses = useMemo(() => {
    return expenses.filter((e) => activePeriodMonths.has((e.date || '').trim().slice(0, 7)));
  }, [expenses, activePeriodMonths]);

  const periodAdSpend = useMemo(() => {
    return adLedger
      .filter(
        (ad) =>
          ad.type === 'Spend' && activePeriodMonths.has((ad.date || '').trim().slice(0, 7))
      )
      .reduce((sum, ad) => sum + (Number(ad.amount) || 0), 0);
  }, [adLedger, activePeriodMonths]);

  const totalExpenseInPeriod = useMemo(() => {
    return (
      periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) + periodAdSpend
    );
  }, [periodExpenses, periodAdSpend]);

  // Total collected for Selected Period (Paid + Partially Paid invoices + realized Miscellaneous Income)
  const periodMiscIncome = useMemo(() => {
    return miscIncome
      .filter((entry) => activePeriodMonths.has((entry.date || '').trim().slice(0, 7)))
      .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
  }, [miscIncome, activePeriodMonths]);

  const periodInvoices = useMemo(() => {
    return invoices.filter((inv) =>
      activePeriodMonths.has((inv.date || '').trim().slice(0, 7))
    );
  }, [invoices, activePeriodMonths]);

  const totalPaidRevenue = useMemo(() => {
    const invoiceCollected = periodInvoices
      .filter((inv) => inv.status === 'Paid' || inv.status === 'Partially Paid')
      .reduce((sum, inv) => sum + getInvoicePaidAmount(inv), 0);
    return invoiceCollected + periodMiscIncome;
  }, [periodInvoices, periodMiscIncome]);

  const paidCount = useMemo(() => {
    return periodInvoices.filter((inv) => inv.status === 'Paid').length;
  }, [periodInvoices]);

  const partiallyPaidCount = useMemo(() => {
    return periodInvoices.filter((inv) => inv.status === 'Partially Paid').length;
  }, [periodInvoices]);

  // Outstanding Receivables for Selected Period (Pending / Overdue / Partially Paid remaining balances)
  const totalPendingReceivables = useMemo(() => {
    return periodInvoices
      .filter(isUnpaidInvoice)
      .reduce((sum, inv) => sum + getInvoiceBalance(inv, creditNotes), 0);
  }, [periodInvoices, creditNotes]);

  const pendingCount = useMemo(() => {
    return periodInvoices.filter(isUnpaidInvoice).length;
  }, [periodInvoices]);

  const activeClientsCount = useMemo(() => {
    return clients.filter((c) => c.isActive !== false).length;
  }, [clients]);

  // Billing Entity Split (Company vs Personal, excluding Cancelled & Draft)
  const companyInvoiceTotal = useMemo(() => {
    return invoices
      .filter(
        (inv) =>
          inv.status !== 'Cancelled' &&
          inv.status !== 'Draft' &&
          (inv.type || 'COMPANY') === 'COMPANY'
      )
      .reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
  }, [invoices]);

  const personalInvoiceTotal = useMemo(() => {
    return invoices
      .filter(
        (inv) =>
          inv.status !== 'Cancelled' &&
          inv.status !== 'Draft' &&
          inv.type === 'PERSONAL'
      )
      .reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
  }, [invoices]);

  const totalAllInvoices = companyInvoiceTotal + personalInvoiceTotal;
  const companyPercent = totalAllInvoices > 0 ? Math.round((companyInvoiceTotal / totalAllInvoices) * 100) : 0;
  const personalPercent = totalAllInvoices > 0 ? 100 - companyPercent : 0;

  // Credit notes total
  const totalCredited = useMemo(() => {
    return creditNotes.reduce((sum, cn) => sum + cn.amount, 0);
  }, [creditNotes]);

  // Latest 5 invoices sorted chronologically (latest first)
  const recentInvoices = useMemo(() => {
    return [...invoices]
      .sort((a, b) => {
        const dateDiff = (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0);
        if (dateDiff !== 0) return dateDiff;
        return compareInvoiceNumbers(b.id, a.id);
      })
      .slice(0, 5);
  }, [invoices]);

  // Active recurring retainers filtered to active templates & active client accounts
  const activeRecurringTemplates = useMemo(() => {
    const clientById = new Map<string, (typeof clients)[number]>();
    const clientByName = new Map<string, (typeof clients)[number]>();
    clients.forEach((c) => {
      if (c.id) clientById.set(String(c.id), c);
      if (c.name) clientByName.set(c.name.trim().toLowerCase(), c);
    });

    return recurringTemplates.filter((template) => {
      if (template.isActive === false) return false;
      const matchedClient =
        (template.clientId && clientById.get(String(template.clientId))) ||
        (template.clientName && clientByName.get(template.clientName.trim().toLowerCase()));
      if (matchedClient && matchedClient.isActive === false) return false;
      return true;
    });
  }, [recurringTemplates, clients]);

  // Proposals & Income Forecasting Pipeline
  const proposalMetrics = useMemo(() => calculatePipelineMetrics(proposals, currentYm), [proposals, currentYm]);

  const currentDateFormatted = formatDateDMY(new Date());

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* 1. Header Greeting & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Overview</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {currentDateFormatted} • Shankara Online Solutions & Consulting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg px-3 py-2 shadow-2xs hover:border-gray-400 transition-colors">
            <Calendar className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
            <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">Period:</span>
            <select
              value={chartTimeRange}
              onChange={(e) => setChartTimeRange(e.target.value as ChartTimeRange)}
              className="bg-transparent text-xs font-semibold text-gray-800 pr-1 focus:outline-none cursor-pointer"
            >
              {chartRangeOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <Link
            to="/prospects"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors"
            title="Track Prospective Deals & Status"
          >
            <Send className="w-3.5 h-3.5 text-purple-600" />
            <span>Prospects ({proposalMetrics.activeCount})</span>
          </Link>
          <Link
            to="/invoices/new"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Invoice</span>
          </Link>
          <Link
            to="/invoices?tab=recurring"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold shadow-2xs transition-colors"
          >
            <Repeat className="w-3.5 h-3.5 text-indigo-600" />
            <span>Monthly Retainers</span>
          </Link>
        </div>
      </div>

      {/* 2. Top 4 Meaningful KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Paid Revenue */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Collected Revenue</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              ₹{totalPaidRevenue.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {paidCount} Settled{partiallyPaidCount > 0 ? ` • ${partiallyPaidCount} Partial` : ''}
              </span>
              {periodMiscIncome > 0 ? (
                <Link
                  to="/misc-income"
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  title="Includes recorded Miscellaneous Income in selected period"
                >
                  +₹{periodMiscIncome.toLocaleString()} Misc.
                </Link>
              ) : (
                <span className="text-[11px] text-gray-400">{activeRangeConfig.shortLabel}</span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Pending Receivables */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Pending Receivables</span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              ₹{totalPendingReceivables.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5">
              <Link
                to="/invoices?tab=company&status=Unpaid"
                className="text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-100 px-2 py-0.5 rounded-full transition-colors"
                title="View Unpaid & Partially Paid Invoices"
              >
                {pendingCount} Pending Invoices
              </Link>
              <span className="text-[11px] text-gray-400">Awaiting payment</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Expense */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Total Expense</span>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">
              ₹{totalExpenseInPeriod.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5">
              <Link
                to="/expenses"
                className="text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-100 px-2 py-0.5 rounded-full transition-colors"
                title="View Operating Expenses Ledger"
              >
                {periodExpenses.length} Recorded
              </Link>
              <span className="text-[11px] text-gray-400">{activeRangeConfig.shortLabel}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Active Clients */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Active Client Accounts</span>
            <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-gray-900">{activeClientsCount} Active</div>
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-full">
                {clients.length} Total Served
              </span>
              <span className="text-[11px] text-gray-400">Clients</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Visual Charts (55% Revenue & Profit Performance + 45% Horizontal Expenses Bar Graph) */}
      <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-6">
          {/* 55% Left: Revenue & Net Profit Trend Area Chart */}
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Revenue & Profit Performance</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Monthly gross revenue vs. operating net profit ({activeRangeLabel})
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span className="text-gray-600 font-medium">Revenue</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                  <span className="text-gray-600 font-medium">Net Profit</span>
                </div>
              </div>
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a855f7" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#a855f7" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) =>
                      Math.abs(val) >= 100000 ? `₹${(val / 100000).toFixed(1)}L` : `₹${Math.round(val / 1000)}k`
                    }
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#revenueGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#a855f7"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#profitGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 45% Right: Horizontal Stacked Expenses Bar Graph */}
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Expenses</h3>
                <p className="text-xs text-gray-500 mt-0.5">Monthly outflow ({activeRangeLabel})</p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#6a5fa8' }}></span>
                  <span className="text-gray-600 font-medium">Recurring</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#cebbdb' }}></span>
                  <span className="text-gray-600 font-medium">One-Time</span>
                </div>
                <Link
                  to="/expenses"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-0.5"
                >
                  <span>Ledger</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyTrendData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tickCount={4}
                    tickFormatter={(val) =>
                      val >= 100000 ? `₹${(val / 100000).toFixed(1)}L` : `₹${Math.round(val / 1000)}k`
                    }
                    tick={{ fontSize: 10, fill: '#64748b' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="month"
                    width={56}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip content={<CustomExpensesTooltip />} />
                  <Bar
                    dataKey="recurringExpenses"
                    name="Recurring"
                    stackId="expenses"
                    fill="#6a5fa8"
                    radius={[0, 0, 0, 0]}
                    barSize={16}
                  />
                  <Bar
                    dataKey="oneTimeExpenses"
                    name="One-Time"
                    stackId="expenses"
                    fill="#cebbdb"
                    radius={[0, 5, 5, 0]}
                    barSize={16}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

      {/* 4. Meaningful Bottom Section: Recent Invoices + Billing Entity Distribution & Monthly Retainers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Latest 5 Recent Invoices + Billing Entity Distribution underneath */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden flex flex-col justify-between">
            <div>
              <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Recent Invoices</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Latest 5 generated client billing records</p>
                </div>
                <Link
                  to="/invoices"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                >
                  <span>View all</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-gray-100">
                {recentInvoices.map((inv) => (
                  <div key={`${inv.type}-${inv.id}`} className="p-3.5 flex items-center justify-between hover:bg-gray-50/60 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center flex-shrink-0 text-indigo-600">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-gray-900">{inv.id}</span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              inv.type === 'COMPANY'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-purple-50 text-purple-700 border border-purple-200'
                            }`}
                          >
                            {inv.type === 'COMPANY' ? 'Company' : 'Personal'}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 truncate mt-0.5">
                          {inv.client} • {formatDateDMY(inv.date)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0 ml-3">
                      <div className="text-xs font-bold text-gray-900">₹{inv.amount.toLocaleString()}</div>
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md mt-1 ${
                          inv.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : inv.status === 'Partially Paid'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {inv.status === 'Partially Paid'
                          ? `Partial (Bal ₹${getInvoiceBalance(inv).toLocaleString()})`
                          : inv.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Billing Entity Distribution (moved under Recent Invoices) */}
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-900">Billing Entity Distribution</h3>
                <Building2 className="w-4 h-4 text-gray-400" />
              </div>
              <p className="text-xs text-gray-500 mt-1">Breakdown between Company & Personal invoices</p>

              <div className="space-y-4 mt-4">
                {/* Company Breakdown */}
                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-blue-900">
                      Company
                    </span>
                    <span className="text-xs font-bold text-blue-700">₹{companyInvoiceTotal.toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-blue-200/60 rounded-full h-1.5 mt-2">
                    <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${companyPercent}%` }}></div>
                  </div>
                  <div className="flex justify-between text-[11px] text-blue-600 mt-1.5 font-medium">
                    <span>18% GST Applicable</span>
                    <span>{companyPercent}% of total</span>
                  </div>
                </div>

                {/* Personal Breakdown */}
                <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-purple-900">
                      Personal
                    </span>
                    <span className="text-xs font-bold text-purple-700">₹{personalInvoiceTotal.toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-purple-200/60 rounded-full h-1.5 mt-2">
                    <div className="bg-purple-600 h-1.5 rounded-full" style={{ width: `${personalPercent}%` }}></div>
                  </div>
                  <div className="flex justify-between text-[11px] text-purple-600 mt-1.5 font-medium">
                    <span>Non-GST Invoices</span>
                    <span>{personalPercent}% of total</span>
                  </div>
                </div>

                {/* Credit Note Adjustments */}
                {totalCredited > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 bg-rose-50/50 border border-rose-100 rounded-lg text-xs">
                    <span className="text-rose-700 font-medium flex items-center gap-1.5">
                      <FileCheck className="w-3.5 h-3.5 text-rose-500" />
                      Credit Note Adjustments
                    </span>
                    <span className="font-semibold text-rose-700">-₹{totalCredited.toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            <Link
              to="/profile"
              className="w-full py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold text-center transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Configure Billing Details</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Right: Scheduled Retainer Profiles */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Monthly Retainer Automations</h3>
                <p className="text-xs text-gray-500 mt-0.5">Active client billing schedules</p>
              </div>
              <Link
                to="/invoices?tab=recurring"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
              >
                <span>Manage</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-gray-100">
              {activeRecurringTemplates.map((template) => (
                <div key={template.id} className="p-3.5 flex items-center justify-between hover:bg-gray-50/60 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center flex-shrink-0 text-indigo-600">
                      <Repeat className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-gray-900 truncate">
                        {template.clientName}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-gray-400" /> Day {template.dayOfMonth}
                        </span>
                        <span>•</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                            template.type === 'COMPANY'
                              ? 'text-blue-700 bg-blue-50'
                              : 'text-purple-700 bg-purple-50'
                          }`}
                        >
                          {template.type === 'COMPANY' ? 'Company' : 'Personal'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0 ml-3">
                    <div className="text-xs font-bold text-gray-900">₹{template.total.toLocaleString()}</div>
                    <div className="text-[10px] text-gray-500 font-medium">
                      {template.frequency || 'Monthly'} Retainer
                    </div>
                  </div>
                </div>
              ))}
              {activeRecurringTemplates.length === 0 && (
                <div className="p-8 text-center text-xs text-gray-400">
                  No active recurring client retainers found.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
