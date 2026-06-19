# LocalBank — Gestion de compte bancaire (local)

Application web **100 % locale** pour suivre ses comptes : on importe un relevé exporté
depuis sa banque (format **QIF** recommandé, CSV accepté) et l'app calcule dépenses,
revenus, charges fixes et reste à vivre. **Aucune donnée n'est envoyée sur internet** —
tout reste dans le navigateur (IndexedDB).

## Démarrage

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5173.

## Utilisation

1. **Exporter depuis sa banque** un relevé au format **QIF** (à défaut CSV).
   - Société Générale : Espace client → Compte → Télécharger les opérations → format *Logiciel (QIF)*.
2. Onglet **Importer** → déposer le fichier → vérifier l'aperçu → valider.
   Les doublons sont ignorés automatiquement, on peut donc réimporter sans risque.
3. **Tableau de bord** : synthèse du mois (revenus, dépenses, reste, source de revenu principale).
4. **Écritures** : reclasser une catégorie, marquer une **charge fixe** (📌), poser des **tags**.
5. **Statistiques** : évolution mensuelle, dépenses/revenus par type, focus charges fixes.
6. **Réglages** : créer ses catégories et tags, sauvegarder/restaurer (JSON), recatégoriser, réinitialiser.

## Sauvegarde

Les données vivent dans le navigateur. Pour les conserver / migrer vers un autre poste,
utiliser **Réglages → Exporter la sauvegarde (JSON)** puis **Restaurer** ailleurs.

## Tester rapidement

Un fichier `exemple-releve.qif` est fourni à la racine pour essayer l'import sans relevé réel.

## Stack

React + Vite • Tailwind CSS • Recharts • Dexie (IndexedDB).
