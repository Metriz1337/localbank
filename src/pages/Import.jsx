import { useState } from 'react'
import { parseQIF } from '../lib/qifParser.js'
import { parseCSV } from '../lib/csvParser.js'
import { parseOFX, looksLikeOFX } from '../lib/ofxParser.js'
import { importTransactions } from '../db/transactions.js'
import { getBanks } from '../db/banks.js'
import { SectionTitle } from '../components/ui.jsx'
import { formatMoney, formatDate } from '../lib/format.js'

// Détecte le format d'un relevé à partir de son nom et de son contenu.
function detectFormat(text, fileName) {
  if (/\.ofx$/i.test(fileName) || looksLikeOFX(text)) return 'ofx'
  if (/\.qif$/i.test(fileName) || text.trimStart().startsWith('!Type')) return 'qif'
  return 'csv'
}

// Parse selon le format (qif/ofx/csv). Tous renvoient la même forme.
function parseByFormat(format, text, { dayFirst }) {
  if (format === 'ofx') return parseOFX(text, { dayFirst })
  if (format === 'qif') return parseQIF(text, { dayFirst })
  return parseCSV(text, { dayFirst })
}

export default function Import() {
  const banks = getBanks()
  const [preview, setPreview] = useState(null) // { transactions, fileName, format }
  const [result, setResult] = useState(null) // { added, skipped }
  const [error, setError] = useState('')
  const [bankId, setBankId] = useState(banks[0].id)
  const [dayFirst, setDayFirst] = useState(true)

  const bank = banks.find((b) => b.id === bankId) || banks[0]

  async function handleFile(file) {
    setError('')
    setResult(null)
    if (!file) return
    try {
      const text = await readFileSmart(file)
      // Format de la banque sélectionnée, sinon détection automatique.
      const format = bank.format && bank.format !== 'auto' ? bank.format : detectFormat(text, file.name)
      const parsed = parseByFormat(format, text, { dayFirst })
      if (!parsed.transactions.length) {
        setError("Aucune écriture détectée. Vérifie le format du fichier et l'ordre des dates.")
        setPreview(null)
        return
      }
      setPreview({
        transactions: parsed.transactions,
        fileName: file.name,
        format: format.toUpperCase(),
      })
    } catch (e) {
      setError('Erreur de lecture : ' + e.message)
    }
  }

  async function confirmImport() {
    if (!preview) return
    const res = await importTransactions(preview.transactions, { account: bank.name })
    setResult(res)
    setPreview(null)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Importer un relevé</h1>
        <p className="mt-1 text-sm text-gray-500">
          Exporte tes écritures depuis ta banque (formats <strong>QIF</strong>, <strong>OFX</strong> ou CSV), puis
          dépose le fichier ici. Les doublons sont automatiquement ignorés.
        </p>
      </div>

      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Banque / compte</span>
            <select className="input" value={bankId} onChange={(e) => setBankId(e.target.value)}>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.format && b.format !== 'auto' ? ` (${b.format.toUpperCase()})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Ordre des dates</span>
            <select className="input" value={dayFirst ? 'jma' : 'mja'} onChange={(e) => setDayFirst(e.target.value === 'jma')}>
              <option value="jma">Jour / Mois / Année (France)</option>
              <option value="mja">Mois / Jour / Année (US)</option>
            </select>
          </label>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 py-12 text-center transition hover:border-brand-400 hover:bg-brand-50">
          <span className="text-3xl">📥</span>
          <span className="font-medium text-gray-700">Choisir un fichier .qif, .ofx ou .csv</span>
          <span className="text-xs text-gray-400">Société Générale, BNP, Boursorama… le parser s'adapte</span>
          <input
            type="file"
            accept=".qif,.ofx,.csv,.txt,.tsv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>

        {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      </div>

      {preview && (
        <div className="card space-y-4">
          <SectionTitle
            action={
              <div className="flex gap-2">
                <button className="btn-ghost" onClick={() => setPreview(null)}>
                  Annuler
                </button>
                <button className="btn-primary" onClick={confirmImport}>
                  Importer {preview.transactions.length} écritures
                </button>
              </div>
            }
          >
            Aperçu — {preview.fileName} ({preview.format})
          </SectionTitle>
          <div className="max-h-80 overflow-auto rounded-xl ring-1 ring-gray-100">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-400">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Libellé</th>
                  <th className="px-3 py-2 text-right">Montant</th>
                </tr>
              </thead>
              <tbody>
                {preview.transactions.slice(0, 100).map((t, i) => (
                  <tr key={i} className="border-t border-gray-50">
                    <td className="whitespace-nowrap px-3 py-1.5 text-gray-500">{formatDate(t.date)}</td>
                    <td className="px-3 py-1.5">{t.label}</td>
                    <td className={`px-3 py-1.5 text-right font-medium ${t.amount < 0 ? 'text-expense' : 'text-income'}`}>
                      {formatMoney(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.transactions.length > 100 && (
            <p className="text-xs text-gray-400">Aperçu limité aux 100 premières lignes.</p>
          )}
        </div>
      )}

      {result && (
        <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
          ✅ Import terminé : <strong>{result.added}</strong> écritures ajoutées,{' '}
          <strong>{result.skipped}</strong> doublons ignorés.
        </div>
      )}
    </div>
  )
}

// Lecture du fichier en tentant UTF-8 puis repli Windows-1252 (exports FR fréquents).
async function readFileSmart(file) {
  const buffer = await file.arrayBuffer()
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
  // Heuristique : présence du caractère de remplacement => mauvais décodage.
  if (utf8.includes('�')) {
    try {
      return new TextDecoder('windows-1252').decode(buffer)
    } catch {
      return utf8
    }
  }
  return utf8
}
