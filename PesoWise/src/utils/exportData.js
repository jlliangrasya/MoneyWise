import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Alert } from 'react-native'

async function shareFile(content, filename) {
  try {
    const path = FileSystem.documentDirectory + filename
    await FileSystem.writeAsStringAsync(path, content, { encoding: FileSystem.EncodingType.UTF8 })
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path, { mimeType: 'text/plain', dialogTitle: 'Export Data' })
    } else {
      Alert.alert('Sharing not available', 'File saved to: ' + path)
    }
  } catch (err) {
    console.error('Export error:', err)
    Alert.alert('Export failed', err.message)
  }
}

export async function exportToCSV(transactions, transfers, bills) {
  const headers = ['Date','Type','Amount','Description','Category','Bank','Payment Method']
  const rows = transactions.map(t => [
    t.date ? new Date(t.date.seconds ? t.date.seconds * 1000 : t.date).toLocaleDateString('en-PH') : '',
    t.isIncome ? 'Income' : 'Expense',
    t.amount,
    t.description || '',
    t.category || '',
    t.bank || '',
    t.paymentMethod || '',
  ])
  const transferHeaders = ['Date','From Bank','To Bank','Amount','Note']
  const transferRows = (transfers || []).map(t => [
    t.date ? new Date(t.date.seconds ? t.date.seconds * 1000 : t.date).toLocaleDateString('en-PH') : '',
    t.fromBank, t.toBank, t.amount, t.note || '',
  ])
  let csv = 'Transactions\n' + headers.join(',') + '\n'
  rows.forEach(r => { csv += r.map(v => `"${v}"`).join(',') + '\n' })
  csv += '\nTransfers\n' + transferHeaders.join(',') + '\n'
  transferRows.forEach(r => { csv += r.map(v => `"${v}"`).join(',') + '\n' })
  await shareFile(csv, 'peso-wise-export.csv')
}

export async function exportToJSON(data) {
  const json = JSON.stringify(data, null, 2)
  await shareFile(json, 'peso-wise-backup.json')
}
