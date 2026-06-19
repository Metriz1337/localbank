// Gestion des profils. Chaque profil = une base IndexedDB isolée. Cela permet de
// partager l'application : un ami crée son propre profil vierge sans hériter de
// tes catégories / tags. Le profil "default" pointe vers la base historique
// ("metriz-bank") : les données existantes sont donc préservées telles quelles.
import Dexie from 'dexie'

const LIST_KEY = 'metriz-profiles'
const ACTIVE_KEY = 'metriz-active-profile'

export const DEFAULT_PROFILE_ID = 'default'

function readList() {
  try {
    return JSON.parse(localStorage.getItem(LIST_KEY) || 'null')
  } catch {
    return null
  }
}

function writeList(list) {
  localStorage.setItem(LIST_KEY, JSON.stringify(list))
}

export function getProfiles() {
  let list = readList()
  if (!list || !Array.isArray(list) || list.length === 0) {
    list = [{ id: DEFAULT_PROFILE_ID, name: 'Mon profil' }]
    writeList(list)
  }
  return list
}

export function getActiveProfileId() {
  const id = localStorage.getItem(ACTIVE_KEY)
  const list = getProfiles()
  return list.some((p) => p.id === id) ? id : DEFAULT_PROFILE_ID
}

export function getActiveProfile() {
  const id = getActiveProfileId()
  return getProfiles().find((p) => p.id === id)
}

// Nom de la base IndexedDB pour un profil. Le profil par défaut conserve le nom
// historique pour ne pas perdre les données déjà enregistrées.
export function dbNameForProfile(id) {
  return id === DEFAULT_PROFILE_ID ? 'metriz-bank' : `metriz-bank-${id}`
}

export function activeDbName() {
  return dbNameForProfile(getActiveProfileId())
}

export function createProfile(name) {
  const list = getProfiles()
  const id = 'p' + Date.now().toString(36)
  list.push({ id, name: (name || '').trim() || 'Nouveau profil' })
  writeList(list)
  return id
}

export function renameProfile(id, name) {
  const list = getProfiles().map((p) => (p.id === id ? { ...p, name: (name || '').trim() || p.name } : p))
  writeList(list)
}

// Supprime un profil et sa base. Impossible de supprimer le profil actif ou le
// dernier profil restant.
export async function deleteProfile(id) {
  const list = getProfiles()
  if (list.length <= 1) throw new Error('Impossible de supprimer le dernier profil.')
  if (id === getActiveProfileId()) throw new Error('Bascule sur un autre profil avant de le supprimer.')
  writeList(list.filter((p) => p.id !== id))
  await Dexie.delete(dbNameForProfile(id))
}

// Bascule de profil : on recharge la page pour réinitialiser proprement la base
// et tous les hooks de données.
export function switchProfile(id) {
  localStorage.setItem(ACTIVE_KEY, id)
  window.location.reload()
}
