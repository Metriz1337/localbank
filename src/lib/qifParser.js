// Parser QIF (Quicken Interchange Format).
//
// Format : des enregistrements séparés par une ligne "^". Chaque ligne commence
// par un code d'un caractère :
//   D = date          T/U = montant         P = bénéficiaire (payee / libellé)
//   M = mémo          L = catégorie         N = numéro (chèque)
//   C = pointage      A = adresse           ! = en-tête de type (!Type:Bank)
//
// Calibré pour la Société Générale (dates JJ/MM/AAAA, montants "1 234,56"),
// mais volontairement tolérant pour fonctionner avec d'autres banques.

// --- Montants -------------------------------------------------------------
// Gère "1 234,56", "-42,50", "1234.56", "1,234.56", espaces insécables, etc.
export function parseAmount(raw) {
  if (raw == null) return NaN
  let s = String(raw).trim()
  if (!s) return NaN

  const negative = s.startsWith('-') || /^\(.*\)$/.test(s)
  s = s.replace(/[()]/g, '').replace(/^[+-]/, '')
  // Supprime espaces (y compris insécables) servant de séparateurs de milliers.
  s = s.replace(/[\s  ]/g, '')

  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    // Le dernier séparateur rencontré est le séparateur décimal.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.') // format FR : 1.234,56
    } else {
      s = s.replace(/,/g, '') // format US : 1,234.56
    }
  } else if (hasComma) {
    s = s.replace(',', '.') // virgule décimale FR
  }

  const value = parseFloat(s)
  if (Number.isNaN(value)) return NaN
  return negative ? -Math.abs(value) : value
}

// --- Dates ----------------------------------------------------------------
// Renvoie une chaîne ISO "YYYY-MM-DD" (ou null). `dayFirst` force l'ordre
// jour/mois (vrai par défaut pour les banques françaises).
export function parseDate(raw, dayFirst = true) {
  if (!raw) return null
  const s = String(raw).trim().replace(/'/g, '/').replace(/\./g, '/').replace(/\s+/g, '')
  // Sépare sur / ou -
  const parts = s.split(/[/-]/).filter(Boolean)
  if (parts.length < 3) return null

  let [a, b, c] = parts.map((p) => parseInt(p, 10))
  if ([a, b, c].some(Number.isNaN)) return null

  let day, month, year
  if (parts[0].length === 4) {
    // Déjà au format AAAA/MM/JJ
    year = a
    month = b
    day = c
  } else {
    year = c
    if (dayFirst) {
      day = a
      month = b
    } else {
      month = a
      day = b
    }
    // Sécurité : si le "mois" dépasse 12 mais pas le "jour", on inverse.
    if (month > 12 && day <= 12) {
      ;[day, month] = [month, day]
    }
  }

  if (year < 100) year += year < 70 ? 2000 : 1900 // année sur 2 chiffres
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

// --- Parser principal -----------------------------------------------------
// Renvoie { type, transactions:[{date, amount, label, memo, qifCategory, number}] }
export function parseQIF(content, { dayFirst = true } = {}) {
  const text = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const lines = text.split('\n')

  let type = 'Bank'
  const transactions = []
  let current = newRecord()
  let hasData = false

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, '')
    if (!line) continue

    const code = line[0]
    const value = line.slice(1).trim()

    if (code === '!') {
      const m = line.match(/!Type:(.*)/i)
      if (m) type = m[1].trim()
      continue
    }

    if (code === '^') {
      if (hasData) transactions.push(finalize(current, dayFirst))
      current = newRecord()
      hasData = false
      continue
    }

    switch (code) {
      case 'D':
        current.D = value
        hasData = true
        break
      case 'T':
      case 'U':
        current.T = value
        hasData = true
        break
      case 'P':
        current.P = value
        hasData = true
        break
      case 'M':
        current.M = value
        hasData = true
        break
      case 'L':
        current.L = value
        hasData = true
        break
      case 'N':
        current.N = value
        break
      default:
        // Codes ignorés (C, A, etc.)
        break
    }
  }
  // Dernier enregistrement sans "^" final.
  if (hasData) transactions.push(finalize(current, dayFirst))

  return { type, transactions: transactions.filter((t) => t.date && !Number.isNaN(t.amount)) }
}

function newRecord() {
  return { D: '', T: '', P: '', M: '', L: '', N: '' }
}

function finalize(rec, dayFirst) {
  return {
    date: parseDate(rec.D, dayFirst),
    amount: parseAmount(rec.T),
    label: rec.P || rec.M || '',
    memo: rec.M || '',
    qifCategory: rec.L || '',
    number: rec.N || '',
  }
}
