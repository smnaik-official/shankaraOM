import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Download,
  FileSpreadsheet,
  Building2,
  Receipt,
  Calendar,
  ChevronRight,
  Info,
} from 'lucide-react';
import { Invoice, CreditNote, compareInvoiceNumbers } from '../data/invoices';
import { Client } from './ClientList';
import { formatDateDMY, formatMonthYear, getFinancialYearStart, getFinancialYearLabel } from '../utils/date';
import { isKarnatakaLocation } from '../utils/gst';

interface GstOutwardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoices: Invoice[];
  creditNotes: CreditNote[];
  clients: Client[];
  initialMonth?: string;
}

interface ComputedGstRow {
  invoice: Invoice;
  ym: string;
  fyLabel: string;
  clientGstin: string;
  isInterState: boolean;
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  grossTotal: number;
}

const formatInr = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(val);

export const GstOutwardsModal: React.FC<GstOutwardsModalProps> = ({
  isOpen,
  onClose,
  invoices,
  creditNotes,
  clients,
  initialMonth = 'ALL',
}) => {
  const [selectedFy, setSelectedFy] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth);
  const [includeUnpaid, setIncludeUnpaid] = useState<boolean>(true);

  useEffect(() => {
    if (isOpen) {
      setSelectedMonth(initialMonth || 'ALL');
    }
  }, [isOpen, initialMonth]);

  const clientByName = useMemo(() => {
    const map = new Map<string, Client>();
    clients.forEach((c) => map.set(c.name.toLowerCase().trim(), c));
    return map;
  }, [clients]);

  // Extract all Company invoices eligible for GST Outwards tracking
  const allCompanyRows = useMemo<ComputedGstRow[]>(() => {
    return invoices
      .filter((inv) => {
        if ((inv.type || 'COMPANY') !== 'COMPANY') return false;
        if (inv.status === 'Cancelled' || inv.status === 'Draft') return false;
        if (!includeUnpaid && inv.status !== 'Paid' && inv.status !== 'Partially Paid') return false;
        return true;
      })
      .map((inv) => {
        const matchedClient = clientByName.get((inv.client || '').toLowerCase().trim());
        const isInterState =
          inv.isInterState !== undefined ? inv.isInterState : !isKarnatakaLocation(matchedClient);

        const rawAmount = Number(inv.amount) || 0;
        const rawGst =
          inv.gst !== undefined
            ? Number(inv.gst) || 0
            : (Number(inv.cgst) || 0) + (Number(inv.sgst) || 0) + (Number(inv.igst) || 0);
        const subtotal =
          inv.subtotal !== undefined ? Number(inv.subtotal) || 0 : Math.max(0, rawAmount - rawGst);

        let cgst = Number(inv.cgst) || 0;
        let sgst = Number(inv.sgst) || 0;
        let igst = Number(inv.igst) || 0;
        if (inv.cgst === undefined && inv.sgst === undefined && inv.igst === undefined && rawGst > 0) {
          if (isInterState) {
            igst = rawGst;
          } else {
            cgst = Math.round((rawGst / 2) * 100) / 100;
            sgst = Math.round((rawGst - cgst) * 100) / 100;
          }
        }
        const totalGst = cgst + sgst + igst;
        const ym = (inv.date || '').trim().slice(0, 7);
        const d = inv.date ? new Date(inv.date) : new Date();
        const fyLabel = Number.isNaN(d.getTime()) ? 'FY' : getFinancialYearLabel(getFinancialYearStart(d));

        return {
          invoice: inv,
          ym,
          fyLabel,
          clientGstin: matchedClient?.gstin?.trim() || '',
          isInterState,
          subtotal,
          cgst,
          sgst,
          igst,
          totalGst,
          grossTotal: rawAmount || subtotal + totalGst,
        };
      })
      .sort((a, b) => {
        const dateDiff = (Date.parse(b.invoice.date) || 0) - (Date.parse(a.invoice.date) || 0);
        if (dateDiff !== 0) return dateDiff;
        return compareInvoiceNumbers(b.invoice.id, a.invoice.id);
      });
  }, [invoices, clientByName, includeUnpaid]);

  const availableFys = useMemo(() => {
    const set = new Set<string>();
    allCompanyRows.forEach((r) => set.add(r.fyLabel));
    return Array.from(set).sort().reverse();
  }, [allCompanyRows]);

  const fyFilteredRows = useMemo(() => {
    if (selectedFy === 'ALL') return allCompanyRows;
    return allCompanyRows.filter((r) => r.fyLabel === selectedFy);
  }, [allCompanyRows, selectedFy]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    fyFilteredRows.forEach((r) => {
      if (r.ym) set.add(r.ym);
    });
    return Array.from(set).sort().reverse();
  }, [fyFilteredRows]);

  // Company credit notes for reconciliation
  const companyCreditNotes = useMemo(() => {
    return creditNotes.filter((cn) => {
      if ((cn.type || 'COMPANY') !== 'COMPANY') return false;
      const d = cn.date ? new Date(cn.date) : new Date();
      const fyLabel = Number.isNaN(d.getTime()) ? 'FY' : getFinancialYearLabel(getFinancialYearStart(d));
      if (selectedFy !== 'ALL' && fyLabel !== selectedFy) return false;
      if (selectedMonth !== 'ALL' && !(cn.date || '').trim().startsWith(selectedMonth)) return false;
      return true;
    });
  }, [creditNotes, selectedFy, selectedMonth]);

  const creditNoteGstReduction = useMemo(() => {
    return companyCreditNotes.reduce((sum, cn) => sum + (Number(cn.gst) || 0), 0);
  }, [companyCreditNotes]);

  // Monthly summary aggregation (over FY filter)
  const monthlySummary = useMemo(() => {
    const map = new Map<
      string,
      {
        ym: string;
        label: string;
        count: number;
        subtotal: number;
        cgst: number;
        sgst: number;
        igst: number;
        totalGst: number;
        grossTotal: number;
      }
    >();

    fyFilteredRows.forEach((row) => {
      if (!row.ym) return;
      const curr = map.get(row.ym) || {
        ym: row.ym,
        label: formatMonthYear(row.ym),
        count: 0,
        subtotal: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalGst: 0,
        grossTotal: 0,
      };
      curr.count += 1;
      curr.subtotal += row.subtotal;
      curr.cgst += row.cgst;
      curr.sgst += row.sgst;
      curr.igst += row.igst;
      curr.totalGst += row.totalGst;
      curr.grossTotal += row.grossTotal;
      map.set(row.ym, curr);
    });

    return Array.from(map.values()).sort((a, b) => b.ym.localeCompare(a.ym));
  }, [fyFilteredRows]);

  const activeRows = useMemo(() => {
    if (selectedMonth === 'ALL') return fyFilteredRows;
    return fyFilteredRows.filter((r) => r.ym === selectedMonth);
  }, [fyFilteredRows, selectedMonth]);

  const totals = useMemo(() => {
    return activeRows.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        subtotal: acc.subtotal + r.subtotal,
        cgst: acc.cgst + r.cgst,
        sgst: acc.sgst + r.sgst,
        igst: acc.igst + r.igst,
        totalGst: acc.totalGst + r.totalGst,
        grossTotal: acc.grossTotal + r.grossTotal,
      }),
      { count: 0, subtotal: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0, grossTotal: 0 }
    );
  }, [activeRows]);

  if (!isOpen) return null;

  const handleExportCsv = () => {
    const escape = (v: string | number) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const headers = [
      'Month',
      'Invoice Number',
      'Invoice Date',
      'Client Name',
      'Client GSTIN',
      'Supply Type',
      'Taxable Value (INR)',
      'CGST 9% (INR)',
      'SGST 9% (INR)',
      'IGST 18% (INR)',
      'Total Outward GST (INR)',
      'Gross Invoice Value (INR)',
      'Status',
    ];
    const rows = activeRows.map((r) => [
      formatMonthYear(r.ym),
      r.invoice.id,
      r.invoice.date,
      r.invoice.client,
      r.clientGstin || 'Unregistered',
      r.isInterState ? 'Inter-State (IGST 18%)' : 'Intra-State (CGST 9% + SGST 9%)',
      r.subtotal.toFixed(2),
      r.cgst.toFixed(2),
      r.sgst.toFixed(2),
      r.igst.toFixed(2),
      r.totalGst.toFixed(2),
      r.grossTotal.toFixed(2),
      r.invoice.status,
    ]);

    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `company_gst_outwards_${selectedMonth === 'ALL' ? selectedFy.toLowerCase().replace(/\s+/g, '_') : selectedMonth}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/60 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-heading font-bold text-gray-900 flex items-center gap-2">
                <span>Company Outward GST Register</span>
                <span className="text-[11px] font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                  18% GST Invoices
                </span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Monthly outward GST liability from Company Account invoices for accountant & GSTR-1 reconciliation (independent of Expenses).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
              title="Close window"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-gray-500 font-medium">FY:</span>
              <select
                value={selectedFy}
                onChange={(e) => {
                  setSelectedFy(e.target.value);
                  setSelectedMonth('ALL');
                }}
                className="font-semibold text-gray-800 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Financial Years</option>
                {availableFys.map((fy) => (
                  <option key={fy} value={fy}>
                    {fy}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-gray-500 font-medium">Month:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="font-semibold text-gray-800 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Months ({availableMonths.length})</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthYear(ym)}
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
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeUnpaid}
              onChange={(e) => setIncludeUnpaid(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Include Pending / Partially Paid Invoices (Accrual / Invoice Date Basis)</span>
          </label>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 4 Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl border border-gray-200 bg-white shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 block">
                Taxable Value ({totals.count} Invs)
              </span>
              <div className="text-xl font-bold text-gray-900 mt-1">{formatInr(totals.subtotal)}</div>
              <span className="text-[11px] text-gray-400 mt-0.5 block">Ex-GST Company Services</span>
            </div>

            <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 block">
                Total Outward GST
              </span>
              <div className="text-xl font-bold text-indigo-900 mt-1">
                {formatInr(Math.max(0, totals.totalGst - creditNoteGstReduction))}
              </div>
              <span className="text-[11px] text-indigo-700/80 mt-0.5 block">
                {creditNoteGstReduction > 0
                  ? `Billed ${formatInr(totals.totalGst)} − CN ${formatInr(creditNoteGstReduction)}`
                  : '18% GST Billed Outwards'}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 block">
                CGST (9%) + SGST (9%)
              </span>
              <div className="text-xl font-bold text-emerald-900 mt-1">
                {formatInr(totals.cgst + totals.sgst)}
              </div>
              <span className="text-[11px] text-emerald-700/80 mt-0.5 block">
                CGST {formatInr(totals.cgst)} • SGST {formatInr(totals.sgst)}
              </span>
            </div>

            <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/40 shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-700 block">
                IGST (18%) & Gross Total
              </span>
              <div className="text-xl font-bold text-purple-900 mt-1">{formatInr(totals.igst)}</div>
              <span className="text-[11px] text-purple-700/80 mt-0.5 block">
                Gross Invoiced: {formatInr(totals.grossTotal)}
              </span>
            </div>
          </div>

          {creditNoteGstReduction > 0 && (
            <div className="flex items-center gap-2 text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3.5 py-2.5 rounded-lg">
              <Info className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                {companyCreditNotes.length} Company Credit Note(s) reduce Outward GST by{' '}
                <strong>{formatInr(creditNoteGstReduction)}</strong> in this selection.
              </span>
            </div>
          )}

          {/* Monthly Summary Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-heading font-bold text-gray-900">
                  Month-Wise Outward GST Summary
                </h3>
              </div>
              <span className="text-[11px] text-gray-500">
                Click any month row to filter invoice-level details below
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50/70 border-b border-gray-200 text-gray-600 uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-4">Month</th>
                    <th className="py-2.5 px-3 text-center">Invoices</th>
                    <th className="py-2.5 px-3 text-right">Taxable Value</th>
                    <th className="py-2.5 px-3 text-right">CGST (9%)</th>
                    <th className="py-2.5 px-3 text-right">SGST (9%)</th>
                    <th className="py-2.5 px-3 text-right">IGST (18%)</th>
                    <th className="py-2.5 px-3 text-right">Total GST</th>
                    <th className="py-2.5 px-4 text-right">Gross Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {monthlySummary.map((m) => {
                    const isSelected = selectedMonth === m.ym;
                    return (
                      <tr
                        key={m.ym}
                        onClick={() => setSelectedMonth(isSelected ? 'ALL' : m.ym)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-indigo-50/70 font-semibold' : 'hover:bg-gray-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-semibold text-gray-900 flex items-center gap-1.5">
                          <ChevronRight
                            className={`w-3.5 h-3.5 text-indigo-500 transition-transform ${
                              isSelected ? 'rotate-90' : ''
                            }`}
                          />
                          <span>{m.label}</span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-gray-700">{m.count}</td>
                        <td className="py-2.5 px-3 text-right text-gray-800">{formatInr(m.subtotal)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">{formatInr(m.cgst)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">{formatInr(m.sgst)}</td>
                        <td className="py-2.5 px-3 text-right text-purple-700">{formatInr(m.igst)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-indigo-700">
                          {formatInr(m.totalGst)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-gray-900">
                          {formatInr(m.grossTotal)}
                        </td>
                      </tr>
                    );
                  })}
                  {monthlySummary.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-400">
                        No Company GST invoices match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invoice-level Reconciliation Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-heading font-bold text-gray-900">
                Invoice-Wise GST Outwards ({selectedMonth === 'ALL' ? 'All Filtered Months' : formatMonthYear(selectedMonth)})
              </h3>
              <span className="text-xs font-semibold text-gray-500">
                {activeRows.length} Invoice{activeRows.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50/70 border-b border-gray-200 text-gray-600 uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Client & GSTIN</th>
                    <th className="py-2.5 px-3 text-right">Taxable</th>
                    <th className="py-2.5 px-3 text-right">CGST</th>
                    <th className="py-2.5 px-3 text-right">SGST</th>
                    <th className="py-2.5 px-3 text-right">IGST</th>
                    <th className="py-2.5 px-3 text-right">Total GST</th>
                    <th className="py-2.5 px-3 text-right">Gross</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {activeRows.map((r) => (
                    <tr key={`${r.invoice.type}-${r.invoice.id}`} className="hover:bg-gray-50/70">
                      <td className="py-2.5 px-3 font-semibold text-gray-900 whitespace-nowrap">
                        {r.invoice.id}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600 whitespace-nowrap">
                        {formatDateDMY(r.invoice.date)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-gray-900">{r.invoice.client}</div>
                        <div className="text-[10px] text-gray-500">
                          {r.clientGstin ? `GSTIN: ${r.clientGstin}` : 'Unregistered'} •{' '}
                          {r.isInterState ? 'Inter-State' : 'Intra-State'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-gray-800 whitespace-nowrap">
                        {formatInr(r.subtotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 whitespace-nowrap">
                        {formatInr(r.cgst)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-emerald-700 whitespace-nowrap">
                        {formatInr(r.sgst)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-purple-700 whitespace-nowrap">
                        {formatInr(r.igst)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-indigo-700 whitespace-nowrap">
                        {formatInr(r.totalGst)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-gray-900 whitespace-nowrap">
                        {formatInr(r.grossTotal)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            r.invoice.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : r.invoice.status === 'Partially Paid'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {r.invoice.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {activeRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-gray-400">
                        No Company GST invoices for this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
