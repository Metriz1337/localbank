import { useState, useMemo, useRef, useEffect, useCallback, memo } from 'react'
import { Link } from 'react-router-dom'
import { useTransactions, useCategories, useTags } from '../hooks/useData.js'
import { MonthSelector, BankSelector, EmptyState } from '../components/ui.jsx'
import { getBanks } from '../db/banks.js'
import { formatMoney, formatDate } from '../lib/format.js'
import { listMonths, filterByMonth, filterByBank } from '../lib/stats.js'
import { setCategory, toggleFixed, toggleTag, renameLabel, deleteTransaction } from '../db/transactions.js'

const COLUMNS = [
  { key: 'date', label: 'Date', width: 110, sortable: true },
  { key: 'label', label: 'Libellé', width: 320 },
  { key: 'category', label: 'Catégorie', width: 180 },
  { key: 'fixed', label: 'Fixe', width: 64, align: 'center' },
  { key: 'tags', label: 'Tags', width: 220 },
  { key: 'amount', label: 'Montant', width: 140, sortable: true, align: 'right' },
  { key: 'action', label: '', width: 44 },
]

// Largeurs de colonnes persistées. La persistance ne se fait qu'au relâchement
// (pas à chaque pixel) pour éviter toute latence pendant le redimensionnement.
function useColumnWidths() {
  const [widths, setWidths] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('metriz-col-widths') || 'null')
      if (saved) return { ...Object.fromEntries(COLUMNS.map((c) => [c.key, c.width])), ...saved }
    } catch {
      /* ignore */
    }
    return Object.fromEntries(COLUMNS.map((c) => [c.key, c.width]))
  })
  useEffect(() => {
    localStorage.setItem('metriz-col-widths', JSON.stringify(widths))
  }, [widths])
  const commitWidth = useCallback((key, w) => setWidths((prev) => ({ ...prev, [key]: Math.max(48, w) })), [])
  const reset = useCallback(() => setWidths(Object.fromEntries(COLUMNS.map((c) => [c.key, c.width]))), [])
  return { widths, commitWidth, reset }
}

export default function Transactions() {
  const transactions = useTransactions()
  const categories = useCategories()
  const tags = useTags()
  const banks = getBanks()
  const { widths, commitWidth, reset } = useColumnWidths()

  const colRefs = useRef({})
  const tableRef = useRef(null)

  const [bank, setBank] = useState(null)
  const [month, setMonth] = useState(null)
  const banked = useMemo(() => filterByBank(transactions, bank), [transactions, bank])
  const months = useMemo(() => listMonths(banked), [banked])
  const [search, setSearch] = useState('')
  const [amountQuery, setAmountQuery] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [onlyFixed, setOnlyFixed] = useState(false)
  const [applyToSimilar, setApplyToSimilar] = useState(true)
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' })
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef(null)

  const flash = useCallback((msg) => {
    setNotice(msg)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3500)
  }, [])

  const totalWidth = COLUMNS.reduce((s, c) => s + widths[c.key], 0)

  const rows = useMemo(() => {
    let r = filterByMonth(banked, month)
    if (catFilter) r = r.filter((t) => t.categoryId === catFilter)
    if (onlyFixed) r = r.filter((t) => t.isFixed)
    if (search.trim()) {
      const q = search.toLowerCase()
      r = r.filter((t) => (t.label || '').toLowerCase().includes(q) || (t.memo || '').toLowerCase().includes(q))
    }
    const aq = amountQuery.replace(',', '.').replace(/[^\d.]/g, '')
    if (aq) r = r.filter((t) => Math.abs(t.amount).toFixed(2).includes(aq))
    const dir = sort.dir === 'asc' ? 1 : -1
    r = [...r].sort((a, b) => {
      if (sort.key === 'amount') return (a.amount - b.amount) * dir
      // date (chaîne ISO triable) avec id en départage pour la stabilité
      const cmp = a.date.localeCompare(b.date)
      return (cmp !== 0 ? cmp : a.id - b.id) * dir
    })
    return r
  }, [banked, month, catFilter, onlyFixed, search, amountQuery, sort])

  // Redimensionnement : pendant le glissement on écrit directement dans le DOM
  // (col + largeur de table), sans setState → aucun re-render des lignes.
  const startResize = useCallback(
    (key, e) => {
      e.preventDefault()
      e.stopPropagation()
      const startX = e.clientX
      const startW = widths[key]
      let liveW = startW
      const base = totalWidth - startW
      const move = (ev) => {
        liveW = Math.max(48, startW + (ev.clientX - startX))
        const col = colRefs.current[key]
        if (col) col.style.width = liveW + 'px'
        if (tableRef.current) tableRef.current.style.width = base + liveW + 'px'
      }
      const up = () => {
        window.removeEventListener('mousemove', move)
        window.removeEventListener('mouseup', up)
        document.body.style.cursor = ''
        commitWidth(key, liveW)
      }
      window.addEventListener('mousemove', move)
      window.addEventListener('mouseup', up)
      document.body.style.cursor = 'col-resize'
    },
    [widths, totalWidth, commitWidth],
  )

  const onSort = useCallback((key) => {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }))
  }, [])

  if (!transactions.length) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Écritures</h1>
        <EmptyState title="Aucune écriture">
          <Link to="/import" className="font-medium text-brand-600">Importe un relevé</Link> pour commencer.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">
        Écritures <span className="text-base font-normal text-gray-400">({rows.length})</span>
      </h1>

      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input max-w-xs"
          placeholder="Rechercher un libellé / mémo…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <input
          className="input max-w-[140px]"
          inputMode="decimal"
          placeholder="Montant…"
          value={amountQuery}
          onChange={(e) => setAmountQuery(e.target.value)}
        />
        <BankSelector banks={banks} value={bank} onChange={(b) => { setBank(b); setMonth(null) }} />
        <MonthSelector months={months} value={month} onChange={setMonth} />
        <select className="input max-w-[200px]" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">Toutes catégories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm">
          <input type="checkbox" checked={onlyFixed} onChange={(e) => setOnlyFixed(e.target.checked)} />
          Charges fixes
        </label>
        <label
          className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-700"
          title="Catégorie, charge fixe, tag et renommage s'appliquent à toutes les écritures du même commerçant"
        >
          <input type="checkbox" checked={applyToSimilar} onChange={(e) => setApplyToSimilar(e.target.checked)} />
          Appliquer aux similaires
        </label>
        <button className="btn-ghost ml-auto text-xs ring-1 ring-gray-200" onClick={reset}>
          Réinitialiser les colonnes
        </button>
      </div>

      {notice && <div className="rounded-xl bg-green-50 px-4 py-2 text-sm text-green-800">{notice}</div>}

      <div className="card overflow-hidden p-0">
        <div className="max-h-[72vh] overflow-auto">
          <table ref={tableRef} className="text-sm" style={{ tableLayout: 'fixed', width: totalWidth, minWidth: '100%' }}>
            <colgroup>
              {COLUMNS.map((c) => (
                <col key={c.key} ref={(el) => (colRefs.current[c.key] = el)} style={{ width: widths[c.key] }} />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-10 bg-gray-50 text-left text-xs uppercase text-gray-400">
              <tr>
                {COLUMNS.map((c) => (
                  <ResizableTh
                    key={c.key}
                    col={c}
                    sortDir={sort.key === c.key ? sort.dir : null}
                    onResizeStart={startResize}
                    onSort={onSort}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <Row
                  key={t.id}
                  t={t}
                  categories={categories}
                  allTags={tags}
                  applyToSimilar={applyToSimilar}
                  flash={flash}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-gray-400">
        Astuce : clique sur « Date » ou « Montant » pour trier · glisse le bord droit d'un en-tête pour l'élargir.
      </p>
    </div>
  )
}

function ResizableTh({ col, sortDir, onResizeStart, onSort }) {
  const alignClass = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
  return (
    <th className={`relative select-none px-4 py-3 ${alignClass}`}>
      {col.sortable ? (
        <button onClick={() => onSort(col.key)} className="inline-flex items-center gap-1 uppercase hover:text-gray-700">
          {col.label}
          <span className="text-[10px]">{sortDir === 'asc' ? '▲' : sortDir === 'desc' ? '▼' : '↕'}</span>
        </button>
      ) : (
        col.label
      )}
      <span
        onMouseDown={(e) => onResizeStart(col.key, e)}
        className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-brand-300"
      />
    </th>
  )
}

const Row = memo(function Row({ t, categories, allTags, applyToSimilar, flash }) {
  const [editingTags, setEditingTags] = useState(false)
  const [editingLabel, setEditingLabel] = useState(false)
  const [draft, setDraft] = useState(t.label)

  async function onCategory(categoryId) {
    const n = await setCategory(t, categoryId, applyToSimilar)
    if (applyToSimilar && n > 1) flash(`Catégorie appliquée à ${n} écritures similaires.`)
  }

  async function onFixed() {
    const n = await toggleFixed(t, !t.isFixed, applyToSimilar)
    if (applyToSimilar && n > 1) flash(`Charge fixe appliquée à ${n} écritures similaires.`)
  }

  async function saveLabel() {
    setEditingLabel(false)
    const value = draft.trim()
    if (!value || value === t.label) return
    const n = await renameLabel(t, value, applyToSimilar)
    if (applyToSimilar && n > 1) flash(`Libellé appliqué à ${n} écritures similaires.`)
  }

  async function onToggleTag(name) {
    const n = await toggleTag(t, name, applyToSimilar)
    if (applyToSimilar && n > 1) flash(`Tag « ${name} » appliqué à ${n} écritures similaires.`)
  }

  return (
    <tr className="border-t border-gray-50 align-top hover:bg-gray-50/60">
      <td className="whitespace-nowrap px-4 py-2 text-gray-500">{formatDate(t.date)}</td>
      <td className="px-4 py-2">
        {editingLabel ? (
          <input
            autoFocus
            className="input py-1 text-sm"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={saveLabel}
            onKeyDown={(e) => e.key === 'Enter' && saveLabel()}
          />
        ) : (
          <div className="group flex items-start gap-1">
            <div className="min-w-0">
              <div className="break-words font-medium">{t.label}</div>
              {t.memo && t.memo !== t.label && <div className="break-words text-xs text-gray-400">{t.memo}</div>}
            </div>
            <button
              onClick={() => {
                setDraft(t.label)
                setEditingLabel(true)
              }}
              className="opacity-0 transition group-hover:opacity-100"
              title="Renommer"
            >
              ✏️
            </button>
          </div>
        )}
      </td>
      <td className="px-4 py-2">
        <select
          className="w-full rounded-lg border border-gray-200 px-2 py-1 text-xs"
          value={t.categoryId}
          onChange={(e) => onCategory(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-4 py-2 text-center">
        <button
          onClick={onFixed}
          title="Marquer comme charge fixe"
          className={`rounded-full px-2 py-0.5 text-xs ${t.isFixed ? 'bg-brand-100' : 'bg-gray-100 opacity-40'}`}
        >
          📌
        </button>
      </td>
      <td className="px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {(t.tags || []).map((tag) => (
            <span key={tag} className="badge bg-gray-100 text-gray-600">
              {tag}
            </span>
          ))}
          <button onClick={() => setEditingTags((v) => !v)} className="text-xs text-brand-600">
            + tag
          </button>
        </div>
        {editingTags && (
          <div className="mt-1 flex flex-wrap gap-1 rounded-lg bg-gray-50 p-2">
            {allTags.length === 0 && <span className="text-xs text-gray-400">Crée des tags dans Réglages.</span>}
            {allTags.map((tag) => {
              const active = (t.tags || []).includes(tag.name)
              return (
                <button
                  key={tag.id}
                  onClick={() => onToggleTag(tag.name)}
                  className={`badge ${active ? 'text-white' : 'text-gray-600'}`}
                  style={{ background: active ? tag.color : '#e5e7eb' }}
                >
                  {tag.name}
                </button>
              )
            })}
          </div>
        )}
      </td>
      <td className={`whitespace-nowrap px-4 py-2 text-right font-semibold ${t.amount < 0 ? 'text-expense' : 'text-income'}`}>
        {formatMoney(t.amount)}
      </td>
      <td className="px-4 py-2 text-right">
        <button onClick={() => deleteTransaction(t.id)} className="text-gray-300 hover:text-expense" title="Supprimer">
          ✕
        </button>
      </td>
    </tr>
  )
})
