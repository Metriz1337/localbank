// Gestion des catégories personnalisées et des tags.
import db from './db.js'

// --- Catégories personnalisées -------------------------------------------
export async function addCategory({ id, label, color, kind, keywords = [] }) {
  return db.categories.put({ id, label, color, kind, keywords })
}

export async function updateCategory(id, changes) {
  const existing = await db.categories.get(id)
  return db.categories.put({ ...(existing || { id }), ...changes, id })
}

export async function deleteCustomCategory(id) {
  return db.categories.delete(id)
}

// --- Tags personnalisés ---------------------------------------------------
export async function addTag(name, color = '#3b6fe0') {
  const clean = name.trim()
  if (!clean) return null
  try {
    return await db.tags.add({ name: clean, color })
  } catch {
    return null // tag déjà existant (index unique)
  }
}

export async function deleteTag(id) {
  return db.tags.delete(id)
}

// --- Sauvegarde / restauration complète (export JSON) ---------------------
export async function exportBackup() {
  const [transactions, categories, tags, meta, learned] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.tags.toArray(),
    db.meta.toArray(),
    db.learned.toArray(),
  ])
  return { version: 2, exportedAt: new Date().toISOString(), transactions, categories, tags, meta, learned }
}

export async function importBackup(data) {
  if (!data || (data.version !== 1 && data.version !== 2)) throw new Error('Fichier de sauvegarde invalide.')
  await db.transaction('rw', db.transactions, db.categories, db.tags, db.meta, db.learned, async () => {
    await Promise.all([
      db.transactions.clear(),
      db.categories.clear(),
      db.tags.clear(),
      db.meta.clear(),
      db.learned.clear(),
    ])
    if (data.transactions?.length) await db.transactions.bulkAdd(data.transactions)
    if (data.categories?.length) await db.categories.bulkAdd(data.categories)
    if (data.tags?.length) await db.tags.bulkAdd(data.tags)
    if (data.meta?.length) await db.meta.bulkAdd(data.meta)
    if (data.learned?.length) await db.learned.bulkAdd(data.learned)
  })
}
