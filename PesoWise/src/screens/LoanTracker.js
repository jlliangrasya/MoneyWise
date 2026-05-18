import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getLoans, addLoan, deleteLoan, markLoanPayment, unmarkLoanPayment } from '../firebase/loans'
import { calculateAmortizationSchedule, getLoanSummary } from '../engine/loanAmortization'
import { formatCurrency } from '../utils/formatCurrency'
import { radius, spacing, font } from '../theme'

const LOAN_TYPES = ['PAG-IBIG','SSS','Bank Personal Loan','Credit Card Installment','5-6']
const FREQ_OPTIONS = [{ value:'monthly',label:'Monthly' },{ value:'weekly',label:'Weekly' },{ value:'daily',label:'Daily (5-6)' }]
const TYPE_COLORS = { 'PAG-IBIG':'#4A7C6F','SSS':'#3D8B5E','Bank Personal Loan':'#C47D2E','Credit Card Installment':'#9b59b6','5-6':'#BE4A42' }

export default function LoanTracker() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [loans, setLoans] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [selectedLoan, setSelectedLoan] = useState(null)
  const [saving, setSaving] = useState(false)
  const [loanName, setLoanName] = useState('')
  const [loanType, setLoanType] = useState('PAG-IBIG')
  const [principalAmount, setPrincipalAmount] = useState('')
  const [interestRate, setInterestRate] = useState('')
  const [termMonths, setTermMonths] = useState('')
  const [startDate, setStartDate] = useState('')
  const [paymentFrequency, setPaymentFrequency] = useState('monthly')
  const [notes, setNotes] = useState('')

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { setLoans(await getLoans(currentUser.uid)) } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  function resetForm() { setLoanName(''); setLoanType('PAG-IBIG'); setPrincipalAmount(''); setInterestRate(''); setTermMonths(''); setStartDate(''); setPaymentFrequency('monthly'); setNotes(''); setShowForm(false) }

  async function handleAdd() {
    if (!loanName || !principalAmount || !termMonths || !startDate) { toast.error('Fill all required fields'); return }
    setSaving(true)
    try {
      await addLoan(currentUser.uid, { loanName, loanType, principalAmount: Number(principalAmount), interestRate: Number(interestRate) || 0, termMonths: Number(termMonths), startDate, paymentFrequency: loanType === '5-6' ? paymentFrequency : 'monthly', notes })
      toast.success('Loan added'); resetForm(); loadData()
    } catch { toast.error('Failed to add loan') }
    setSaving(false)
  }
  async function handleDelete(id) {
    Alert.alert('Delete Loan', 'Delete this loan?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteLoan(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }
  async function handleTogglePeriod(loan, period) {
    const paidSet = new Set((loan.paidPeriods || []).map(p => p.periodNumber))
    try {
      if (paidSet.has(period.periodNumber)) await unmarkLoanPayment(loan.id, period.periodNumber)
      else await markLoanPayment(loan.id, period.periodNumber, period.paymentAmount)
      const fresh = await getLoans(currentUser.uid); setLoans(fresh)
      setSelectedLoan(prev => prev?.id === loan.id ? (fresh.find(l => l.id === loan.id) ?? prev) : prev)
    } catch { toast.error('Failed to update payment') }
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Loan Tracker</Text>

        <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignSelf: 'flex-start', marginBottom: spacing.md }} onPress={() => setShowForm(!showForm)}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>+ Add loan</Text>
        </TouchableOpacity>

        {showForm && (
          <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>New Loan</Text>
            <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Loan name (e.g. PAG-IBIG Housing)" placeholderTextColor={colors.textHint} value={loanName} onChangeText={setLoanName} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
              {LOAN_TYPES.map(t => <TouchableOpacity key={t} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: loanType === t ? colors.primary : colors.borderSolid, backgroundColor: loanType === t ? colors.primary : 'transparent' }} onPress={() => { setLoanType(t); if (t === '5-6') setInterestRate('') }}><Text style={{ fontSize: 12, color: loanType === t ? '#fff' : colors.textSecondary }}>{t}</Text></TouchableOpacity>)}
            </ScrollView>
            <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Principal amount" placeholderTextColor={colors.textHint} keyboardType="numeric" value={principalAmount} onChangeText={setPrincipalAmount} />
            {loanType !== '5-6' && <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Interest % (APR)" placeholderTextColor={colors.textHint} keyboardType="numeric" value={interestRate} onChangeText={setInterestRate} />}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm }}>
              <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Term (months)" placeholderTextColor={colors.textHint} keyboardType="numeric" value={termMonths} onChangeText={setTermMonths} />
              <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Start date (YYYY-MM-DD)" placeholderTextColor={colors.textHint} value={startDate} onChangeText={setStartDate} />
            </View>
            {loanType === '5-6' && <>
              <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs }}>Collection frequency</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
                {FREQ_OPTIONS.map(f => <TouchableOpacity key={f.value} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: paymentFrequency === f.value ? colors.primary : colors.borderSolid, backgroundColor: paymentFrequency === f.value ? colors.primary : 'transparent' }} onPress={() => setPaymentFrequency(f.value)}><Text style={{ fontSize: 12, color: paymentFrequency === f.value ? '#fff' : colors.textSecondary }}>{f.label}</Text></TouchableOpacity>)}
              </ScrollView>
              <View style={{ backgroundColor: colors.dangerLight, borderRadius: radius.sm, padding: spacing.sm, marginBottom: spacing.sm }}><Text style={{ fontSize: 12, color: colors.danger }}>5-6 uses flat 20% interest. Total = Principal × 1.2</Text></View>
            </>}
            <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.md }} placeholder="Notes (optional)" placeholderTextColor={colors.textHint} value={notes} onChangeText={setNotes} />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TouchableOpacity style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center' }} onPress={resetForm}><Text style={{ color: colors.textSecondary, fontWeight: '700' }}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={{ flex: 2, backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAdd} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Add Loan</Text>}</TouchableOpacity>
            </View>
          </View>
        )}

        {loans.length === 0 && !showForm && <Text style={{ color: colors.textHint, textAlign: 'center', marginTop: spacing.xl }}>No loans tracked. Add your first one above.</Text>}

        {loans.map(loan => {
          const schedule = calculateAmortizationSchedule(loan)
          const summary = getLoanSummary(loan, schedule)
          const color = TYPE_COLORS[loan.loanType] || colors.primary
          return (
            <View key={loan.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full, backgroundColor: color + '22', alignSelf: 'flex-start', marginBottom: 4 }}><Text style={{ fontSize: 11, fontWeight: '700', color }}>{loan.loanType}</Text></View>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{loan.loanName}</Text>
                </View>
                <TouchableOpacity onPress={() => handleDelete(loan.id)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.lg, marginBottom: spacing.md }}>
                {[['Principal', formatCurrency(loan.principalAmount), colors.textPrimary],['Remaining', formatCurrency(summary.remainingBalance), colors.danger],['Next Due', summary.nextDueDate ?? 'Paid', colors.primary]].map(([label, val, col]) => (
                  <View key={label}><Text style={{ fontSize: 10, color: colors.textHint, marginBottom: 2 }}>{label}</Text><Text style={{ fontSize: font.sm, fontWeight: '700', color: col }}>{val}</Text></View>
                ))}
              </View>
              <View style={{ height: 6, backgroundColor: colors.borderSolid, borderRadius: 3, overflow: 'hidden', marginBottom: 4 }}>
                <View style={{ height: 6, backgroundColor: color, width: `${summary.progressPct}%`, borderRadius: 3 }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 12, color: colors.textHint }}>{summary.paidCount} of {summary.totalPeriods} payments</Text>
                <Text style={{ fontSize: 12, color: colors.textHint }}>{summary.progressPct}%</Text>
              </View>
              {summary.overdueCount > 0 && <View style={{ backgroundColor: colors.dangerLight, borderRadius: radius.sm, padding: 6, marginTop: spacing.sm }}><Text style={{ fontSize: 12, color: colors.danger, fontWeight: '600' }}>{summary.overdueCount} overdue payment{summary.overdueCount > 1 ? 's' : ''}</Text></View>}
              <TouchableOpacity style={{ backgroundColor: colors.primaryLight, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', marginTop: spacing.md }} onPress={() => setSelectedLoan(loan)}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: font.sm }}>View Amortization Schedule</Text>
              </TouchableOpacity>
            </View>
          )
        })}
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Amortization Modal */}
      <Modal visible={!!selectedLoan} animationType="slide" transparent onRequestClose={() => setSelectedLoan(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setSelectedLoan(null)} />
          {selectedLoan && (() => {
            const freshLoan = loans.find(l => l.id === selectedLoan.id) ?? selectedLoan
            const schedule = calculateAmortizationSchedule(freshLoan)
            const summary = getLoanSummary(freshLoan, schedule)
            const freshPaidSet = new Set((freshLoan.paidPeriods || []).map(p => p.periodNumber))
            const color = TYPE_COLORS[freshLoan.loanType] || colors.primary
            return (
              <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: '90%' }}>
                <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
                  <View>
                    <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.textPrimary }}>{freshLoan.loanName}</Text>
                    <Text style={{ fontSize: font.sm, color: colors.textHint }}>{freshLoan.loanType} · {formatCurrency(freshLoan.principalAmount)}</Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelectedLoan(null)}><Ionicons name="close" size={22} color={colors.textHint} /></TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
                  {[['Total Payable', formatCurrency(summary.totalPayable), colors.textPrimary],['Total Interest', formatCurrency(summary.totalInterest), colors.warning],['Remaining', formatCurrency(summary.remainingBalance), colors.danger]].map(([label, val, col]) => (
                    <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={{ fontSize: 10, color: colors.textHint, marginBottom: 2 }}>{label}</Text>
                      <Text style={{ fontSize: font.sm, fontWeight: '700', color: col }}>{val}</Text>
                    </View>
                  ))}
                </View>
                {freshLoan.loanType === '5-6' && schedule[0] && (
                  <View style={{ backgroundColor: colors.dangerLight, borderRadius: radius.sm, padding: spacing.sm, marginBottom: spacing.md }}>
                    <Text style={{ fontSize: font.sm, color: colors.danger }}>Collection per period: <Text style={{ fontWeight: '700' }}>{formatCurrency(schedule[0].paymentAmount)}</Text> ({freshLoan.paymentFrequency})</Text>
                  </View>
                )}
                <ScrollView showsVerticalScrollIndicator={false}>
                  {/* Header row */}
                  <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.borderSolid, marginBottom: 4 }}>
                    {['#','Date','Payment','Principal','Interest','Balance','Paid'].map((h, i) => (
                      <Text key={h} style={{ flex: i === 1 ? 2 : 1, fontSize: 10, fontWeight: '700', color: colors.textHint, textAlign: i > 1 ? 'right' : 'left' }}>{h}</Text>
                    ))}
                  </View>
                  {schedule.map(period => {
                    const isPaid = freshPaidSet.has(period.periodNumber)
                    return (
                      <View key={period.periodNumber} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderSolid, backgroundColor: isPaid ? colors.successLight : 'transparent' }}>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.textPrimary }}>{period.periodNumber}</Text>
                        <Text style={{ flex: 2, fontSize: 11, color: colors.textSecondary }}>{period.paymentDate}</Text>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.textPrimary, textAlign: 'right' }}>{formatCurrency(period.paymentAmount)}</Text>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.success, textAlign: 'right' }}>{formatCurrency(period.principalPortion)}</Text>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.warning, textAlign: 'right' }}>{formatCurrency(period.interestPortion)}</Text>
                        <Text style={{ flex: 1, fontSize: 11, color: colors.textPrimary, textAlign: 'right' }}>{formatCurrency(period.remainingBalance)}</Text>
                        <TouchableOpacity style={{ flex: 1, alignItems: 'flex-end' }} onPress={() => handleTogglePeriod(freshLoan, period)}>
                          <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: isPaid ? colors.success : colors.borderSolid, backgroundColor: isPaid ? colors.success : 'transparent', justifyContent: 'center', alignItems: 'center' }}>
                            {isPaid && <Ionicons name="checkmark" size={12} color="#fff" />}
                          </View>
                        </TouchableOpacity>
                      </View>
                    )
                  })}
                  <View style={{ height: 40 }} />
                </ScrollView>
              </View>
            )
          })()}
        </View>
      </Modal>
    </>
  )
}
