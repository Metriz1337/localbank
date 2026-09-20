// Parser CSV de secours (séparateur point-virgule par défaut, façon export FR).
// Détecte automatiquement les colonnes Date / Libellé / Montant, avec gestion
// d'un éventuel montant en deux colonnes (Débit / Crédit).

import { parseAmount, parseDate } from './qifParser.js'
import { normalize } from './categories.js'

function detectDelimiter(firstLine) {
  const counts = { ';': 0, '\t': 0, ',': 0 }
  for (const ch of firstLine) if (ch in counts) counts[ch]++
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ';'
}

// Découpe une ligne CSV en tenant compte des guillemets.
function splitLine(line, delim) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else inQuotes = !inQuotes
    } else if (ch === delim && !inQuotes) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

const DATE_HINTS = ['date']
const LABEL_HINTS = ['libelle', 'libellé', 'label', 'description', 'nature', 'detail', 'operation']
const MEMO_HINTS = ['detail', 'détail', 'memo', 'mémo', 'complement', 'commentaire', 'description']
const AMOUNT_HINTS =['montant', 'amount', 'valeur']
const DEBIT_HINTS = ['debit', 'débit']
const CREDIT_HINTS = ['credit', 'crédit']

// Cherche une colonne par indices, par ordre de priorité (le 1er indice l'emporte sur
// les suivants), en ignorant les colonnes déjà attribuées (`exclude`). Sans cela,
// « Date de l'opération » serait prise pour le libellé (indice « operation »).
function findCol(headers, hints, exclude = []) {
  for (const hint of hints) {
    const idx = headers.findIndex(
      (h, i) => !exclude.includes(i) && normalize(h).includes(normalize(hint)),
    )
    if (idx !== -1) return idx
  }
  return -1
}

export function parseCSV(content, { dayFirst = true } = {}) {
  const text = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rawLines = text.split('\n').filter((l) => l.trim() !== '')
  if (rawLines.length === 0) return { transactions: [] }

  // Certains exports SG ont des lignes d'en-tête de compte avant le tableau :
  // on cherche la première ligne qui ressemble à un en-tête de colonnes.
  const delim = detectDelimiter(rawLines[0])
  let headerIdx = rawLines.findIndex((l) => {
    const cells = splitLine(l, delim).map(normalize)
    return cells.some((c) => DATE_HINTS.some((h) => c.includes(h))) && cells.length >= 2
  })
  if (headerIdx === -1) headerIdx = 0

  const headers = splitLine(rawLines[headerIdx], delim)
  const dateCol = Math.max(0, findCol(headers, DATE_HINTS))
  const amountCol = findCol(headers, AMOUNT_HINTS, [dateCol])
  const debitCol = findCol(headers, DEBIT_HINTS, [dateCol, amountCol])
  const creditCol = findCol(headers, CREDIT_HINTS, [dateCol, amountCol, debitCol])
  const labelCol = findCol(headers, LABEL_HINTS, [dateCol, amountCol, debitCol, creditCol])
  // Colonne de détail (ex. « Détail de l'écriture » SG) → mémo, distincte du libellé.
  const memoCol = findCol(headers, MEMO_HINTS, [dateCol, amountCol, debitCol, creditCol, labelCol])

  const transactions = []
  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const cells = splitLine(rawLines[i], delim)
    if (cells.length < 2) continue

    const date = parseDate(cells[dateCol], dayFirst)
    if (!date) continue

    let amount = NaN
    if (amountCol >= 0 && cells[amountCol]) {
      amount = parseAmount(cells[amountCol])
    } else {
      const debit = debitCol >= 0 ? parseAmount(cells[debitCol]) : NaN
      const credit = creditCol >= 0 ? parseAmount(cells[creditCol]) : NaN
      if (!Number.isNaN(credit) && credit !== 0) amount = Math.abs(credit)
      else if (!Number.isNaN(debit) && debit !== 0) amount = -Math.abs(debit)
    }
    if (Number.isNaN(amount)) continue

    const label = labelCol >= 0 ? cells[labelCol] : cells.find((c, idx) => idx !== dateCol && c) || ''

    const memo = memoCol >= 0 ? cells[memoCol] || '' : ''

    transactions.push({ date, amount, label, memo, qifCategory: '', number: '' })
  }

  return { transactions }
}
