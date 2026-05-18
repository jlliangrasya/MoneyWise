import { useState, useEffect } from 'react'
import {
  Modal, View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, KeyboardAvoidingView, Platform, Alert,
} from 'react-native'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { addTransaction } from '../firebase/transactions'
import { addTransfer } from '../firebase/transfers'
import { getUserSettings } from '../firebase/settings'
import { getSavingsGoals } from '../firebase/savingsGoals'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from '../utils/categories'
import { radius, spacing, font } from '../theme'

const TABS = ['expense', 'income', 'transfer', 'bill']

export default function QuickAdd({ visible, onClose, banks = [], onSaved }) {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()

  const [activeTab, setActiveTab] = useState('expense')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [bank, setBank] = useState(banks[0]?.name || '')
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [fromBank, setFromBank] = useState('')
  const [toBank, setToBank] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [customIncomeCategories, setCustomIncomeCategories] = useState([])
  const [customExpenseCategories, setCustomExpenseCategories] = useState([])

  const bankNames = (banks || []).map(b => b.name)
  const allExpenseCategories = [...EXPENSE_CATEGORIES, ...customExpenseCategories]
  const allIncomeCategories = [...INCOME_CATEGORIES, ...customIncomeCategories]

  useEffect(() => {
    if (!currentUser || !visible) return
    getUserSettings(currentUser.uid).then(s => {
      if (s?.customIncomeCategories?.length) setCustomIncomeCategories(s.customIncomeCategories)
      if (s?.customExpenseCategories?.length) setCustomExpenseCategories(s.customExpenseCategories)
    }).catch(() => {})
  }, [currentUser, visible])

  function reset() {
    setAmount(''); setDescription(''); setCategory('')
    setNote(''); setSaving(false)
    setBank(banks[0]?.name || '')
    setFromBank(''); setToBank('')
    setPaymentMethod('Cash')
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleSave() {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      Alert.alert('Invalid amount', 'Please enter a valid amount.')
      return
    }
    if (activeTab !== 'transfer' && !category) {
      Alert.alert('Missing category', 'Please select a category.')
      return
    }
    if (activeTab === 'transfer' && (!fromBank || !toBank)) {
      Alert.alert('Missing accounts', 'Select from and to accounts.')
      return
    }

    setSaving(true)
    try {
      if (activeTab === 'transfer') {
        await addTransfer(currentUser.uid, {
          amount: Number(amount),
          fromBank,
          toBank,
          note,
          date: new Date().toISOString().split('T')[0],
        })
      } else {
        await addTransaction(currentUser.uid, {
          amount: Number(amount),
          category,
          description,
          bank: bank || 'Cash',
          paymentMethod,
          note,
          type: activeTab === 'income' ? 'income' : 'expense',
          isIncome: activeTab === 'income',
          date: new Date().toISOString().split('T')[0],
        })
      }
      toast.success('Transaction saved!')
      reset()
      onSaved?.()
    } catch (err) {
      toast.error('Failed to save. Try again.')
    }
    setSaving(false)
  }

  const s = styles(colors)
  const categories = activeTab === 'income' ? allIncomeCategories : allExpenseCategories

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View style={s.overlay}>
        <TouchableOpacity style={s.backdrop} onPress={handleClose} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.sheetTitle}>Quick Add</Text>

          {/* Tabs */}
          <View style={[s.tabs, { borderColor: colors.borderSolid }]}>
            {TABS.map(t => (
              <TouchableOpacity
                key={t}
                style={[s.tab, activeTab === t && { backgroundColor: colors.primary }]}
                onPress={() => { setActiveTab(t); setCategory('') }}
              >
                <Text style={[s.tabText, { color: activeTab === t ? '#fff' : colors.textSecondary }]}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView style={s.form} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Amount */}
            <Text style={s.label}>Amount (₱)</Text>
            <TextInput
              style={s.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={colors.textHint}
            />

            {activeTab !== 'transfer' && (
              <>
                {/* Category */}
                <Text style={s.label}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll}>
                  {categories.map(c => (
                    <TouchableOpacity
                      key={c}
                      style={[s.catChip, category === c && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                      onPress={() => setCategory(c)}
                    >
                      <Text style={[s.catChipText, { color: category === c ? '#fff' : colors.textSecondary }]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Description */}
                <Text style={s.label}>Description (optional)</Text>
                <TextInput
                  style={s.input}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="What was this for?"
                  placeholderTextColor={colors.textHint}
                />

                {/* Account */}
                <Text style={s.label}>Account</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll}>
                  {bankNames.map(b => (
                    <TouchableOpacity
                      key={b}
                      style={[s.catChip, bank === b && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                      onPress={() => setBank(b)}
                    >
                      <Text style={[s.catChipText, { color: bank === b ? '#fff' : colors.textSecondary }]}>{b}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            {activeTab === 'transfer' && (
              <>
                <Text style={s.label}>From Account</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll}>
                  {bankNames.map(b => (
                    <TouchableOpacity key={b} style={[s.catChip, fromBank === b && { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => setFromBank(b)}>
                      <Text style={[s.catChipText, { color: fromBank === b ? '#fff' : colors.textSecondary }]}>{b}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={s.label}>To Account</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll}>
                  {bankNames.map(b => (
                    <TouchableOpacity key={b} style={[s.catChip, toBank === b && { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={() => setToBank(b)}>
                      <Text style={[s.catChipText, { color: toBank === b ? '#fff' : colors.textSecondary }]}>{b}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            {/* Note */}
            <Text style={s.label}>Note (optional)</Text>
            <TextInput
              style={s.input}
              value={note}
              onChangeText={setNote}
              placeholder="Additional notes"
              placeholderTextColor={colors.textHint}
            />

            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={s.saveBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
            </TouchableOpacity>

            <View style={{ height: 40 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

const styles = (colors) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.surfaceSolid,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '90%',
    paddingTop: spacing.md,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.borderSolid,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: font.md, fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center', marginBottom: spacing.lg,
  },
  tabs: {
    flexDirection: 'row', marginHorizontal: spacing.lg,
    borderRadius: radius.md, borderWidth: 1,
    overflow: 'hidden', marginBottom: spacing.lg,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center' },
  tabText: { fontSize: font.sm, fontWeight: '600' },
  form: { paddingHorizontal: spacing.lg },
  label: { fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.md },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1, borderColor: colors.borderSolid,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
    fontSize: font.base, color: colors.textPrimary,
  },
  catScroll: { marginBottom: 4 },
  catChip: {
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.full, borderWidth: 1,
    borderColor: colors.borderSolid, marginRight: spacing.sm,
  },
  catChipText: { fontSize: font.sm, fontWeight: '500' },
  saveBtn: {
    marginTop: spacing.xl, borderRadius: radius.md,
    paddingVertical: 15, alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontSize: font.base, fontWeight: '700' },
})
