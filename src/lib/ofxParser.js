// Parser OFX (Open Financial Exchange) — format d'export proposé par de
// nombreuses banques (BNP, Crédit Agricole, etc.).
//
// L'OFX est un dérivé SGML : les écritures sont des blocs <STMTTRN>…</STMTTRN>
// (ou sans balise fermante en SGML « pur »). Champs utiles :
//   <TRNTYPE>   DEBIT / CREDIT                 <DTPOSTED>  date AAAAMMJJ[HHMMSS]
//   <TRNAMT>    montant SIGNÉ (-67.42)         <NAME>      bénéficiaire (libellé)
//   <MEMO>      mémo / détail                  <FITID>     id unique de l'écriture
//   <CHECKNUM>  numéro de chèque
//
// On réutilise parseAmount du parser QIF (montants signés au format standard).
// Le résultat a EXACTEMENT la même forme que parseQIF :
//   { type, transactions:[{date, amount, label, memo, qifCategory, number}] }
// → l'import (déduplication, signatures, catégorisation) fonctionne à l'identique.

import { parseAmount } from './qifParser.js'

// Extrait la valeur d'une balise OFX dans un bloc. Fonctionne pour le SGML
// (valeur jusqu'à la fin de ligne / balise suivante) comme pour le XML fermé
// (<TAG>valeur</TAG>) : on s'arrête au premier '<' ou retour à la ligne.
function tagValue(block, name) {
  const m = block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, 'i'))
  return m ? m[1].trim() : ''
}

// Date OFX "AAAAMMJJHHMMSS[.xxx][+TZ]" -> ISO "YYYY-MM-DD" (on ignore l'heure).
export function parseOfxDate(raw) {
  if (!raw) return null
  const digits = String(raw).replace(/[^0-9]/g, '')
  if (digits.length < 8) return null
  const year = parseInt(digits.slice(0, 4), 10)
  const month = parseInt(digits.slice(4, 6), 10)
  const day = parseInt(digits.slice(6, 8), 10)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Détecte un contenu OFX (présence d'une en-tête OFX ou de blocs d'écritures).
export function looksLikeOFX(text) {
  return /<OFX>|<STMTTRN>|OFXHEADER:/i.test(text)
}

// Parser principal. `dayFirst` est ignoré (les dates OFX sont toujours AAAAMMJJ),
// l'option est acceptée pour une signature homogène avec parseQIF/parseCSV.
export function parseOFX(content, _opts = {}) {
  const text = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|<\/OFX>|$)/gi) || []

  const transactions = blocks.map((block) => {
    const name = tagValue(block, 'NAME')
    const memo = tagValue(block, 'MEMO')
    return {
      date: parseOfxDate(tagValue(block, 'DTPOSTED')),
      amount: parseAmount(tagValue(block, 'TRNAMT')),
      label: name || memo || '',
      memo,
      qifCategory: '',
      number: tagValue(block, 'CHECKNUM'),
    }
  })

  return {
    type: 'OFX',
    transactions: transactions.filter((t) => t.date && !Number.isNaN(t.amount)),
  }
}
