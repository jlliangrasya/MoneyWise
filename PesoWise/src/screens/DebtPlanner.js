import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getDebts, addDebt, deleteDebt } from '../firebase/debts'
import { calculateDebtPayoff, compareStrategies } from '../engine/debtPlanner'
import { formatCurrency } from '../utils/formatCurrency'
import { PAGE_VERSES } from '../utils/verses'
import { radius, spacing, font } from '../theme'

const DEBT_TYPES = ['Credit Card','Personal Loan','Home Loan','Car Loan','Other']

export default function DebtPlanner() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [debts, setDebts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [strategy, setStrategy] = useState('avalanche')
  const [extraPayment, setExtraPayment] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [showProgress, setShowProgress] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('Credit Card')
  const [balance, setBalance] = useState('')
  const [interestRate, setInterestRate] = useState('')
  const [minPayment, setMinPayment] = useState('')
  const [saving, setSaving] = useState(false)
  const verse = PAGE_VERSES.debtPlanner

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { setDebts(await getDebts(currentUser.uid)) } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const totalDebt = debts.reduce((s, d) => s + (d.balance || 0), 0)
  const totalMinPayments = debts.reduce((s, d) => s + (d.minPayment || 0), 0)
  const comparison = useMemo(() => compareStrategies(debts, Number(extraPayment) || 0), [debts, extraPayment])
  const currentResult = strategy === 'avalanche' ? comparison.avalanche : comparison.snowball
  const sortedDebts = useMemo(() => [...debts].sort((a, b) => strategy === 'avalanche' ? b.interestRate - a.interestRate : a.balance - b.balance), [debts, strategy])

  async function handleAdd() {
    if (!name || !balance) { toast.error('Enter name and balance'); return }
    setSaving(true)
    try {
      await addDebt(currentUser.uid, { name, type, balance: Number(balance), interestRate: Number(interestRate) || 0, minPayment: Number(minPayment) || 0, startDate: new Date().toISOString() })
      toast.success('Debt added'); setName(''); setBalance(''); setInterestRate(''); setMinPayment(''); setShowForm(false); loadData()
    } catch { toast.error('Failed to add') }
    setSaving(false)
  }
  async function handleDelete(id) {
    Alert.alert('Delete Debt', 'Delete this debt?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteDebt(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  const extraResult = Number(extraPayment) > 0 ? calculateDebtPayoff(debts, strategy, Number(extraPayment)) : null

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary }}>Debt Payoff Planner</Text>
          <TouchableOpacity onPress={() => setShowInfo(true)} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: colors.primary, fontWeight: '700' }}>?</Text></TouchableOpacity>
        </View>

        <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
          <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
        </View>

        {/* Summary */}
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
          {[['Total Debt', formatCurrency(totalDebt), colors.dangerLight, colors.danger],['Min Payments', formatCurrency(totalMinPayments)+'/mo', colors.primaryLight, colors.primary],['Payoff', currentResult.totalMonths+' months', colors.successLight, colors.success]].map(([label, val, bg, col]) => (
            <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
              <Text style={{ fontSize: 10, color: col, fontWeight: '500', marginBottom: 2 }}>{label}</Text>
              <Text style={{ fontSize: font.sm, fontWeight: '700', color: col }}>{val}</Text>
            </View>
          ))}
        </View>

        {/* Strategy Toggle */}
        <View style={{ flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, overflow: 'hidden', marginBottom: spacing.sm }}>
          {['avalanche','snowball'].map(s => (
            <TouchableOpacity key={s} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: strategy === s ? colors.primary : 'transparent' }} onPress={() => setStrategy(s)}>
              <Text style={{ fontWeight: '700', fontSize: font.sm, color: strategy === s ? '#fff' : colors.textSecondary }}>{s === 'avalanche' ? '❄️ Avalanche' : '⛄ Snowball'}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {comparison.avalancheSaves > 0 && <Text style={{ fontSize: 12, color: colors.success, textAlign: 'center', marginBottom: spacing.sm }}>Avalanche saves {formatCurrency(comparison.avalancheSaves)} vs Snowball</Text>}
        {comparison.snowballSaves > 0 && <Text style={{ fontSize: 12, color: colors.primary, textAlign: 'center', marginBottom: spacing.sm }}>Snowball saves {formatCurrency(comparison.snowballSaves)} vs Avalanche</Text>}
        {debts.length > 0 && <Text style={{ fontSize: 12, color: colors.textHint, textAlign: 'center', marginBottom: spacing.md }}>{strategy === 'avalanche' ? 'Sorted by highest interest rate — saves the most money.' : 'Sorted by smallest balance — quick wins for motivation.'}</Text>}

        {/* Extra Payment */}
        {debts.length > 0 && (
          <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>Extra Payment Impact</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 8, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Extra ₱/month" placeholderTextColor={colors.textHint} keyboardType="numeric" value={extraPayment} onChangeText={setExtraPayment} />
            </View>
            {extraResult && currentResult && (
              <Text style={{ fontSize: font.sm, color: colors.success, marginTop: spacing.sm, fontWeight: '600' }}>
                Saves {formatCurrency(currentResult.totalInterestPaid - extraResult.totalInterestPaid)} in interest · Payoff in {extraResult.totalMonths} months
              </Text>
            )}
          </View>
        )}

        {debts.length > 0 && (
          <TouchableOpacity style={{ backgroundColor: colors.primaryLight, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', marginBottom: spacing.lg }} onPress={() => setShowProgress(true)}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: font.sm }}>View Payoff Progress</Text>
          </TouchableOpacity>
        )}

        {/* Add Debt */}
        <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignSelf: 'flex-start', marginBottom: spacing.md }} onPress={() => setShowForm(!showForm)}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>+ Add debt</Text>
        </TouchableOpacity>
        {showForm && (
          <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>New Debt</Text>
            <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Debt name" placeholderTextColor={colors.textHint} value={name} onChangeText={setName} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
              {DEBT_TYPES.map(t => <TouchableOpacity key={t} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: type === t ? colors.primary : colors.borderSolid, backgroundColor: type === t ? colors.primary : 'transparent' }} onPress={() => setType(t)}><Text style={{ fontSize: 12, color: type === t ? '#fff' : colors.textSecondary }}>{t}</Text></TouchableOpacity>)}
            </ScrollView>
            {[['Balance','numeric',balance,setBalance],['Interest % APR','numeric',interestRate,setInterestRate],['Min payment/month','numeric',minPayment,setMinPayment]].map(([ph, kt, val, setter]) => (
              <TextInput key={ph} style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder={ph} placeholderTextColor={colors.textHint} keyboardType={kt} value={val} onChangeText={setter} />
            ))}
            <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAdd} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Add Debt</Text>}</TouchableOpacity>
          </View>
        )}

        {/* Debt list */}
        {sortedDebts.length === 0
          ? <Text style={{ color: colors.textHint, textAlign: 'center', marginTop: spacing.xl }}>No debts tracked. Add your first one above.</Text>
          : sortedDebts.map((d, i) => (
              <View key={d.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 }}>
                      <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{d.name}</Text>
                      {i === 0 && <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.warning }}><Text style={{ fontSize: 10, color: '#fff', fontWeight: '700' }}>Pay first</Text></View>}
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textHint }}>{d.type} · {d.interestRate}% APR · Min {formatCurrency(d.minPayment)}</Text>
                    {currentResult?.payoffDates?.[d.id] && <Text style={{ fontSize: 12, color: colors.primary, marginTop: 2 }}>Payoff in {currentResult.payoffDates[d.id]} months</Text>}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.danger }}>{formatCurrency(d.balance)}</Text>
                    <TouchableOpacity onPress={() => handleDelete(d.id)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
                  </View>
                </View>
              </View>
            ))
        }
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Info Modal */}
      <Modal visible={showInfo} animationType="slide" transparent onRequestClose={() => setShowInfo(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setShowInfo(false)} />
          <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: '80%' }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg }}>
              <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.textPrimary }}>How it Works</Text>
              <TouchableOpacity onPress={() => setShowInfo(false)}><Ionicons name="close" size={22} color={colors.textHint} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[['❄️ Avalanche Method','Pay minimums on all debts, then put every extra peso toward the highest interest rate first. Best for: Saving the most money overall.'],['⛄ Snowball Method','Pay minimums on all debts, then attack the smallest balance first. Best for: Motivation and quick wins.'],['Extra Payment Calculator','Enter any extra amount you can add monthly beyond minimums. See exactly how many months you save and how much interest you avoid.']].map(([title, desc]) => (
                <View key={title} style={{ marginBottom: spacing.lg }}>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.xs }}>{title}</Text>
                  <Text style={{ fontSize: font.sm, color: colors.textSecondary, lineHeight: 20 }}>{desc}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Progress Modal */}
      <Modal visible={showProgress} animationType="slide" transparent onRequestClose={() => setShowProgress(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setShowProgress(false)} />
          <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: '85%' }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg }}>
              <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.textPrimary }}>Payoff Progress</Text>
              <TouchableOpacity onPress={() => setShowProgress(false)}><Ionicons name="close" size={22} color={colors.textHint} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
                {[['Total Debt', formatCurrency(totalDebt), colors.danger],['Total Interest', formatCurrency(currentResult.totalInterestPaid), colors.warning],['Debt-Free In', currentResult.totalMonths+' mo', colors.success]].map(([label, val, col]) => (
                  <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={{ fontSize: 10, color: colors.textHint, marginBottom: 4 }}>{label}</Text>
                    <Text style={{ fontSize: font.base, fontWeight: '700', color: col }}>{val}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Payoff Order ({strategy})</Text>
              {sortedDebts.map((d, i) => {
                const payoffMonth = currentResult?.payoffDates?.[d.id] || currentResult.totalMonths
                const pctOfTotal = totalDebt > 0 ? (d.balance / totalDebt) * 100 : 0
                return (
                  <View key={d.id} style={{ marginBottom: spacing.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6 }}>
                      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: i === 0 ? colors.warning : colors.primary, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{i+1}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{d.name}</Text>
                        <Text style={{ fontSize: 12, color: colors.textHint }}>{formatCurrency(d.balance)} · {d.interestRate}% · Min {formatCurrency(d.minPayment)}</Text>
                      </View>
                      <Text style={{ fontSize: font.sm, color: colors.primary, fontWeight: '600' }}>{payoffMonth} mo</Text>
                    </View>
                    <View style={{ height: 6, backgroundColor: colors.borderSolid, borderRadius: 3, overflow: 'hidden' }}>
                      <View style={{ height: 6, backgroundColor: i === 0 ? colors.warning : colors.primary, width: `${pctOfTotal}%`, borderRadius: 3 }} />
                    </View>
                  </View>
                )
              })}
              {comparison.avalanche.totalMonths !== comparison.snowball.totalMonths && (
                <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>Strategy Comparison</Text>
                  {[['Avalanche', comparison.avalanche],['Snowball', comparison.snowball]].map(([label, res]) => (
                    <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>{label}</Text>
                      <Text style={{ fontSize: font.sm, color: colors.textPrimary, fontWeight: '600' }}>{res.totalMonths} months · {formatCurrency(res.totalInterestPaid)} interest</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}
