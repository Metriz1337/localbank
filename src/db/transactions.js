// Service d'accès aux écritures : import, déduplication, mises à jour, propagation.
import db from './db.js'
import { monthKey } from '../lib/format.js'
import { autoCategorize, DEFAULT_CATEGORIES } from '../lib/categories.js'
import { signatureOf, makeDedupKey } from '../lib/similar.js'

// Récupère la liste fusionnée des catégories (défaut + personnalisées).
export async function getAllCategories() {
  const custom = await db.categories.toArray()
  const customIds = new Set(custom.map((c) => c.id))
  const defaults = DEFAULT_CATEGORIES.filter((c) => !customIds.has(c.id))
  return [...defaults, ...custom]
}

// Importe une liste d'écritures parsées. Renvoie { added, skipped }.
// Applique l'auto-catégorisation, puis les règles mémorisées (table learned)
// qui priment, pour que les choix de l'utilisateur tiennent dans le temps.
export async function importTransactions(parsed, { account = 'Compte principal' } = {}) {
  const categories = await getAllCategories()
  const learnedAll = await db.learned.toArray()
  const learned = Object.fromEntries(learnedAll.map((l) => [l.signature, l]))
  let added = 0
  let skipped = 0

  await db.transaction('rw', db.transactions, async () => {
    // Comptage d'occurrences par clé : on n'ajoute une écriture que si elle
    // n'est pas déjà présente en base (gère le ré-import du même fichier, tout
    // en autorisant de vrais doublons d'un même relevé).
    const seen = {}
    const existing = {}

    for (const t of parsed) {
      const dedupKey = makeDedupKey(t)
      if (existing[dedupKey] === undefined) {
        // Déduplication scopée à la banque/compte cible : une même écriture peut
        // légitimement exister sur deux banques (ex. virement entre comptes).
        const matches = await db.transactions.where('dedupKey').equals(dedupKey).toArray()
        existing[dedupKey] = matches.filter((m) => (m.account || '') === account).length
      }
      const occ = seen[dedupKey] || 0
      seen[dedupKey] = occ + 1
      if (occ < existing[dedupKey]) {
        skipped++
        continue
      }

      const signature = signatureOf(t)
      const rule = learned[signature]
      const categoryId = rule?.categoryId || autoCategorize(`${t.label} ${t.memo}`, t.amount, categories)
      await db.transactions.add({
        date: t.date,
        month: monthKey(t.date),
        amount: t.amount,
        label: t.label,
        memo: t.memo || '',
        qifCategory: t.qifCategory || '',
        number: t.number || '',
        categoryId,
        isFixed: rule?.isFixed ?? false,
        tags: rule?.tags ? [...rule.tags] : [],
        account,
        signature,
        dedupKey,
        importedAt: new Date().toISOString(),
      })
      added++
    }
  })

  return { added, skipped }
}

// --- Mises à jour unitaires ----------------------------------------------
export async function updateTransaction(id, changes) {
  return db.transactions.update(id, changes)
}

export async function deleteTransaction(id) {
  return db.transactions.delete(id)
}

export async function clearAllTransactions() {
  return db.transactions.clear()
}

// Supprime toutes les écritures rattachées à une banque/compte (champ `account`).
// Appelé quand on supprime une banque dans les Réglages. Renvoie le nb supprimé.
// `account` n'étant pas indexé, on filtre en mémoire (toutes les écritures sont
// déjà chargées côté UI ; volumes personnels modestes).
export async function deleteTransactionsByAccount(account) {
  const all = await db.transactions.toArray()
  const ids = all.filter((t) => (t.account || '') === account).map((t) => t.id)
  if (ids.length) await db.transactions.bulkDelete(ids)
  return ids.length
}

// Renomme le compte de toutes les écritures d'une banque (pour garder le lien
// nom-de-banque ↔ écritures intact lorsqu'on renomme la banque). Renvoie le nb maj.
export async function renameAccount(oldName, newName) {
  if (!newName || oldName === newName) return 0
  const all = await db.transactions.toArray()
  const ids = all.filter((t) => (t.account || '') === oldName).map((t) => t.id)
  await db.transaction('rw', db.transactions, async () => {
    for (const id of ids) await db.transactions.update(id, { account: newName })
  })
  return ids.length
}

// Recalcule la signature de regroupement de toutes les écritures (ex. après une
// évolution de la logique de regroupement). Ne touche QUE le champ `signature` :
// catégories, charges fixes et tags des écritures restent intacts.
export async function recomputeSignatures() {
  const all = await db.transactions.toArray()
  await db.transaction('rw', db.transactions, async () => {
    for (const t of all) {
      const sig = signatureOf(t)
      if (sig !== t.signature) await db.transactions.update(t.id, { signature: sig })
    }
  })
  return all.length
}

// Supprime les doublons déjà présents : pour chaque clé identique, on conserve
// la première écriture (plus ancien id) et on retire les suivantes.
export async function removeDuplicates() {
  const all = await db.transactions.orderBy('id').toArray()
  const seen = new Set()
  const toDelete = []
  for (const t of all) {
    // Clé scopée à la banque/compte (cohérent avec la déduplication à l'import).
    const key = (t.account || '') + '||' + (t.dedupKey || makeDedupKey(t))
    if (seen.has(key)) toDelete.push(t.id)
    else seen.add(key)
  }
  if (toDelete.length) await db.transactions.bulkDelete(toDelete)
  return toDelete.length
}

// --- Propagation aux écritures similaires (même signature) ----------------
// Toutes ces fonctions renvoient le nombre d'écritures impactées.

async function similarIds(signature) {
  return db.transactions.where('signature').equals(signature).primaryKeys()
}

async function rememberRule(signature, patch) {
  const existing = (await db.learned.get(signature)) || { signature }
  await db.learned.put({ ...existing, ...patch, signature })
}

// Catégorie : applique soit à l'écriture seule, soit à toutes les similaires.
export async function setCategory(tx, categoryId, applyToSimilar = true) {
  if (!applyToSimilar) {
    await db.transactions.update(tx.id, { categoryId })
    return 1
  }
  const ids = await similarIds(tx.signature)
  await db.transactions.where('signature').equals(tx.signature).modify({ categoryId })
  await rememberRule(tx.signature, { categoryId })
  return ids.length
}

// Charge fixe : idem.
export async function toggleFixed(tx, isFixed, applyToSimilar = true) {
  if (!applyToSimilar) {
    await db.transactions.update(tx.id, { isFixed })
    return 1
  }
  const ids = await similarIds(tx.signature)
  await db.transactions.where('signature').equals(tx.signature).modify({ isFixed })
  await rememberRule(tx.signature, { isFixed })
  return ids.length
}

// Renommage du libellé (pour rendre les graphiques plus clairs).
// La signature s'appuie sur le mémo : la renommer ne casse pas le regroupement.
export async function renameLabel(tx, label, applyToSimilar = true) {
  if (!applyToSimilar) {
    await db.transactions.update(tx.id, { label })
    return 1
  }
  const ids = await similarIds(tx.signature)
  await db.transactions.where('signature').equals(tx.signature).modify({ label })
  return ids.length
}

// Tags : sur l'écriture seule, ou propagés à toutes les similaires.
// Renvoie le nombre d'écritures impactées.
export async function toggleTag(tx, tagName, applyToSimilar = true) {
  const willHave = !(tx.tags || []).includes(tagName)
  const apply = (t) => {
    const set = new Set(t.tags || [])
    willHave ? set.add(tagName) : set.delete(tagName)
    return db.transactions.update(t.id, { tags: [...set] })
  }

  if (!applyToSimilar) {
    await apply(tx)
    return 1
  }

  const list = await db.transactions.where('signature').equals(tx.signature).toArray()
  await db.transaction('rw', db.transactions, async () => {
    for (const t of list) await apply(t)
  })
  await rememberTag(tx.signature, tagName, willHave)
  return list.length
}

// Mémorise (ou retire) un tag pour une signature, afin de l'appliquer aux
// futurs imports du même commerçant.
async function rememberTag(signature, tagName, add) {
  const existing = (await db.learned.get(signature)) || { signature }
  const set = new Set(existing.tags || [])
  add ? set.add(tagName) : set.delete(tagName)
  await db.learned.put({ ...existing, tags: [...set], signature })
}

// Conservé pour un usage direct éventuel.
export async function setTags(id, tags) {
  return db.transactions.update(id, { tags })
}
