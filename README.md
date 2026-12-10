# BrainLy

BrainLy est un espace étudiant pour consulter des cours, passer des évaluations en ligne et retrouver ses résultats. Une interface d’administration locale permet de gérer les cours, les évaluations et les comptes étudiants.

## Prérequis

- Node.js 20.19 ou plus récent
- npm
- MySQL local ou distant

## Démarrage local

```bash
npm install
cp .env.example .env.local
```

Renseignez les paramètres MySQL et `BRAINLY_SESSION_SECRET` dans `.env.local`. Pour générer des évaluations et leurs analyses avec Grok, ajoutez votre clé dans `XAI_API_KEY`. Ne partagez pas ce fichier et ne le versionnez pas.

```bash
npm run dev
```

Avec la configuration MySQL locale fournie dans `.env.example`, le script `predev` initialise et démarre une base dédiée au projet. Si vous indiquez un hôte MySQL externe dans `.env.local`, cette base sera utilisée à la place.

- Espace étudiant : <http://localhost:3000/>
- Inscription et connexion : <http://localhost:3000/compte>
- Administration locale : <http://localhost:3000/admin>

L’administration est réservée au développement local dans cette version.

## Commandes

```bash
npm run dev       # serveur Next.js de développement
npm run build     # compilation de production
npm run start     # serveur Next.js de production
npm run lint      # analyse ESLint
npm run db:local  # préparation de la base MySQL locale
```

## Variables d’environnement

Voir [`.env.example`](.env.example) pour la liste des variables MySQL, de session et xAI. Les vraies valeurs doivent rester dans `.env.local` ou dans le gestionnaire de secrets de l’environnement d’hébergement.
