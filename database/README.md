# Configuration locale

`npm run db:local` démarre un MySQL limité à `127.0.0.1:3307`, crée la base `brainly`, les tables et le compte applicatif, puis importe les données présentes dans `data/brainly.json`. Le JSON d’origine est conservé comme sauvegarde. Les identifiants sont écrits dans `.env.local`, qui est ignoré par Git. `npm run dev` et `npm start` préparent aussi cette base automatiquement lorsqu’ils utilisent sa configuration locale; relancez-les après un redémarrage de la machine.

Le serveur MySQL système de cette machine est confiné aux répertoires gérés par l’administrateur. La commande locale utilise donc `/tmp/brainly-mysql-brainly` pour ses fichiers. Pour conserver les données après le nettoyage de `/tmp` par le système, configurez `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` et `DB_PASSWORD` dans `.env.local` vers un serveur MySQL avec un stockage persistant, puis exécutez `database/schema.sql` avec un compte qui peut créer la base et ses tables.

Pour basculer vers le MySQL système de cette machine, lancez `npm run db:persistent` dans un terminal interactif. Le script demande l’autorisation `sudo`, active MySQL, crée un utilisateur limité à la base `brainly`, importe les données de l’instance locale et met à jour `.env.local`. Redémarrez ensuite Next.js. L’instance temporaire est laissée active jusqu’à ce que le basculement soit vérifié.

Les informations de cours, comptes, évaluations, questions et résultats sont stockées dans MySQL. Les PDF, images et photos restent des fichiers dans `public/uploads`.

## Génération et analyse avec Grok

BrainLy utilise l’API xAI pour générer des QCM et analyser les résultats depuis le tableau de bord administrateur. Ajoutez une clé API xAI à `XAI_API_KEY` dans `.env.local`, puis redémarrez Next.js. Le modèle par défaut est `grok-4.7`; vous pouvez le remplacer avec `XAI_MODEL`.

Les soumissions conservent désormais le choix fait pour chaque question. Pour ajouter cette colonne à une base MySQL persistante déjà créée, exécutez une fois `npm run db:migrate:ai` dans un terminal. La commande demande l’autorisation administrateur du système pour faire évoluer le schéma MySQL. Les résultats déjà enregistrés avant cette migration restent disponibles, mais leurs choix de réponse ne peuvent pas être reconstitués.

Les appels à Grok sont effectués côté serveur et ne sont pas stockés par l’API xAI. La génération transmet le titre, la matière, les notions et le nombre de questions demandées. L’analyse transmet le titre, la matière, les notions, le texte et les choix des questions, ainsi que des résultats agrégés (réussites, erreurs, réponses ignorées et répartition des choix). Les noms, adresses courriel et classes des étudiants ne sont pas transmis. Les statistiques exactes sont calculées par BrainLy dans MySQL; l’analyse textuelle est générée à la demande dans l’interface administrateur locale.

Si l’administration est ouverte sur `localhost` mais que les étudiants doivent ouvrir les liens depuis d’autres appareils, définissez `NEXT_PUBLIC_APP_URL` sur l’adresse réseau ou le domaine qu’ils peuvent joindre.
