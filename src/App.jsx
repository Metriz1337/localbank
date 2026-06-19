import { Routes, Route, NavLink } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import Import from './pages/Import.jsx'
import Transactions from './pages/Transactions.jsx'
import Statistics from './pages/Statistics.jsx'
import Settings from './pages/Settings.jsx'
import { getProfiles, getActiveProfileId, switchProfile } from './db/profiles.js'

function ProfileSwitcher() {
  const profiles = getProfiles()
  const activeId = getActiveProfileId()
  return (
    <div className="px-3">
      <label className="mb-1 block text-[10px] uppercase tracking-wide text-gray-400">Profil</label>
      <select
        className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
        value={activeId}
        onChange={(e) => e.target.value !== activeId && switchProfile(e.target.value)}
      >
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  )
}

const NAV = [
  { to: '/', label: 'Tableau de bord', icon: '📊', end: true },
  { to: '/transactions', label: 'Écritures', icon: '🧾' },
  { to: '/statistiques', label: 'Statistiques', icon: '📈' },
  { to: '/import', label: 'Importer', icon: '📥' },
  { to: '/reglages', label: 'Réglages', icon: '⚙️' },
]

export default function App() {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col gap-1 border-r border-gray-100 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white font-bold">M</div>
          <div>
            <div className="font-bold leading-tight">LocalBank</div>
            <div className="text-xs text-gray-400">Gestion de compte</div>
          </div>
        </div>
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-50'
              }`
            }
          >
            <span>{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
        <div className="mt-auto space-y-2 pt-4">
          <ProfileSwitcher />
          <div className="px-3 text-xs text-gray-300">100% local • aucune donnée envoyée</div>
        </div>
      </aside>

      <div className="flex-1">
        {/* Barre de navigation mobile */}
        <nav className="flex gap-1 overflow-x-auto border-b border-gray-100 bg-white p-2 md:hidden">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600'
                }`
              }
            >
              {item.icon} {item.label}
            </NavLink>
          ))}
        </nav>

        <main className="w-full p-4 md:p-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/statistiques" element={<Statistics />} />
            <Route path="/import" element={<Import />} />
            <Route path="/reglages" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
