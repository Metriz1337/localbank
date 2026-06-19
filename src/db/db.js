// Base de données locale (IndexedDB via Dexie). Aucune donnée ne quitte le poste.
import Dexie from 'dexie'
import { signatureOf, makeDedupKey } from '../lib/similar.js'
import { activeDbName } from './profiles.js'

// La base ouverte dépend du profil actif (isolation des données par profil).
// Le profil par défaut utilise le nom historique "metriz-bank".
export const db = new Dexie(activeDbName())

// v1 : schéma initial.
db.version(1).stores({
  transactions: '++id, date, month, amount, categoryId, isFixed, &dedupKey, *tags',
  categories: 'id, label, kind',
  tags: '++id, &name',
  meta: 'key',
})

// v2 : regroupement par "signature marchand".
//  - transactions.signature : clé de regroupement des écritures similaires (indexée)
//  - learned : mémorise les choix de l'utilisateur (catégorie / charge fixe) par
//    signature, pour les ré-appliquer automatiquement aux futurs imports.
db.version(2)
  .stores({
    transactions: '++id, date, month, amount, categoryId, isFixed, &dedupKey, *tags, signature',
    categories: 'id, label, kind',
    tags: '++id, &name',
    meta: 'key',
    learned: '&signature',
  })
  .upgrade(async (tx) => {
    // Backfill de la signature sur les écritures déjà importées.
    await tx
      .table('transactions')
      .toCollection()
      .modify((t) => {
        t.signature = signatureOf(t)
      })
  })

// v3 : correction de la déduplication.
//  - dedupKey n'était jamais enregistré (bug) -> les ré-imports se cumulaient.
//  - l'index passe de unique (&) à non-unique pour autoriser de vrais doublons
//    intra-relevé (gérés par comptage d'occurrences à l'import).
//  - backfill de dedupKey sur l'existant pour permettre le nettoyage.
db.version(3)
  .stores({
    transactions: '++id, date, month, amount, categoryId, isFixed, dedupKey, *tags, signature',
    categories: 'id, label, kind',
    tags: '++id, &name',
    meta: 'key',
    learned: '&signature',
  })
  .upgrade(async (tx) => {
    await tx
      .table('transactions')
      .toCollection()
      .modify((t) => {
        if (!t.signature) t.signature = signatureOf(t)
        t.dedupKey = makeDedupKey(t)
      })
  })

// v4 : recalcul des signatures pour appliquer la gestion des agrégateurs (PayPal)
// aux écritures déjà importées. Ne modifie QUE le champ `signature` — les
// catégories, charges fixes et tags des écritures restent intacts.
db.version(4)
  .stores({
    transactions: '++id, date, month, amount, categoryId, isFixed, dedupKey, *tags, signature',
    categories: 'id, label, kind',
    tags: '++id, &name',
    meta: 'key',
    learned: '&signature',
  })
  .upgrade(async (tx) => {
    await tx
      .table('transactions')
      .toCollection()
      .modify((t) => {
        t.signature = signatureOf(t)
      })
  })

// v5 : regroupement des agrégateurs (PayPal) par montant. Recalcule les
// signatures existantes ; n'affecte que `signature`.
db.version(5)
  .stores({
    transactions: '++id, date, month, amount, categoryId, isFixed, dedupKey, *tags, signature',
    categories: 'id, label, kind',
    tags: '++id, &name',
    meta: 'key',
    learned: '&signature',
  })
  .upgrade(async (tx) => {
    await tx
      .table('transactions')
      .toCollection()
      .modify((t) => {
        t.signature = signatureOf(t)
      })
  })

export default db
