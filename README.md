# BrainLy

BrainLy est un espace étudiant pour consulter des cours, passer des évaluations en ligne et retrouver ses résultats. L’administration permet de gérer les cours, les évaluations et les comptes étudiants.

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
- Administration : <http://localhost:3000/admin>

En local, l’administration est accessible depuis `localhost`. En hébergement, connectez-vous avec un compte ayant le rôle `admin`.

## Commandes

```bash
npm run dev       # serveur Next.js de développement
npm run build     # compilation de production
npm run start     # serveur Next.js de production
npm run lint      # analyse ESLint
npm run db:local  # préparation de la base MySQL locale
npm run db:promote-admin -- admin@example.com  # donner le rôle admin à un compte existant
```

## Variables d’environnement

Voir [`.env.example`](.env.example) pour la liste des variables MySQL, de session et xAI. Les vraies valeurs doivent rester dans `.env.local` ou dans le gestionnaire de secrets de l’environnement d’hébergement.

## Hébergement gratuit

GitHub conserve le code et déclenche les déploiements, mais GitHub Pages ne peut pas exécuter les routes API, les sessions ni MySQL de cette application. Pour publier BrainLy, le dépôt peut être relié à [Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), qui prend en charge Next.js et les déploiements depuis GitHub. Le forfait Hobby est destiné aux projets personnels et non commerciaux.

Pour un déploiement fonctionnel :

1. Importez `Louche237/BrainLy` comme nouveau projet Vercel.
2. Créez une base MySQL compatible, par exemple un cluster [TiDB Cloud Starter](https://docs.pingcap.com/tidbcloud/select-cluster-tier/?plan=starter), puis appliquez `database/schema.sql`.
3. Créez un stockage public Vercel Blob et reliez-le au projet. Vercel ajoute alors `BLOB_READ_WRITE_TOKEN`.
4. Ajoutez les variables `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`, `DB_CONNECTION_LIMIT=4`, `BRAINLY_SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_USE_VERCEL_BLOB=true`, `XAI_API_KEY` et `XAI_MODEL` aux variables d’environnement de production.
5. Pour importer les données locales, copiez `.env.migration.example` en `.env.migration.local`, renseignez les identifiants de la base cible et le jeton Blob, puis lancez `npm run db:migrate:cloud`. Le script demande confirmation, refuse une base cible déjà remplie, copie les comptes, cours, évaluations et résultats, puis transfère les photos et supports locaux vers Blob. Il conserve les identifiants et les hachages de mots de passe.
6. Après l’import, configurez `.env.local` ou les variables Vercel avec les identifiants de la base cible. Vous pourrez ensuite promouvoir un compte déjà importé avec `npm run db:promote-admin -- adresse@example.com`.

TiDB Cloud Starter exige TLS et parle le protocole MySQL. Pour Grok, utilisez une clé xAI active et gardez-la dans les secrets de Vercel ; ne la placez pas dans GitHub.
