// Agrégations statistiques calculées à partir des écritures.
import { indexCategories } from './categories.js'

// Liste triée des mois présents dans les écritures ("YYYY-MM").
export function listMonths(transactions) {
  const set = new Set(transactions.map((t) => t.month).filter(Boolean))
  return [...set].sort().reverse()
}

// Filtre par mois ("YYYY-MM" ou null pour tout).
export function filterByMonth(transactions, month) {
  if (!month) return transactions
  return transactions.filter((t) => t.month === month)
}

// Filtre par banque/compte (nom stocké dans le champ `account` ; null = tout).
export function filterByBank(transactions, bankName) {
  if (!bankName) return transactions
  return transactions.filter((t) => (t.account || '') === bankName)
}

// Totaux revenus / dépenses / solde.
export function totals(transactions) {
  let income = 0
  let expense = 0
  for (const t of transactions) {
    if (t.amount >= 0) income += t.amount
    else expense += t.amount
  }
  return { income, expense: Math.abs(expense), balance: income + expense }
}

// Répartition par catégorie pour un sens donné ('expense' | 'income').
// Renvoie [{ id, label, color, value }] trié par montant décroissant.
export function byCategory(transactions, categories, kind = 'expense') {
  const idx = indexCategories(categories)
  const acc = {}
  for (const t of transactions) {
    const isExpense = t.amount < 0
    if (kind === 'expense' && !isExpense) continue
    if (kind === 'income' && isExpense) continue
    const id = t.categoryId || 'non-categorise'
    acc[id] = (acc[id] || 0) + Math.abs(t.amount)
  }
  return Object.entries(acc)
    .map(([id, value]) => ({
      id,
      label: idx[id]?.label || id,
      color: idx[id]?.color || '#cbd5e1',
      value: Math.round(value * 100) / 100,
    }))
    .sort((a, b) => b.value - a.value)
}

// Évolution mensuelle : [{ month, income, expense, balance }] (ordre chronologique).
export function monthlyTrend(transactions) {
  const acc = {}
  for (const t of transactions) {
    if (!t.month) continue
    if (!acc[t.month]) acc[t.month] = { month: t.month, income: 0, expense: 0 }
    if (t.amount >= 0) acc[t.month].income += t.amount
    else acc[t.month].expense += Math.abs(t.amount)
  }
  return Object.values(acc)
    .map((m) => ({
      ...m,
      income: Math.round(m.income * 100) / 100,
      expense: Math.round(m.expense * 100) / 100,
      balance: Math.round((m.income - m.expense) * 100) / 100,
    }))
    .sort((a, b) => a.month.localeCompare(b.month))
}

// Statistiques sur les charges fixes (écritures taguées isFixed).
export function fixedCharges(transactions) {
  const fixed = transactions.filter((t) => t.isFixed && t.amount < 0)
  const total = fixed.reduce((s, t) => s + Math.abs(t.amount), 0)
  return { total: Math.round(total * 100) / 100, count: fixed.length, items: fixed }
}

// Statistiques par tag : pour chaque tag, dépenses/revenus cumulés et nb d'écritures.
// Une écriture portant plusieurs tags compte dans chacun.
export function byTag(transactions) {
  const acc = {}
  for (const t of transactions) {
    for (const tag of t.tags || []) {
      if (!acc[tag]) acc[tag] = { tag, expense: 0, income: 0, count: 0 }
      if (t.amount < 0) acc[tag].expense += -t.amount
      else acc[tag].income += t.amount
      acc[tag].count += 1
    }
  }
  return Object.values(acc)
    .map((x) => ({
      ...x,
      expense: Math.round(x.expense * 100) / 100,
      income: Math.round(x.income * 100) / 100,
      net: Math.round((x.income - x.expense) * 100) / 100,
    }))
    .sort((a, b) => b.expense - a.expense)
}

// Source de revenu principale : plus grosse entrée cumulée par bénéficiaire.
export function mainIncomeSource(transactions) {
  const acc = {}
  for (const t of transactions) {
    if (t.amount <= 0) continue
    const key = t.label || 'Inconnu'
    acc[key] = (acc[key] || 0) + t.amount
  }
  const sorted = Object.entries(acc).sort((a, b) => b[1] - a[1])
  if (sorted.length === 0) return null
  return { label: sorted[0][0], amount: Math.round(sorted[0][1] * 100) / 100 }
}
