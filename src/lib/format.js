// Helpers de formatage (montants, dates) — tout en français / EUR par défaut.

const euro = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

export function formatMoney(amount) {
  return euro.format(amount ?? 0)
}

// Montant signé avec couleur implicite (utilisé pour l'affichage des écritures).
export function formatSignedMoney(amount) {
  const v = amount ?? 0
  const sign = v > 0 ? '+' : ''
  return sign + euro.format(v)
}

const dateFmt = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

// `date` est une chaîne ISO "YYYY-MM-DD" stockée en base.
export function formatDate(isoDate) {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-').map(Number)
  return dateFmt.format(new Date(y, m - 1, d))
}

// "2026-06" -> "Juin 2026"
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
export function formatMonth(ym) {
  if (!ym) return ''
  const [y, m] = ym.split('-').map(Number)
  const label = monthFmt.format(new Date(y, m - 1, 1))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

// Clé de mois "YYYY-MM" à partir d'une date ISO.
export function monthKey(isoDate) {
  return isoDate ? isoDate.slice(0, 7) : ''
}
