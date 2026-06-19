// Petits composants d'interface réutilisables.
import { formatMonth } from '../lib/format.js'

export function StatCard({ title, value, sub, accent = 'text-gray-900', icon }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500">{title}</span>
        {icon && <span className="text-lg">{icon}</span>}
      </div>
      <div className={`mt-2 text-2xl font-bold ${accent}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  )
}

export function MonthSelector({ months, value, onChange }) {
  return (
    <select className="input max-w-[200px]" value={value || ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Tous les mois</option>
      {months.map((m) => (
        <option key={m} value={m}>
          {formatMonth(m)}
        </option>
      ))}
    </select>
  )
}

// Sélecteur de banque/compte. La valeur échangée est le NOM de la banque (=
// champ `account` des écritures). Masqué s'il n'y a qu'une seule banque.
export function BankSelector({ banks, value, onChange }) {
  if (!banks || banks.length < 2) return null
  return (
    <select className="input max-w-[200px]" value={value || ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Toutes les banques</option>
      {banks.map((b) => (
        <option key={b.id} value={b.name}>
          {b.name}
        </option>
      ))}
    </select>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 py-16 text-center">
      <div className="text-4xl">📭</div>
      <div className="font-semibold">{title}</div>
      <div className="max-w-md text-sm text-gray-500">{children}</div>
    </div>
  )
}

export function SectionTitle({ children, action }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-lg font-semibold">{children}</h2>
      {action}
    </div>
  )
}
