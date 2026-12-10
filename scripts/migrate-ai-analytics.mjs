import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

const env = await readFile('.env.local', 'utf8');
const value = (key) => env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim();
const database = value('DB_NAME') || 'brainly';
const connection = await mysql.createConnection({
  host: value('DB_HOST'),
  port: Number(value('DB_PORT') || 3306),
  user: value('DB_USER'),
  password: value('DB_PASSWORD'),
  database,
  allowPublicKeyRetrieval: true,
});

let needsMigration = false;
try {
  const [columns] = await connection.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'answers'",
    [database],
  );
  needsMigration = columns.length === 0;
} finally {
  await connection.end();
}

if (!needsMigration) {
  console.log('La base contient déjà le stockage des réponses.');
  process.exit(0);
}

console.log('Une authentification administrateur système est requise pour ajouter la colonne des réponses à MySQL.');
const authorization = spawnSync('sudo', ['-v'], { stdio: 'inherit' });
if (authorization.status !== 0) throw new Error('Autorisation sudo indisponible. La migration MySQL n’a pas été effectuée.');

const migration = spawnSync('sudo', ['mysql', '--protocol=socket', database], {
  input: 'ALTER TABLE scores ADD COLUMN answers JSON NULL;\n',
  encoding: 'utf8',
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (migration.status !== 0) throw new Error('La migration de stockage des réponses a échoué.');
console.log('Migration terminée : les nouvelles copies d’évaluation conserveront leurs réponses question par question.');
