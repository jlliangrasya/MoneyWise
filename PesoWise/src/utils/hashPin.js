import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'

export function getPinKey(uid) {
  return `pesowise_pin_${uid}`
}

export async function hashPin(uid, pin) {
  const data = uid + pin
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    data
  )
  return hash
}

export async function savePin(uid, pin) {
  const hash = await hashPin(uid, pin)
  await SecureStore.setItemAsync(getPinKey(uid), hash)
}

export async function verifyPin(uid, pin) {
  const stored = await SecureStore.getItemAsync(getPinKey(uid))
  if (!stored) return false
  const hash = await hashPin(uid, pin)
  return hash === stored
}

export async function clearPin(uid) {
  await SecureStore.deleteItemAsync(getPinKey(uid))
}

export async function hasPinStored(uid) {
  const stored = await SecureStore.getItemAsync(getPinKey(uid))
  return !!stored
}
