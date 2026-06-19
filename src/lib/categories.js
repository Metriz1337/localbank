// Catégories par défaut + règles d'auto-catégorisation par mots-clés.
//
// Chaque catégorie possède :
//   - id      : identifiant stable (ne pas changer une fois en base)
//   - label   : libellé affiché
//   - color   : couleur (graphiques + badges)
//   - kind    : 'expense' | 'income' (sens habituel, indicatif)
//   - keywords: mots-clés cherchés dans le libellé/mémo (insensible à la casse/accents)
//
// L'utilisateur peut ajouter ses propres catégories et règles via l'écran Réglages ;
// elles sont stockées en base et fusionnées avec celles-ci.

export const DEFAULT_CATEGORIES = [
  // --- Revenus ---
  { id: 'salaire', label: 'Salaire', color: '#16a34a', kind: 'income', keywords: ['salaire', 'paie', 'remuneration', 'vir salaire', 'sal '] },
  { id: 'revenus-divers', label: 'Revenus divers', color: '#22c55e', kind: 'income', keywords: ['virement recu', 'remboursement', 'caf', 'pole emploi', 'interets'] },

  // --- Dépenses ---
  { id: 'alimentation', label: 'Alimentation', color: '#f59e0b', kind: 'expense', keywords: ['carrefour', 'leclerc', 'auchan', 'lidl', 'intermarche', 'monoprix', 'franprix', 'super u', 'casino', 'picard', 'boulangerie'] },
  { id: 'logement', label: 'Logement', color: '#6366f1', kind: 'expense', keywords: ['loyer', 'edf', 'engie', 'eau', 'veolia', 'syndic', 'charges copro', 'assurance habitation'] },
  { id: 'transport', label: 'Transport', color: '#0ea5e9', kind: 'expense', keywords: ['sncf', 'ratp', 'navigo', 'total', 'totalenergies', 'esso', 'bp ', 'station', 'essence', 'peage', 'uber', 'parking', 'autoroute'] },
  { id: 'telecom', label: 'Télécom / Internet', color: '#8b5cf6', kind: 'expense', keywords: ['orange', 'sfr', 'free', 'bouygues', 'sosh', 'red by sfr'] },
  { id: 'sante', label: 'Santé', color: '#ec4899', kind: 'expense', keywords: ['pharmacie', 'docteur', 'medecin', 'cpam', 'mutuelle', 'dentiste', 'laboratoire', 'opticien'] },
  { id: 'loisirs', label: 'Loisirs', color: '#14b8a6', kind: 'expense', keywords: ['netflix', 'spotify', 'disney', 'cinema', 'fnac', 'steam', 'restaurant', 'resto', 'bar ', 'deezer', 'canal'] },
  { id: 'shopping', label: 'Shopping', color: '#f97316', kind: 'expense', keywords: ['amazon', 'zalando', 'decathlon', 'ikea', 'leroy merlin', 'zara', 'h&m', 'cdiscount'] },
  { id: 'assurances', label: 'Assurances', color: '#64748b', kind: 'expense', keywords: ['assurance', 'maif', 'macif', 'matmut', 'axa', 'allianz', 'gmf'] },
  { id: 'banque', label: 'Frais bancaires', color: '#94a3b8', kind: 'expense', keywords: ['frais', 'cotisation', 'commission', 'agios', 'interets debiteurs'] },
  { id: 'impots', label: 'Impôts & taxes', color: '#475569', kind: 'expense', keywords: ['impot', 'dgfip', 'tresor public', 'taxe', 'urssaf'] },
  { id: 'retrait', label: 'Retraits', color: '#a16207', kind: 'expense', keywords: ['retrait', 'distributeur', 'dab '] },

  // --- Fourre-tout ---
  { id: 'non-categorise', label: 'Non catégorisé', color: '#cbd5e1', kind: 'expense', keywords: [] },
]

export const UNCATEGORIZED_ID = 'non-categorise'

// Retire les accents et passe en minuscules pour une comparaison robuste.
export function normalize(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

// Trouve la première catégorie dont un mot-clé apparaît dans le texte fourni.
// `categories` = liste fusionnée (défaut + personnalisées).
export function autoCategorize(text, amount, categories = DEFAULT_CATEGORIES) {
  const haystack = normalize(text)
  if (haystack) {
    for (const cat of categories) {
      if (!cat.keywords || cat.keywords.length === 0) continue
      for (const kw of cat.keywords) {
        if (haystack.includes(normalize(kw))) return cat.id
      }
    }
  }
  // Repli : on devine le sens via le signe du montant.
  if (amount > 0) return 'revenus-divers'
  return UNCATEGORIZED_ID
}

// Index pratique id -> catégorie.
export function indexCategories(categories) {
  const map = {}
  for (const c of categories) map[c.id] = c
  return map
}
