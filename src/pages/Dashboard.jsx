import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
import { useTransactions, useCategories } from '../hooks/useData.js'
import { StatCard, MonthSelector, BankSelector, EmptyState, SectionTitle } from '../components/ui.jsx'
import { getBanks } from '../db/banks.js'
import { formatMoney, formatMonth } from '../lib/format.js'
import {
  listMonths,
  filterByMonth,
  filterByBank,
  totals,
  byCategory,
  fixedCharges,
  mainIncomeSource,
} from '../lib/stats.js'

export default function Dashboard() {
  const transactions = useTransactions()
  const categories = useCategories()
  const banks = getBanks()
  // null = toutes les banques / toutes les périodes (cohérent avec les sélecteurs).
  const [bank, setBank] = useState(null)
  const [month, setMonth] = useState(null)

  // On restreint d'abord à la banque, puis on en déduit les mois disponibles.
  const banked = useMemo(() => filterByBank(transactions, bank), [transactions, bank])
  const months = useMemo(() => listMonths(banked), [banked])

  const activeMonth = month
  const scoped = useMemo(() => filterByMonth(banked, activeMonth), [banked, activeMonth])

  const t = useMemo(() => totals(scoped), [scoped])
  const expenseCats = useMemo(() => byCategory(scoped, categories, 'expense'), [scoped, categories])
  const fixed = useMemo(() => fixedCharges(scoped), [scoped])
  const mainIncome = useMemo(() => mainIncomeSource(scoped), [scoped])

  if (!transactions.length) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-bold">Tableau de bord</h1>
        <EmptyState title="Aucune écriture pour le moment">
          Commence par <Link to="/import" className="font-medium text-brand-600">importer un relevé</Link> (QIF, OFX ou CSV)
          exporté depuis ta banque.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tableau de bord</h1>
          <p className="text-sm text-gray-500">
            {bank || 'Toutes les banques'} · {activeMonth ? formatMonth(activeMonth) : 'Toutes périodes'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BankSelector banks={banks} value={bank} onChange={(b) => { setBank(b); setMonth(null) }} />
          <MonthSelector months={months} value={month} onChange={setMonth} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Revenus" value={formatMoney(t.income)} accent="text-income" icon="💰" />
        <StatCard title="Dépenses" value={formatMoney(t.expense)} accent="text-expense" icon="💸" />
        <StatCard
          title={activeMonth ? 'Reste à la fin du mois' : 'Solde total'}
          value={formatMoney(t.balance)}
          accent={t.balance >= 0 ? 'text-income' : 'text-expense'}
          icon="🏦"
        />
        <StatCard
          title="Charges fixes"
          value={formatMoney(fixed.total)}
          sub={`${fixed.count} écriture(s) taguée(s)`}
          icon="📌"
        />
      </div>

      {mainIncome && (
        <div className="card flex items-center gap-4">
          <div className="text-3xl">⭐</div>
          <div>
            <div className="text-sm text-gray-500">Source de revenu principale</div>
            <div className="text-lg font-semibold">{mainIncome.label}</div>
          </div>
          <div className="ml-auto text-xl font-bold text-income">{formatMoney(mainIncome.amount)}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <SectionTitle action={<Link to="/statistiques" className="text-sm text-brand-600">Détails →</Link>}>
            Dépenses par type
          </SectionTitle>
          {expenseCats.length ? (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={expenseCats} dataKey="value" nameKey="label" innerRadius={55} outerRadius={85} paddingAngle={2}>
                    {expenseCats.map((c) => (
                      <Cell key={c.id} fill={c.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatMoney(v)} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="w-full space-y-1.5 text-sm">
                {expenseCats.slice(0, 6).map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                    <span className="flex-1 truncate">{c.label}</span>
                    <span className="font-medium">{formatMoney(c.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-gray-400">Aucune dépense sur la période.</p>
          )}
        </div>

        <div className="card">
          <SectionTitle>Top dépenses</SectionTitle>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={expenseCats.slice(0, 7)} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis type="number" tickFormatter={(v) => `${v}€`} fontSize={11} />
              <YAxis type="category" dataKey="label" width={90} fontSize={11} />
              <Tooltip formatter={(v) => formatMoney(v)} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                {expenseCats.slice(0, 7).map((c) => (
                  <Cell key={c.id} fill={c.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
