// Gestion des banques / comptes de l'utilisateur.
//
// Une « banque » = un compte source avec un format d'import préféré
// (ex. BNP en OFX, Société Générale en QIF). C'est plus léger qu'un profil :
// toutes les banques d'un même profil partagent les mêmes écritures (table
// `transactions`), chaque écriture étant estampillée du nom de la banque via
// son champ `account` (déjà existant). La liste vit dans localStorage et est
// isolée PAR PROFIL pour ne pas mélanger les comptes de deux personnes.
import { getActiveProfileId } from './profiles.js'

// Formats d'import gérés. `auto` = détection à partir du contenu du fichier.
export const IMPORT_FORMATS = [
  { id: 'auto', label: 'Détection automatique' },
  { id: 'qif', label: 'QIF' },
  { id: 'ofx', label: 'OFX' },
  { id: 'csv', label: 'CSV' },
]

// Banque par défaut : reprend le libellé historique du champ `account` pour ne
// pas dissocier les écritures déjà importées avant l'arrivée des banques.
const DEFAULT_BANK = { id: 'default', name: 'Compte principal', format: 'auto' }

function storageKey() {
  return `metriz-banks-${getActiveProfileId()}`
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(storageKey()) || 'null')
  } catch {
    return null
  }
}

function write(list) {
  localStorage.setItem(storageKey(), JSON.stringify(list))
}

export function getBanks() {
  const list = read()
  if (!list || !Array.isArray(list) || list.length === 0) {
    write([DEFAULT_BANK])
    return [DEFAULT_BANK]
  }
  return list
}

export function addBank(name, format = 'auto') {
  const clean = (name || '').trim()
  if (!clean) return null
  const list = getBanks()
  const id = 'b' + Date.now().toString(36)
  list.push({ id, name: clean, format })
  write(list)
  return id
}

export function updateBank(id, patch) {
  const list = getBanks().map((b) => (b.id === id ? { ...b, ...patch, id } : b))
  write(list)
}

export function deleteBank(id) {
  const list = getBanks()
  if (list.length <= 1) throw new Error('Impossible de supprimer la dernière banque.')
  write(list.filter((b) => b.id !== id))
}
