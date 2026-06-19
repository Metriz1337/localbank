import { useState, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from 'recharts'
import { useTransactions, useCategories, useTags } from '../hooks/useData.js'
import { MonthSelector, BankSelector, EmptyState, SectionTitle } from '../components/ui.jsx'
import { getBanks } from '../db/banks.js'
import { formatMoney, formatMonth } from '../lib/format.js'
import { listMonths, filterByMonth, filterByBank, byCategory, monthlyTrend, fixedCharges, totals, byTag } from '../lib/stats.js'
import { signatureOf, prettySignature } from '../lib/similar.js'

export default function Statistics() {
  const transactions = useTransactions()
  const categories = useCategories()
  const tags = useTags()
  const banks = getBanks()
  const [bank, setBank] = useState(null)
  const [month, setMonth] = useState(null)

  const banked = useMemo(() => filterByBank(transactions, bank), [transactions, bank])
  const months = useMemo(() => listMonths(banked), [banked])

  const scoped = useMemo(() => filterByMonth(banked, month), [banked, month])
  const expenseCats = useMemo(() => byCategory(scoped, categories, 'expense'), [scoped, categories])
  const incomeCats = useMemo(() => byCategory(scoped, categories, 'income'), [scoped, categories])
  const trend = useMemo(() => monthlyTrend(banked), [banked])
  const fixed = useMemo(() => fixedCharges(scoped), [scoped])
  const t = useMemo(() => totals(scoped), [scoped])
  const tagColors = useMemo(() => Object.fromEntries(tags.map((tg) => [tg.name, tg.color])), [tags])
  const tagStats = useMemo(() => byTag(scoped), [scoped])

  // Charges fixes regroupées par commerçant (signature), pas par libellé brut :
  // les paiements carte d'un même commerçant (dont la date varie) sont fusionnés.
  const fixedByLabel = useMemo(() => {
    const acc = {}
    for (const it of fixed.items) {
      const sig = it.signature || signatureOf(it)
      if (!acc[sig]) acc[sig] = { value: 0, count: 0, labels: {}, memo: it.memo || it.label }
      acc[sig].value += Math.abs(it.amount)
      acc[sig].count += 1
      // On retient le libellé le plus fréquent comme nom affiché.
      acc[sig].labels[it.label] = (acc[sig].labels[it.label] || 0) + 1
    }
    return Object.entries(acc)
      .map(([sig, g]) => {
        const bestLabel = Object.entries(g.labels).sort((a, b) => b[1] - a[1])[0]?.[0]
        return {
          label: bestLabel || prettySignature(sig),
          value: Math.round(g.value * 100) / 100,
          count: g.count,
          memo: g.memo,
        }
      })
      .sort((a, b) => b.value - a.value)
  }, [fixed])

  if (!transactions.length) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-bold">Statistiques</h1>
        <EmptyState title="Pas encore de données">Importe un relevé pour voir tes statistiques.</EmptyState>
      </div>
    )
  }

  const fixedShare = t.expense > 0 ? Math.round((fixed.total / t.expense) * 100) : 0

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Statistiques</h1>
        <div className="flex flex-wrap gap-2">
          <BankSelector banks={banks} value={bank} onChange={(b) => { setBank(b); setMonth(null) }} />
          <MonthSelector months={months} value={month} onChange={setMonth} />
        </div>
      </div>

      {/* Évolution mensuelle revenus / dépenses */}
      <div className="card">
        <SectionTitle>Évolution mensuelle</SectionTitle>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="month" tickFormatter={formatMonth} fontSize={11} />
            <YAxis tickFormatter={(v) => `${v}€`} fontSize={11} />
            <Tooltip formatter={(v) => formatMoney(v)} labelFormatter={formatMonth} />
            <Legend />
            <Bar dataKey="income" name="Revenus" fill="#16a34a" radius={[6, 6, 0, 0]} />
            <Bar dataKey="expense" name="Dépenses" fill="#dc2626" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Solde mensuel (reste à la fin du mois) */}
      <div className="card">
        <SectionTitle>Reste à la fin de chaque mois</SectionTitle>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={trend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="month" tickFormatter={formatMonth} fontSize={11} />
            <YAxis tickFormatter={(v) => `${v}€`} fontSize={11} />
            <Tooltip formatter={(v) => formatMoney(v)} labelFormatter={formatMonth} />
            <Line type="monotone" dataKey="balance" name="Solde" stroke="#3b6fe0" strokeWidth={2.5} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CategoryPie title="Dépenses par type d'écriture" data={expenseCats} />
        <CategoryPie title="Revenus par type d'écriture" data={incomeCats} />
      </div>

      {/* Charges fixes */}
      <div className="card">
        <SectionTitle>Charges fixes</SectionTitle>
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <Mini label="Total charges fixes" value={formatMoney(fixed.total)} />
          <Mini label="Part des dépenses" value={`${fixedShare} %`} />
          <Mini label="Nombre d'écritures" value={fixed.count} />
        </div>
        {fixedByLabel.length ? (
          <ResponsiveContainer width="100%" height={Math.max(160, fixedByLabel.length * 36)}>
            <BarChart data={fixedByLabel} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tickFormatter={(v) => `${v}€`} fontSize={11} />
              <YAxis type="category" dataKey="label" width={170} fontSize={11} />
              <Tooltip content={<FixedTooltip />} />
              <Bar dataKey="value" fill="#3b6fe0" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-6 text-center text-sm text-gray-400">
            Aucune charge fixe taguée. Marque tes écritures récurrentes avec 📌 dans l'onglet Écritures.
          </p>
        )}
      </div>

      {/* Statistiques par tag */}
      <div className="card">
        <SectionTitle>Par tag</SectionTitle>
        {tagStats.length ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <ResponsiveContainer width="100%" height={Math.max(160, tagStats.length * 38)}>
              <BarChart data={tagStats} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" tickFormatter={(v) => `${v}€`} fontSize={11} />
                <YAxis type="category" dataKey="tag" width={120} fontSize={11} />
                <Tooltip content={<TagTooltip />} />
                <Bar dataKey="expense" name="Dépenses" radius={[0, 6, 6, 0]}>
                  {tagStats.map((s) => (
                    <Cell key={s.tag} fill={tagColors[s.tag] || '#8b5cf6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <ul className="space-y-2 text-sm">
              {tagStats.map((s) => (
                <li key={s.tag} className="flex items-center gap-2 border-b border-gray-50 pb-2">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: tagColors[s.tag] || '#8b5cf6' }} />
                  <span className="flex-1 truncate font-medium">{s.tag}</span>
                  <span className="text-xs text-gray-400">{s.count} écriture(s)</span>
                  <span className="w-24 text-right font-semibold text-expense">{formatMoney(s.expense)}</span>
                  {s.income > 0 && <span className="w-24 text-right text-income">+{formatMoney(s.income)}</span>}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-gray-400">
            Aucune écriture taguée. Crée des tags dans Réglages, puis applique-les dans l'onglet Écritures.
          </p>
        )}
      </div>
    </div>
  )
}

function CategoryPie({ title, data }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="card">
      <SectionTitle>{title}</SectionTitle>
      {data.length ? (
        <div className="flex flex-col items-center gap-2 sm:flex-row">
          {/* Donut sans étiquettes superposées : la légende chiffrée fait foi. */}
          <div className="relative shrink-0">
            <ResponsiveContainer width={200} height={200}>
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="label" innerRadius={62} outerRadius={92} paddingAngle={2}>
                  {data.map((c) => (
                    <Cell key={c.id} fill={c.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatMoney(v)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-gray-400">Total</span>
              <span className="text-sm font-bold">{formatMoney(total)}</span>
            </div>
          </div>
          <ul className="max-h-[200px] w-full space-y-1 overflow-auto pr-1 text-sm">
            {data.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="flex-1 truncate">{c.label}</span>
                <span className="tabular-nums text-gray-400">{total ? Math.round((c.value / total) * 100) : 0}%</span>
                <span className="w-20 text-right font-medium tabular-nums">{formatMoney(c.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-gray-400">Aucune donnée.</p>
      )}
    </div>
  )
}

// Infobulle des charges fixes : montant cumulé, nb d'occurrences et mémo source.
function FixedTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="max-w-xs rounded-lg bg-white p-2 text-xs shadow-md ring-1 ring-gray-100">
      <div className="font-semibold">{d.label}</div>
      <div className="text-brand-600">{formatMoney(d.value)} · {d.count} occurrence(s)</div>
      {d.memo && d.memo !== d.label && <div className="mt-1 text-gray-400">{d.memo}</div>}
    </div>
  )
}

// Infobulle des tags : dépenses, revenus et nb d'écritures.
function TagTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg bg-white p-2 text-xs shadow-md ring-1 ring-gray-100">
      <div className="font-semibold">{d.tag}</div>
      <div className="text-expense">Dépenses : {formatMoney(d.expense)}</div>
      {d.income > 0 && <div className="text-income">Revenus : +{formatMoney(d.income)}</div>}
      <div className="text-gray-400">{d.count} écriture(s)</div>
    </div>
  )
}

function Mini({ label, value }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  )
}
