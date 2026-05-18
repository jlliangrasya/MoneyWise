import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getChallenges, addChallenge, updateChallenge, deleteChallenge } from '../firebase/challenges'
import { getTransactions } from '../firebase/transactions'
import { getBudgets } from '../firebase/budgets'
import { evaluateChallenge } from '../engine/challengeProgress'
import { CHALLENGE_PRESETS } from '../utils/challengePresets'
import { EXPENSE_CATEGORIES } from '../utils/categories'
import { radius, spacing, font } from '../theme'

const TYPE_LABELS = { 'no-spend':'No-Spend','save-amount':'Save Amount','streak':'Streak','under-budget':'Under Budget','custom':'Custom' }
function addDaysStr(date, days) { const d = new Date(date); d.setDate(d.getDate() + days); return d.toISOString().split('T')[0] }

export default function Challenges() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [challenges, setChallenges] = useState([])
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState('active')
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customType, setCustomType] = useState('save-amount')
  const [customTarget, setCustomTarget] = useState('')
  const [customDuration, setCustomDuration] = useState('7')
  const [customCategory, setCustomCategory] = useState('')
  const [customReward, setCustomReward] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingPreset, setPendingPreset] = useState(null)
  const [modalDuration, setModalDuration] = useState('')
  const [modalAmount, setModalAmount] = useState('')

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try {
      const [ch, txns, bdg] = await Promise.all([getChallenges(currentUser.uid), getTransactions(currentUser.uid), getBudgets(currentUser.uid)])
      const updates = []
      for (const c of ch) {
        if (c.status !== 'active') continue
        const result = evaluateChallenge(c, txns, bdg)
        if (result.isComplete) updates.push(updateChallenge(c.id, { status: 'completed' }))
        else if (result.isFailed) updates.push(updateChallenge(c.id, { status: 'failed' }))
      }
      if (updates.length) { await Promise.all(updates); const refreshed = await getChallenges(currentUser.uid); setChallenges(refreshed) }
      else setChallenges(ch)
      setTransactions(txns); setBudgets(bdg)
    } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  function openActivationModal(preset) { setPendingPreset(preset); setModalDuration(String(preset.durationDays)); setModalAmount(preset.targetAmount > 0 ? String(preset.targetAmount) : '') }
  function closeActivationModal() { setPendingPreset(null); setModalDuration(''); setModalAmount('') }

  async function handleConfirmStart() {
    if (!pendingPreset) return
    setSaving(true)
    const today = new Date().toISOString().split('T')[0]
    const duration = Math.max(1, Number(modalDuration) || pendingPreset.durationDays)
    const amount = Number(modalAmount) || pendingPreset.targetAmount || 0
    try {
      await addChallenge(currentUser.uid, { ...pendingPreset, targetAmount: amount, durationDays: duration, startDate: today, endDate: addDaysStr(today, duration - 1), status: 'active' })
      toast.success('Challenge started!'); closeActivationModal(); loadData()
    } catch { toast.error('Failed to start challenge') }
    setSaving(false)
  }

  async function handleAddCustom() {
    if (!customName) { toast.error('Enter a challenge name'); return }
    setSaving(true)
    const today = new Date().toISOString().split('T')[0]
    const duration = Math.max(1, Number(customDuration) || 7)
    try {
      await addChallenge(currentUser.uid, { name: customName, type: customType, targetAmount: Number(customTarget) || 0, durationDays: duration, description: '', startDate: today, endDate: addDaysStr(today, duration - 1), status: 'active', targetCategory: customCategory || null, rewardNote: customReward || null, emoji: '🎯' })
      toast.success('Challenge added!'); setCustomName(''); setCustomType('save-amount'); setCustomTarget(''); setCustomDuration('7'); setCustomCategory(''); setCustomReward(''); setShowCustomForm(false); loadData()
    } catch { toast.error('Failed to add challenge') }
    setSaving(false)
  }

  async function handleDelete(id) {
    Alert.alert('Delete Challenge', 'Delete this challenge?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteChallenge(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  const activeChallenges = challenges.filter(c => c.status === 'active')
  const historyChallenges = challenges.filter(c => c.status === 'completed' || c.status === 'failed')
  const activeIds = new Set(activeChallenges.map(c => c.id))

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Challenges</Text>

        {/* Tabs */}
        <View style={{ flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, overflow: 'hidden', marginBottom: spacing.lg }}>
          {['active','explore','history'].map(tab => (
            <TouchableOpacity key={tab} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: activeTab === tab ? colors.primary : 'transparent' }} onPress={() => setActiveTab(tab)}>
              <Text style={{ fontWeight: '700', fontSize: font.sm, color: activeTab === tab ? '#fff' : colors.textSecondary }}>{tab.charAt(0).toUpperCase()+tab.slice(1)}{tab === 'active' && activeChallenges.length > 0 ? ` (${activeChallenges.length})` : ''}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Active Tab */}
        {activeTab === 'active' && <>
          {activeChallenges.length === 0
            ? <View style={{ alignItems: 'center', paddingTop: spacing.xl }}><Text style={{ fontSize: 40, marginBottom: spacing.md }}>🏆</Text><Text style={{ color: colors.textHint, textAlign: 'center' }}>No active challenges. Explore presets or create a custom one!</Text></View>
            : activeChallenges.map(c => {
                const result = evaluateChallenge(c, transactions, budgets)
                const barColor = result.progressPct >= 100 ? colors.success : result.progressPct >= 50 ? colors.primary : colors.warning
                return (
                  <View key={c.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm }}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 }}>
                          <Text style={{ fontSize: font.lg }}>{c.emoji || '🎯'}</Text>
                          <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.primaryLight }}><Text style={{ fontSize: 10, color: colors.primary, fontWeight: '700' }}>{TYPE_LABELS[c.type] || c.type}</Text></View>
                        </View>
                        <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{c.name}</Text>
                        {c.description && <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>{c.description}</Text>}
                      </View>
                      <TouchableOpacity onPress={() => handleDelete(c.id)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
                    </View>
                    <View style={{ height: 8, backgroundColor: colors.borderSolid, borderRadius: 4, overflow: 'hidden', marginBottom: spacing.xs }}>
                      <View style={{ height: 8, backgroundColor: barColor, width: `${Math.min(result.progressPct, 100)}%`, borderRadius: 4 }} />
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: font.sm, fontWeight: '600', color: barColor }}>{result.statusText}</Text>
                      <Text style={{ fontSize: 12, color: colors.textHint }}>{result.progressPct}%</Text>
                    </View>
                    {result.detail && <Text style={{ fontSize: 12, color: colors.danger, marginTop: 4 }}>{result.detail}</Text>}
                    {c.rewardNote && <Text style={{ fontSize: 12, color: colors.success, marginTop: 4 }}>🎁 {c.rewardNote}</Text>}
                  </View>
                )
              })
          }
          {/* Custom form */}
          <TouchableOpacity style={{ backgroundColor: colors.primaryLight, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', marginTop: spacing.sm }} onPress={() => setShowCustomForm(!showCustomForm)}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: font.sm }}>+ Create Custom Challenge</Text>
          </TouchableOpacity>
          {showCustomForm && (
            <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginTop: spacing.md }}>
              <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Custom Challenge</Text>
              {[['Name','default',customName,setCustomName],['Target amount (optional)','numeric',customTarget,setCustomTarget],['Duration (days)','numeric',customDuration,setCustomDuration],['Reward note (optional)','default',customReward,setCustomReward]].map(([ph, kt, val, setter]) => (
                <TextInput key={ph} style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder={ph} placeholderTextColor={colors.textHint} keyboardType={kt} value={val} onChangeText={setter} />
              ))}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <TouchableOpacity key={k} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: customType === k ? colors.primary : colors.borderSolid, backgroundColor: customType === k ? colors.primary : 'transparent' }} onPress={() => setCustomType(k)}><Text style={{ fontSize: 12, color: customType === k ? '#fff' : colors.textSecondary }}>{v}</Text></TouchableOpacity>)}
              </ScrollView>
              <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAddCustom} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Start Challenge</Text>}</TouchableOpacity>
            </View>
          )}
        </>}

        {/* Explore Tab */}
        {activeTab === 'explore' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            {CHALLENGE_PRESETS.map(p => {
              const isActive = activeChallenges.some(c => c.id === p.id || c.name === p.name)
              return (
                <View key={p.id} style={{ width: '47%', backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.md }}>
                  <Text style={{ fontSize: 28, marginBottom: spacing.xs }}>{p.emoji}</Text>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 }}>{p.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 16 }}>{p.description}</Text>
                  <Text style={{ fontSize: 11, color: colors.textHint, marginBottom: spacing.sm }}>{p.durationDays} days</Text>
                  <TouchableOpacity style={{ backgroundColor: isActive ? colors.borderSolid : colors.primary, paddingVertical: 8, borderRadius: radius.md, alignItems: 'center' }} onPress={() => !isActive && openActivationModal(p)} disabled={isActive}>
                    <Text style={{ color: isActive ? colors.textHint : '#fff', fontWeight: '700', fontSize: font.sm }}>{isActive ? 'In Progress' : 'Start'}</Text>
                  </TouchableOpacity>
                </View>
              )
            })}
          </View>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          historyChallenges.length === 0
            ? <View style={{ alignItems: 'center', paddingTop: spacing.xl }}><Text style={{ color: colors.textHint }}>No completed or failed challenges yet.</Text></View>
            : historyChallenges.map(c => (
                <View key={c.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 }}>
                        <Text style={{ fontSize: font.lg }}>{c.emoji || '🎯'}</Text>
                        <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full, backgroundColor: c.status === 'completed' ? colors.successLight : colors.dangerLight }}><Text style={{ fontSize: 10, fontWeight: '700', color: c.status === 'completed' ? colors.success : colors.danger }}>{c.status === 'completed' ? 'Completed' : 'Failed'}</Text></View>
                      </View>
                      <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{c.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>{TYPE_LABELS[c.type]} · {c.durationDays} days</Text>
                      {c.rewardNote && <Text style={{ fontSize: 12, color: colors.success, marginTop: 4 }}>🎁 {c.rewardNote}</Text>}
                    </View>
                    <TouchableOpacity onPress={() => handleDelete(c.id)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
                  </View>
                </View>
              ))
        )}
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Activation Modal */}
      <Modal visible={!!pendingPreset} animationType="slide" transparent onRequestClose={closeActivationModal}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={closeActivationModal} />
          {pendingPreset && (
            <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
              <Text style={{ fontSize: font.xl, marginBottom: spacing.xs }}>{pendingPreset.emoji} {pendingPreset.name}</Text>
              <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.lg }}>{pendingPreset.description}</Text>
              <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs }}>Duration (days)</Text>
              <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.md }} keyboardType="numeric" value={modalDuration} onChangeText={setModalDuration} />
              {pendingPreset.targetAmount > 0 && <>
                <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs }}>Target amount (₱)</Text>
                <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.md }} keyboardType="numeric" value={modalAmount} onChangeText={setModalAmount} />
              </>}
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <TouchableOpacity style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center' }} onPress={closeActivationModal}><Text style={{ color: colors.textSecondary, fontWeight: '700' }}>Cancel</Text></TouchableOpacity>
                <TouchableOpacity style={{ flex: 2, backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleConfirmStart} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Start Challenge</Text>}</TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </>
  )
}
