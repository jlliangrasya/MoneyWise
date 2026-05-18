import { useState } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { useTheme } from '../contexts/ThemeContext'
import { updateUserSettings, getUserSettings, createUserSettings } from '../firebase/settings'
import { addBudget } from '../firebase/budgets'
import { addBill } from '../firebase/bills'
import { DEFAULT_BANKS, EXPENSE_CATEGORIES, BILL_FREQUENCIES } from '../utils/categories'
import { radius, spacing, font } from '../theme'

const BANK_COLORS = { 'Cash':'#6D4C41','BDO Unibank':'#003087','BPI':'#c0392b','Metrobank':'#b8860b','UnionBank':'#e67e22','Landbank':'#27ae60','EastWest':'#1565C0','Security Bank':'#d4a017','PNB':'#C62828','Maya':'#00b894','GoTyme':'#e84393','UNO Digital Bank':'#6c3483','GCash':'#1e88e5','Maribank':'#E65100' }
function getColor(n) { return BANK_COLORS[n] || '#4A7C6F' }

export default function Onboarding() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [banks, setBanks] = useState(DEFAULT_BANKS.map(name => ({ name, selected: false, openingBalance: 0, color: getColor(name) })))
  const [customBankName, setCustomBankName] = useState('')
  const [showAddBank, setShowAddBank] = useState(false)
  const [budgetLimits, setBudgetLimits] = useState(Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c, ''])))
  const [billsList, setBillsList] = useState([])
  const [saving, setSaving] = useState(false)

  const toggleBank = (i) => setBanks(prev => prev.map((b, j) => j === i ? { ...b, selected: !b.selected } : b))
  const updateBalance = (i, v) => setBanks(prev => prev.map((b, j) => j === i ? { ...b, openingBalance: Number(v) || 0 } : b))
  function addCustomBank() { if (!customBankName.trim()) return; setBanks(prev => [...prev, { name: customBankName.trim(), selected: true, openingBalance: 0, color: getColor(customBankName) }]); setCustomBankName(''); setShowAddBank(false) }
  function addNewBill() { setBillsList(prev => [...prev, { name:'', amount:'', dueDay:'', frequency:'Monthly', bank:'' }]) }
  const updateBill = (i, f, v) => setBillsList(prev => prev.map((b, j) => j === i ? { ...b, [f]: v } : b))
  const removeBill = (i) => setBillsList(prev => prev.filter((_, j) => j !== i))

  async function handleComplete() {
    setSaving(true)
    try {
      const selectedBanks = banks.filter(b => b.selected).map(b => ({ name: b.name, openingBalance: b.openingBalance, color: b.color }))
      const settings = await getUserSettings(currentUser.uid)
      if (!settings) { await createUserSettings(currentUser.uid, currentUser.email || '', { banks: selectedBanks, onboardingCompleted: true, pinSetupCompleted: true }) }
      else { await updateUserSettings(currentUser.uid, { banks: selectedBanks, onboardingCompleted: true }) }
      for (const [cat, lim] of Object.entries(budgetLimits)) { if (lim && Number(lim) > 0) await addBudget(currentUser.uid, { category: cat, monthlyLimit: Number(lim) }) }
      const bankNames = selectedBanks.map(b => b.name)
      for (const bill of billsList) { if (bill.name && bill.amount) await addBill(currentUser.uid, { name: bill.name, amount: Number(bill.amount), dueDay: Number(bill.dueDay) || 1, frequency: bill.frequency, bank: bill.bank || bankNames[0] || '', category: 'Bills & Utilities' }) }
      toast.success('Setup complete!')
      router.replace('/(tabs)')
    } catch (err) { toast.error('Failed to save. Try again.') }
    setSaving(false)
  }

  const selectedBankNames = banks.filter(b => b.selected).map(b => b.name)
  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg, paddingTop: 60 },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
    stepLabel: { fontSize: font.sm, color: colors.textHint, fontWeight: '500' },
    progressRow: { flexDirection: 'row', gap: 6, marginBottom: spacing.xl },
    progressSeg: { flex: 1, height: 4, borderRadius: 2 },
    title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.xs },
    subtitle: { fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.lg },
    bankItem: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, backgroundColor: colors.surfaceSolid, marginBottom: spacing.xs, gap: spacing.sm },
    bankDot: { width: 10, height: 10, borderRadius: 5 },
    bankItemName: { flex: 1, fontSize: font.sm, fontWeight: '500', color: colors.textPrimary },
    balanceInput: { width: 90, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: font.sm, textAlign: 'right', color: colors.textPrimary, borderColor: colors.primary },
    checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: colors.borderSolid, justifyContent: 'center', alignItems: 'center' },
    addBankRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    inp: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.surfaceSolid },
    smBtn: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.md, justifyContent: 'center', backgroundColor: colors.primary },
    addCustom: { fontSize: font.sm, fontWeight: '600', marginTop: spacing.md, color: colors.primary },
    catRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.sm },
    catLabel: { flex: 1, fontSize: font.sm, color: colors.textPrimary },
    catInput: { width: 100, textAlign: 'right', borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: font.sm, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.surfaceSolid },
    billCard: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, backgroundColor: colors.surfaceSolid, padding: spacing.md, marginBottom: spacing.md },
    billRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
    chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: colors.borderSolid, marginRight: spacing.xs },
    footer: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.md },
    footerBtn: { flex: 1, paddingVertical: 14, borderRadius: radius.md, alignItems: 'center' },
    footerBtnText: { fontSize: font.base, fontWeight: '700' },
  })

  return (
    <View style={s.container}>
      <View style={s.headerRow}>
        <Text style={s.stepLabel}>Step {step} of 3</Text>
        {step < 3 && <TouchableOpacity onPress={() => setStep(step + 1)}><Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.primary }}>Skip</Text></TouchableOpacity>}
      </View>
      <View style={s.progressRow}>
        {[1,2,3].map(n => <View key={n} style={[s.progressSeg, { backgroundColor: n <= step ? colors.primary : colors.borderSolid }]} />)}
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {step === 1 && <>
          <Text style={s.title}>Select your bank accounts</Text>
          <Text style={s.subtitle}>Pick your banks and enter your current balance</Text>
          {banks.map((bank, i) => (
            <TouchableOpacity key={bank.name} style={[s.bankItem, bank.selected && { borderColor: colors.primary, backgroundColor: colors.primaryLight }]} onPress={() => toggleBank(i)} activeOpacity={0.8}>
              <View style={[s.bankDot, { backgroundColor: bank.color }]} />
              <Text style={s.bankItemName}>{bank.name}</Text>
              {bank.selected && <TextInput style={s.balanceInput} placeholder="Balance" placeholderTextColor={colors.textHint} keyboardType="numeric" value={bank.openingBalance > 0 ? String(bank.openingBalance) : ''} onChangeText={v => updateBalance(i, v)} />}
              <View style={[s.checkbox, bank.selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                {bank.selected && <Ionicons name="checkmark" size={12} color="#fff" />}
              </View>
            </TouchableOpacity>
          ))}
          {showAddBank
            ? <View style={s.addBankRow}>
                <TextInput style={[s.inp, { flex: 1 }]} placeholder="Bank name" placeholderTextColor={colors.textHint} value={customBankName} onChangeText={setCustomBankName} />
                <TouchableOpacity style={s.smBtn} onPress={addCustomBank}><Text style={{ color: '#fff', fontWeight: '700' }}>Add</Text></TouchableOpacity>
              </View>
            : <TouchableOpacity onPress={() => setShowAddBank(true)}><Text style={s.addCustom}>+ Add custom bank</Text></TouchableOpacity>
          }
        </>}

        {step === 2 && <>
          <Text style={s.title}>Set monthly budget per category</Text>
          <Text style={s.subtitle}>How much to spend each month? (skip to leave unlimited)</Text>
          {EXPENSE_CATEGORIES.map(cat => (
            <View key={cat} style={s.catRow}>
              <Text style={s.catLabel}>{cat}</Text>
              <TextInput style={s.catInput} placeholder="₱0" placeholderTextColor={colors.textHint} keyboardType="numeric" value={budgetLimits[cat]} onChangeText={v => setBudgetLimits(prev => ({ ...prev, [cat]: v }))} />
            </View>
          ))}
        </>}

        {step === 3 && <>
          <Text style={s.title}>Add your regular bills</Text>
          <Text style={s.subtitle}>Track recurring payments so you never miss a due date</Text>
          {billsList.map((bill, i) => (
            <View key={i} style={s.billCard}>
              <TextInput style={[s.inp, { marginBottom: spacing.sm }]} placeholder="Bill name (e.g. Meralco)" placeholderTextColor={colors.textHint} value={bill.name} onChangeText={v => updateBill(i, 'name', v)} />
              <View style={s.billRow}>
                <TextInput style={[s.inp, { flex: 1 }]} placeholder="Amount" placeholderTextColor={colors.textHint} keyboardType="numeric" value={bill.amount} onChangeText={v => updateBill(i, 'amount', v)} />
                <TextInput style={[s.inp, { width: 80 }]} placeholder="Due day" placeholderTextColor={colors.textHint} keyboardType="numeric" value={bill.dueDay} onChangeText={v => updateBill(i, 'dueDay', v)} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.xs }}>
                {BILL_FREQUENCIES.map(f => (
                  <TouchableOpacity key={f} style={[s.chip, bill.frequency === f && { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => updateBill(i, 'frequency', f)}>
                    <Text style={{ fontSize: 12, fontWeight: '500', color: bill.frequency === f ? '#fff' : colors.textSecondary }}>{f}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {selectedBankNames.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {selectedBankNames.map(b => (
                    <TouchableOpacity key={b} style={[s.chip, bill.bank === b && { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => updateBill(i, 'bank', b)}>
                      <Text style={{ fontSize: 12, fontWeight: '500', color: bill.bank === b ? '#fff' : colors.textSecondary }}>{b}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
              <TouchableOpacity onPress={() => removeBill(i)} style={{ marginTop: spacing.sm }}>
                <Text style={{ color: colors.danger, fontSize: font.sm }}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity onPress={addNewBill}><Text style={[s.addCustom, { marginBottom: spacing.md }]}>+ Add bill</Text></TouchableOpacity>
        </>}
        <View style={{ height: 40 }} />
      </ScrollView>

      <View style={s.footer}>
        {step > 1 && <TouchableOpacity style={[s.footerBtn, { borderWidth: 1, borderColor: colors.borderSolid }]} onPress={() => setStep(step - 1)}><Text style={[s.footerBtnText, { color: colors.textSecondary }]}>Back</Text></TouchableOpacity>}
        {step < 3
          ? <TouchableOpacity style={[s.footerBtn, { backgroundColor: colors.primary }]} onPress={() => setStep(step + 1)}><Text style={[s.footerBtnText, { color: '#fff' }]}>Next</Text></TouchableOpacity>
          : <TouchableOpacity style={[s.footerBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]} onPress={handleComplete} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={[s.footerBtnText, { color: '#fff' }]}>Complete Setup</Text>}</TouchableOpacity>
        }
      </View>
    </View>
  )
}
