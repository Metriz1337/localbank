# LocalBank — Gestion de compte bancaire (local)

Application web **100 % locale** pour suivre ses comptes : on importe un relevé exporté
depuis sa banque (formats **QIF**, **OFX** ou CSV) et l'app calcule dépenses, revenus,
charges fixes et reste à vivre. On peut gérer **plusieurs banques** (ex. BNP en OFX,
Société Générale en QIF) et filtrer chaque écran par banque. **Aucune donnée n'est envoyée
sur internet** — tout reste dans le navigateur (IndexedDB).

## Démarrage

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5173.

## Utilisation

1. **Exporter depuis sa banque** un relevé au format **QIF**, **OFX** (à défaut CSV).
   - Société Générale : Espace client → Compte → Télécharger les opérations → format *Logiciel (QIF)*.
   - De nombreuses banques (BNP, Crédit Agricole…) proposent l'export **OFX** (parfois nommé *Money*).
2. *(Optionnel)* **Réglages → Banques & comptes** : ajouter chaque banque avec son format d'export.
   Supprimer une banque purge ses écritures ; le format auto-détecté reste utilisé si on n'en choisit pas.
3. Onglet **Importer** → choisir la banque → déposer le fichier → vérifier l'aperçu → valider.
   Les doublons sont ignorés automatiquement (par banque), on peut donc réimporter sans risque.
4. **Tableau de bord** : synthèse (revenus, dépenses, reste, source de revenu principale),
   filtrable par **banque** et par **mois**.
5. **Écritures** : reclasser une catégorie, marquer une **charge fixe** (📌), poser des **tags** ;
   les choix se propagent aux écritures du même commerçant et aux imports suivants.
6. **Statistiques** : évolution mensuelle, dépenses/revenus par type, focus charges fixes — par banque.
7. **Réglages** : profils, banques, catégories et tags, sauvegarde/restauration (JSON), recatégorisation, reset.

## Sauvegarde

Les données vivent dans le navigateur. Pour les conserver / migrer vers un autre poste,
utiliser **Réglages → Exporter la sauvegarde (JSON)** puis **Restaurer** ailleurs.

## Tester rapidement

Un fichier `exemple-releve.qif` est fourni à la racine pour essayer l'import sans relevé réel.

## Stack

React + Vite • Tailwind CSS • Recharts • Dexie (IndexedDB).
