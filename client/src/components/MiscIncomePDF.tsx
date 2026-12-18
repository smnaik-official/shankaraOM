import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { formatDateDMY, formatMonthYear } from '../utils/date';
import { MiscIncomeEntry } from '../data/miscIncome';

const styles = StyleSheet.create({
  page: {
    padding: 28,
    paddingBottom: 36,
    fontFamily: 'Helvetica',
    fontSize: 8.5,
    color: '#1f2937',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1.5,
    borderBottomColor: '#059669',
    paddingBottom: 10,
    marginBottom: 12,
  },
  companyName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1e1b4b',
  },
  companySub: {
    fontSize: 7.5,
    color: '#6b7280',
    marginTop: 2,
    lineHeight: 1.3,
  },
  reportTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#059669',
    textAlign: 'right',
  },
  reportMeta: {
    fontSize: 7.5,
    color: '#4b5563',
    textAlign: 'right',
    marginTop: 2,
  },
  kpiGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  kpiCard: {
    width: '23.5%',
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 4,
    padding: 7,
  },
  kpiLabel: {
    fontSize: 6.5,
    color: '#6b7280',
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 2,
    color: '#111827',
  },
  kpiSub: {
    fontSize: 6.5,
    color: '#6b7280',
    marginTop: 1.5,
  },
  sectionTitle: {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: '#1e1b4b',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    paddingBottom: 3,
    marginBottom: 5,
    marginTop: 4,
  },
  table: {
    display: 'flex',
    flexDirection: 'column',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 3,
    marginBottom: 8,
  },
  tableRowHeader: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e7eb',
    paddingVertical: 4.5,
    paddingHorizontal: 6,
  },
  th: {
    fontWeight: 'bold',
    fontSize: 7.5,
    color: '#374151',
  },
  thRight: {
    fontWeight: 'bold',
    fontSize: 7.5,
    color: '#374151',
    textAlign: 'right',
  },
  colDate: { width: '14%' },
  colDesc: { width: '34%' },
  colCat: { width: '20%' },
  colAcc: { width: '14%' },
  colAmt: { width: '18%', textAlign: 'right' },
  footer: {
    position: 'absolute',
    bottom: 16,
    left: 28,
    right: 28,
    borderTopWidth: 0.5,
    borderTopColor: '#d1d5db',
    paddingTop: 5,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7,
    color: '#6b7280',
  },
});

interface MiscIncomePDFProps {
  entries: MiscIncomeEntry[];
  selectedMonth: string;
  companyName: string;
}

export const MiscIncomePDF: React.FC<MiscIncomePDFProps> = ({
  entries,
  selectedMonth,
  companyName,
}) => {
  const totalAmount = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const companyTotal = entries
    .filter((e) => (e.account || 'COMPANY') === 'COMPANY')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const personalTotal = entries
    .filter((e) => e.account === 'PERSONAL')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const periodLabel = selectedMonth === 'ALL' ? 'All Months (All Time)' : formatMonthYear(selectedMonth);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>{companyName}</Text>
            <Text style={styles.companySub}>Miscellaneous Non-Invoice Income Register</Text>
          </View>
          <View>
            <Text style={styles.reportTitle}>MISCELLANEOUS INCOME</Text>
            <Text style={styles.reportMeta}>Period: {periodLabel}</Text>
            <Text style={styles.reportMeta}>Generated: {formatDateDMY(new Date())}</Text>
          </View>
        </View>

        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>TOTAL MISC. INCOME</Text>
            <Text style={[styles.kpiValue, { color: '#059669' }]}>
              Rs. {totalAmount.toLocaleString()}
            </Text>
            <Text style={styles.kpiSub}>{entries.length} receipt(s)</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>COMPANY ACCOUNT</Text>
            <Text style={styles.kpiValue}>Rs. {companyTotal.toLocaleString()}</Text>
            <Text style={styles.kpiSub}>Business bank inflows</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>PERSONAL ACCOUNT</Text>
            <Text style={styles.kpiValue}>Rs. {personalTotal.toLocaleString()}</Text>
            <Text style={styles.kpiSub}>Personal bank inflows</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>AVERAGE RECEIPT</Text>
            <Text style={styles.kpiValue}>
              Rs. {entries.length > 0 ? Math.round(totalAmount / entries.length).toLocaleString() : '0'}
            </Text>
            <Text style={styles.kpiSub}>Per recorded entry</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Miscellaneous Income Ledger</Text>
        <View style={styles.table}>
          <View style={styles.tableRowHeader}>
            <Text style={[styles.colDate, styles.th]}>Date</Text>
            <Text style={[styles.colDesc, styles.th]}>Description & Reference</Text>
            <Text style={[styles.colCat, styles.th]}>Category</Text>
            <Text style={[styles.colAcc, styles.th]}>Account</Text>
            <Text style={[styles.colAmt, styles.thRight]}>Amount (Rs.)</Text>
          </View>
          {entries.map((item, idx) => (
            <View
              key={item.id || idx}
              style={[styles.tableRow, idx % 2 === 1 ? { backgroundColor: '#fcfcfd' } : {}]}
            >
              <Text style={styles.colDate}>{formatDateDMY(item.date)}</Text>
              <View style={styles.colDesc}>
                <Text style={{ fontWeight: 'bold' }}>{item.description}</Text>
                {(item.reference || item.notes) && (
                  <Text style={{ fontSize: 7, color: '#6b7280', marginTop: 1 }}>
                    {item.reference ? `Ref: ${item.reference}` : ''}
                    {item.reference && item.notes ? ' • ' : ''}
                    {item.notes || ''}
                  </Text>
                )}
              </View>
              <Text style={styles.colCat}>{item.category}</Text>
              <Text style={styles.colAcc}>
                {item.account === 'PERSONAL' ? 'Personal' : 'Company'}
              </Text>
              <Text style={[styles.colAmt, { fontWeight: 'bold', color: '#059669' }]}>
                {Number(item.amount || 0).toLocaleString()}
              </Text>
            </View>
          ))}
          <View
            style={[
              styles.tableRow,
              { backgroundColor: '#ecfdf5', borderTopWidth: 1, borderTopColor: '#a7f3d0' },
            ]}
          >
            <Text style={[styles.colDate, { fontWeight: 'bold' }]}>Total</Text>
            <Text style={styles.colDesc}>{entries.length} entries</Text>
            <Text style={styles.colCat}></Text>
            <Text style={styles.colAcc}></Text>
            <Text style={[styles.colAmt, { fontWeight: 'bold', color: '#047857' }]}>
              Rs. {totalAmount.toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text>Confidential • {companyName}</Text>
          <Text>Page 1 of 1</Text>
        </View>
      </Page>
    </Document>
  );
};
