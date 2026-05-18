import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, ActivityIndicator, RefreshControl,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getUserSettings, updateUserSettings } from '../firebase/settings'
import { getTransactions } from '../firebase/transactions'
import { getTransfers } from '../firebase/transfers'
import { calculateAllBankBalances } from '../engine/bankBalance'
import { formatCurrency } from '../utils/formatCurrency'
import { DEFAULT_BANKS } from '../utils/categories'
import { radius, spacing, font } from '../theme'

export default function Banks() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()

  const [settings, setSettings] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [transfers, setTransfers] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newBankName, setNewBankName] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadAll() }, [currentUser])

  async function loadAll() {
    if (!currentUser) return
    setLoading(true)
    try {
      const [s, txns, xfers] = await Promise.all([
        getUserSettings(currentUser.uid),
        getTransactions(currentUser.uid),
        getTransfers(currentUser.uid),
      ])
      setSettings(s)
      setTransactions(txns)
      setTransfers(xfers)
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  async function handleRefresh() {
    setRefreshing(true)
    await loadAll()
    setRefreshing(false)
  }

  const banks = settings?.banks || []

  const bankBalances = useMemo(
    () => calculateAllBankBalances(banks, transactions, transfers),
    [banks, transactions, transfers]
  )

  const totalBalance = bankBalances.reduce((s, b) => s + b.balance, 0)
  const lowThreshold = settings?.lowBalanceAlert || 1000

  async function handleAddBank(bankName) {
    if (!bankName.trim()) {
      toast.error('Enter a bank name')
      return
    }
    if (banks.some(b => b.name === bankName.trim())) {
      toast.error('Bank already added')
      return
    }
    setSaving(true)
    try {
      const updatedBanks = [...banks, { name: bankName.trim() }]
      await updateUserSettings(currentUser.uid, { banks: updatedBanks })
      setSettings(prev => ({ ...prev, banks: updatedBanks }))
      toast.success(`${bankName} added`)
      setNewBankName('')
      setAddModalOpen(false)
    } catch {
      toast.error('Failed to add bank')
    }
    setSaving(false)
  }

  async function handleRemoveBank(bankName) {
    Alert.alert('Remove Account', `Remove ${bankName}? This won't delete transaction history.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          try {
            const updatedBanks = banks.filter(b => b.name !== bankName)
            await updateUserSettings(currentUser.uid, { banks: updatedBanks })
            setSettings(prev => ({ ...prev, banks: updatedBanks }))
            toast.success('Account removed')
          } catch {
            toast.error('Failed to remove')
          }
        },
      },
    ])
  }

  const s = styles(colors)

  if (loading) {
    return <View style={s.loader}><ActivityIndicator size="large" color={colors.primary} /></View>
  }

  return (
    <>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
      >
        <View style={s.header}>
          <View>
            <Text style={s.title}>Bank Accounts</Text>
            <Text style={[s.totalBalance, { color: colors.primary }]}>{formatCurrency(totalBalance)}</Text>
            <Text style={[s.totalLabel, { color: colors.textHint }]}>Total Balance</Text>
          </View>
          <TouchableOpacity style={[s.addBtn, { backgroundColor: colors.primary }]} onPress={() => setAddModalOpen(true)}>
            <Text style={s.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {bankBalances.length === 0 ? (
          <View style={s.empty}>
            <Text style={[s.emptyText, { color: colors.textHint }]}>No accounts yet. Tap "+ Add" to add one.</Text>
          </View>
        ) : (
          bankBalances.map((b, i) => {
            const isLow = b.balance < lowThreshold && b.balance >= 0
            const isNeg = b.balance < 0
            const balColor = isNeg ? colors.danger : isLow ? colors.warning : colors.textPrimary
            return (
              <View key={i} style={[s.bankCard, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
                <View style={[s.bankIcon, { backgroundColor: colors.primaryLight }]}>
                  <Ionicons name="card-outline" size={24} color={colors.primary} />
                </View>
                <View style={s.bankInfo}>
                  <Text style={[s.bankName, { color: colors.textPrimary }]}>{b.name}</Text>
                  {isLow && !isNeg && <Text style={[s.lowAlert, { color: colors.warning }]}>Low balance</Text>}
                </View>
                <View style={s.bankRight}>
                  <Text style={[s.bankBalance, { color: balColor }]}>{formatCurrency(b.balance)}</Text>
                  <TouchableOpacity onPress={() => handleRemoveBank(b.name)} style={s.removeBtn}>
                    <Ionicons name="trash-outline" size={14} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            )
          })
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={addModalOpen} animationType="slide" transparent onRequestClose={() => setAddModalOpen(false)}>
        <View style={s.overlay}>
          <TouchableOpacity style={s.backdrop} onPress={() => setAddModalOpen(false)} />
          <View style={[s.sheet, { backgroundColor: colors.surfaceSolid }]}>
            <View style={s.handle} />
            <Text style={[s.sheetTitle, { color: colors.textPrimary }]}>Add Account</Text>

            <Text style={[s.inputLabel, { color: colors.textSecondary }]}>Bank / Wallet</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {DEFAULT_BANKS.filter(n => !banks.some(b => b.name === n)).map(n => (
                <TouchableOpacity
                  key={n}
                  style={[s.catChip, newBankName === n && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  onPress={() => setNewBankName(n)}
                >
                  <Text style={[s.catChipText, { color: newBankName === n ? '#fff' : colors.textSecondary }]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[s.inputLabel, { color: colors.textSecondary }]}>Or enter custom name</Text>
            <TextInput
              style={[s.modalInput, { backgroundColor: colors.background, borderColor: colors.borderSolid, color: colors.textPrimary }]}
              value={newBankName}
              onChangeText={setNewBankName}
              placeholder="e.g. RCBC, Seabank"
              placeholderTextColor={colors.textHint}
            />

            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={() => handleAddBank(newBankName)}
              disabled={saving}
            >
              <Text style={s.saveBtnText}>{saving ? 'Adding...' : 'Add Account'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: 60 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.xl },
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  totalBalance: { fontSize: font.xxl, fontWeight: '800' },
  totalLabel: { fontSize: font.sm },
  addBtn: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: radius.md },
  addBtnText: { color: '#fff', fontSize: font.sm, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: font.base, textAlign: 'center' },
  bankCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    borderRadius: radius.lg, padding: spacing.lg,
    marginBottom: spacing.md, borderWidth: StyleSheet.hairlineWidth,
  },
  bankIcon: { width: 48, height: 48, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
  bankInfo: { flex: 1 },
  bankName: { fontSize: font.base, fontWeight: '600' },
  lowAlert: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  bankRight: { alignItems: 'flex-end', gap: 4 },
  bankBalance: { fontSize: font.md, fontWeight: '700' },
  removeBtn: { padding: 4 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg },
  sheetTitle: { fontSize: font.md, fontWeight: '700', marginBottom: spacing.lg },
  inputLabel: { fontSize: font.sm, fontWeight: '600', marginBottom: spacing.xs },
  catChip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: colors.borderSolid, marginRight: spacing.sm },
  catChipText: { fontSize: font.sm, fontWeight: '500' },
  modalInput: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: font.base, marginBottom: spacing.lg },
  saveBtn: { borderRadius: radius.md, paddingVertical: 15, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: font.base, fontWeight: '700' },
})
