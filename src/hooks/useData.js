// Hooks de données réactives basés sur Dexie (mise à jour auto de l'UI).
import { useLiveQuery } from 'dexie-react-hooks'
import db from '../db/db.js'
import { getAllCategories } from '../db/transactions.js'

export function useTransactions() {
  return useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), [], [])
}

export function useCategories() {
  return useLiveQuery(() => getAllCategories(), [], [])
}

export function useTags() {
  return useLiveQuery(() => db.tags.toArray(), [], [])
}
