// Signature "marchand" d'une écriture, pour regrouper les écritures similaires.
//
// Les relevés (Société Générale notamment) mettent un libellé pauvre dans le
// champ P ("CARTE X6494 28/05", "PRELEVEMENT EUROPE") et le vrai commerçant
// dans le mémo M ("... MILAB DISTRIBUTI ...", "DE: NORAUTO FRANCE MOTIF: ...").
// On nettoie ce texte pour obtenir une clé stable, indépendante de la date,
// des numéros de transaction et des montants.

import { normalize } from './categories.js'

// Agrégateurs de paiement où le commerçant réel n'apparaît PAS dans le relevé
// (le motif est une référence interne unique, inexploitable). On regroupe alors
// par MONTANT : les abonnements récurrents (même montant chaque mois) se
// regroupent automatiquement, tandis que les montants différents restent
// distincts. Identifier/catégoriser une fois suffit pour tous + les futurs imports.
const AGGREGATORS = ['paypal']

export function signatureOf(t) {
  const source = t.memo && t.memo.length >= (t.label || '').length ? t.memo : t.label
  let s = normalize(source || '')

  // Cas spécifique agrégateur (ex. PayPal) : regroupement par montant.
  const aggregator = AGGREGATORS.find((a) => s.includes(a))
  if (aggregator) {
    const amount = Number.isFinite(t.amount) ? Math.abs(t.amount).toFixed(2) : ''
    return amount ? `${aggregator} ${amount}` : aggregator
  }

  s = s
    // Préfixe carte : "carte x6494 28/05"
    .replace(/carte\s+x?\d+\s+\d{2}\/\d{2}/g, ' ')
    // Virements / prélèvements et leurs références
    .replace(/vir(ement)?\s+(inst\s+)?(recu|re|emis|sepa)?\s*\d*/g, ' ')
    .replace(/prelevement\s+(europeen|sepa)?\s*\d*/g, ' ')
    .replace(/frais\s+paiement\s+hors\s+zone\s+euro/g, ' ')
    // Mentions structurelles SG
    .replace(/\b(de|motif|ref|id|date|commerce|electronique|du)\b\s*:?/g, ' ')
    // Montants "21,60 eur" / "21.60 eur"
    .replace(/\d+[.,]\d{2}\s*eur/g, ' ')
    // Codes de fin de ligne type "...IOPD"
    .replace(/\b[a-z0-9]*iopd\b/g, ' ')
    // Dates jj/mm(/aaaa)
    .replace(/\d{2}\/\d{2}(\/\d{2,4})?/g, ' ')
    // Longues suites de chiffres (identifiants)
    .replace(/\d{4,}/g, ' ')
    // Ponctuation restante
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // On garde les premiers mots significatifs (>= 3 lettres).
  const words = s.split(' ').filter((w) => w.length >= 3).slice(0, 4)
  const sig = words.join(' ')

  // Repli : si rien d'exploitable, on retombe sur le libellé normalisé
  // pour ne regrouper que des écritures strictement identiques.
  return sig || normalize(t.label || '') || '∅'
}

// Clé de déduplication d'une écriture : date + montant + texte (libellé + mémo).
// On inclut le mémo car il porte des identifiants quasi uniques (réf. carte/SEPA),
// ce qui distingue deux vraies écritures identiques d'un simple ré-import.
export function makeDedupKey(t) {
  const text = normalize(`${t.label || ''} ${t.memo || ''}`).replace(/\s+/g, ' ').trim()
  const amount = Number(t.amount).toFixed(2)
  return `${t.date}|${amount}|${text}`
}

// Libellé lisible dérivé d'une signature ("milab distributi" -> "Milab Distributi").
export function prettySignature(sig) {
  if (!sig || sig === '∅') return 'Divers'
  return sig
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
