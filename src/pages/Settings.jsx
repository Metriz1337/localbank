import { useState } from 'react'
import { useCategories, useTags, useTransactions } from '../hooks/useData.js'
import { SectionTitle } from '../components/ui.jsx'
import { addCategory, deleteCustomCategory, addTag, deleteTag, exportBackup, importBackup } from '../db/settings.js'
import {
  clearAllTransactions,
  getAllCategories,
  removeDuplicates,
  recomputeSignatures,
  deleteTransactionsByAccount,
  renameAccount,
} from '../db/transactions.js'
import { DEFAULT_CATEGORIES, autoCategorize } from '../lib/categories.js'
import {
  getProfiles,
  getActiveProfileId,
  createProfile,
  renameProfile,
  deleteProfile,
  switchProfile,
} from '../db/profiles.js'
import { getBanks, addBank, updateBank, deleteBank, IMPORT_FORMATS } from '../db/banks.js'
import db from '../db/db.js'

export default function Settings() {
  const categories = useCategories()
  const tags = useTags()
  const transactions = useTransactions()
  const defaultIds = new Set(DEFAULT_CATEGORIES.map((c) => c.id))

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold">Réglages</h1>

      <ProfileManager />
      <BankManager />
      <CategoryManager categories={categories} defaultIds={defaultIds} />
      <TagManager tags={tags} />
      <DataTools transactionsCount={transactions.length} />
    </div>
  )
}

// --- Profils --------------------------------------------------------------
function ProfileManager() {
  const profiles = getProfiles()
  const activeId = getActiveProfileId()
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')

  function create() {
    if (!name.trim()) return
    const id = createProfile(name)
    switchProfile(id) // bascule immédiatement sur le nouveau profil (vierge)
  }

  async function remove(id) {
    if (!confirm('Supprimer ce profil et toutes ses données ? Cette action est irréversible.')) return
    try {
      await deleteProfile(id)
      setMsg('Profil supprimé.')
    } catch (e) {
      setMsg(e.message)
    }
  }

  function rename(id, current) {
    const next = prompt('Nouveau nom du profil :', current)
    if (next != null) {
      renameProfile(id, next)
      setMsg('Profil renommé. Recharge pour voir le nom mis à jour partout.')
    }
  }

  return (
    <div className="card">
      <SectionTitle>Profils</SectionTitle>
      <p className="mb-3 text-sm text-gray-500">
        Chaque profil a ses propres écritures, catégories et tags (base isolée). Pratique pour partager
        l'application : un nouveau profil démarre totalement vierge.
      </p>
      <div className="mb-4 space-y-2">
        {profiles.map((p) => (
          <div key={p.id} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
            <span className="flex-1 font-medium">
              {p.name}
              {p.id === activeId && <span className="ml-2 badge bg-brand-100 text-brand-700">actif</span>}
            </span>
            {p.id !== activeId && (
              <button className="btn-ghost text-xs ring-1 ring-gray-200" onClick={() => switchProfile(p.id)}>
                Basculer
              </button>
            )}
            <button className="btn-ghost text-xs" onClick={() => rename(p.id, p.name)}>
              Renommer
            </button>
            {p.id !== activeId && profiles.length > 1 && (
              <button className="btn-ghost text-xs text-expense" onClick={() => remove(p.id)}>
                Supprimer
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-gray-500">Nouveau profil</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Profil de Léa" />
        </label>
        <button className="btn-primary" onClick={create}>
          Créer & basculer
        </button>
      </div>
      {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}
    </div>
  )
}

// --- Banques --------------------------------------------------------------
// Chaque banque = un compte source avec un format d'import préféré (QIF, OFX,
// CSV ou détection auto). Stockées en localStorage (par profil) : on force le
// rafraîchissement via un compteur après chaque modification.
function BankManager() {
  const [, bump] = useState(0)
  const refresh = () => bump((n) => n + 1)
  const banks = getBanks()
  const [name, setName] = useState('')
  const [format, setFormat] = useState('auto')

  function create() {
    if (!name.trim()) return
    addBank(name, format)
    setName('')
    setFormat('auto')
    refresh()
  }

  async function rename(id, current) {
    const next = prompt('Nouveau nom de la banque :', current)
    if (next == null) return
    const clean = next.trim()
    if (!clean || clean === current) return
    updateBank(id, { name: clean })
    // Migre les écritures déjà importées pour garder le lien banque ↔ écritures.
    await renameAccount(current, clean)
    refresh()
  }

  async function remove(id) {
    const b = banks.find((x) => x.id === id)
    if (!b) return
    if (!confirm(`Supprimer la banque « ${b.name} » ET toutes ses écritures ? Cette action est irréversible.`)) return
    try {
      deleteBank(id) // lève une erreur si c'est la dernière banque
    } catch (e) {
      alert(e.message)
      return
    }
    const n = await deleteTransactionsByAccount(b.name)
    refresh()
    alert(`Banque supprimée. ${n} écriture(s) purgée(s).`)
  }

  return (
    <div className="card">
      <SectionTitle>Banques & comptes</SectionTitle>
      <p className="mb-3 text-sm text-gray-500">
        Ajoute tes différentes banques avec leur format d'export (ex. BNP en OFX, Société Générale en QIF).
        À l'import, choisis la banque : le bon format est appliqué et l'écriture est rattachée à ce compte. Le tableau
        de bord, les écritures et les statistiques sont alors filtrables par banque.
        <strong> Supprimer une banque purge toutes ses écritures.</strong>
      </p>
      <div className="mb-4 space-y-2">
        {banks.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
            <span className="flex-1 font-medium">{b.name}</span>
            <label className="text-xs text-gray-500">
              Format&nbsp;
              <select
                className="rounded-lg border border-gray-200 px-2 py-1 text-sm"
                value={b.format || 'auto'}
                onChange={(e) => {
                  updateBank(b.id, { format: e.target.value })
                  refresh()
                }}
              >
                {IMPORT_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn-ghost text-xs" onClick={() => rename(b.id, b.name)}>
              Renommer
            </button>
            {banks.length > 1 && (
              <button className="btn-ghost text-xs text-expense" onClick={() => remove(b.id)}>
                Supprimer
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-gray-500">Nouvelle banque</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. BNP Paribas" />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Format d'import</span>
          <select className="input" value={format} onChange={(e) => setFormat(e.target.value)}>
            {IMPORT_FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-primary" onClick={create}>
          Ajouter
        </button>
      </div>
    </div>
  )
}

// --- Catégories -----------------------------------------------------------
function CategoryManager({ categories, defaultIds }) {
  const [label, setLabel] = useState('')
  const [color, setColor] = useState('#3b6fe0')
  const [kind, setKind] = useState('expense')
  const [keywords, setKeywords] = useState('')

  async function create() {
    if (!label.trim()) return
    const id = label.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')
    await addCategory({
      id,
      label: label.trim(),
      color,
      kind,
      keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
    })
    setLabel('')
    setKeywords('')
  }

  return (
    <div className="card">
      <SectionTitle>Catégories</SectionTitle>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-gray-500">Nom</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Animaux" />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Type</span>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="expense">Dépense</option>
            <option value="income">Revenu</option>
          </select>
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Couleur</span>
          <input type="color" className="h-[38px] w-12 rounded-lg border border-gray-200" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="mb-1 block text-xs text-gray-500">Mots-clés (séparés par virgule)</span>
          <input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="veto, croquettes" />
        </label>
        <button className="btn-primary" onClick={create}>Ajouter</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <span key={c.id} className="badge ring-1 ring-gray-100" style={{ background: c.color + '22', color: c.color }}>
            <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
            {c.label}
            {!defaultIds.has(c.id) && (
              <button onClick={() => deleteCustomCategory(c.id)} className="ml-1 text-gray-400 hover:text-expense">✕</button>
            )}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-400">
        Les catégories par défaut ne sont pas supprimables. Les mots-clés servent à classer automatiquement les futurs imports.
      </p>
    </div>
  )
}

// --- Tags -----------------------------------------------------------------
function TagManager({ tags }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#8b5cf6')

  async function create() {
    if (!name.trim()) return
    await addTag(name, color)
    setName('')
  }

  return (
    <div className="card">
      <SectionTitle>Tags personnalisés</SectionTitle>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-gray-500">Nom du tag</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Vacances 2026" />
        </label>
        <label>
          <span className="mb-1 block text-xs text-gray-500">Couleur</span>
          <input type="color" className="h-[38px] w-12 rounded-lg border border-gray-200" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <button className="btn-primary" onClick={create}>Créer</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {tags.length === 0 && <span className="text-sm text-gray-400">Aucun tag pour le moment.</span>}
        {tags.map((t) => (
          <span key={t.id} className="badge text-white" style={{ background: t.color }}>
            {t.name}
            <button onClick={() => deleteTag(t.id)} className="ml-1 opacity-70 hover:opacity-100">✕</button>
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-400">Applique les tags aux écritures depuis l'onglet Écritures.</p>
    </div>
  )
}

// --- Données : sauvegarde, recatégorisation, remise à zéro ----------------
function DataTools({ transactionsCount }) {
  const [msg, setMsg] = useState('')

  async function doExport() {
    const data = await exportBackup()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `localbank-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function doImport(file) {
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      await importBackup(data)
      setMsg('Sauvegarde restaurée ✅')
    } catch (e) {
      setMsg('Échec de la restauration : ' + e.message)
    }
  }

  // Relance l'auto-catégorisation sur les écritures restées "non catégorisées".
  async function recategorize() {
    const cats = await getAllCategories()
    const all = await db.transactions.toArray()
    let n = 0
    await db.transaction('rw', db.transactions, async () => {
      for (const t of all) {
        if (t.categoryId && t.categoryId !== 'non-categorise') continue
        const id = autoCategorize(`${t.label} ${t.memo}`, t.amount, cats)
        if (id !== t.categoryId) {
          await db.transactions.update(t.id, { categoryId: id })
          n++
        }
      }
    })
    setMsg(`${n} écriture(s) recatégorisée(s).`)
  }

  async function dedupe() {
    const n = await removeDuplicates()
    setMsg(n > 0 ? `${n} doublon(s) supprimé(s).` : 'Aucun doublon trouvé.')
  }

  async function regroup() {
    const n = await recomputeSignatures()
    setMsg(`Regroupements recalculés sur ${n} écriture(s).`)
  }

  async function reset() {
    if (!confirm('Supprimer toutes les écritures ? (Les catégories et tags sont conservés.)')) return
    await clearAllTransactions()
    setMsg('Écritures supprimées.')
  }

  return (
    <div className="card">
      <SectionTitle>Données ({transactionsCount} écritures)</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={doExport}>💾 Exporter la sauvegarde (JSON)</button>
        <label className="btn-ghost cursor-pointer ring-1 ring-gray-200">
          📂 Restaurer une sauvegarde
          <input type="file" accept=".json" className="hidden" onChange={(e) => doImport(e.target.files?.[0])} />
        </label>
        <button className="btn-ghost ring-1 ring-gray-200" onClick={recategorize}>🔄 Recatégoriser auto</button>
        <button className="btn-ghost ring-1 ring-gray-200" onClick={dedupe}>🧹 Supprimer les doublons</button>
        <button className="btn-ghost ring-1 ring-gray-200" onClick={regroup}>🔗 Recalculer les regroupements</button>
        <button className="btn-ghost text-expense ring-1 ring-red-100" onClick={reset}>🗑️ Tout effacer</button>
      </div>
      {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}
    </div>
  )
}
