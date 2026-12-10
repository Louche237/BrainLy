import { loadEnvConfig } from '@next/env';
import { createConnection } from 'mysql2/promise';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

loadEnvConfig(process.cwd());

const emailArgument = process.argv[2]?.trim().toLowerCase();
const prompt = emailArgument ? null : readline.createInterface({ input, output });
const email = emailArgument || (await prompt.question('Adresse mail du compte à promouvoir en administrateur : ')).trim().toLowerCase();
prompt?.close();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Adresse mail invalide.');
for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
  if (!process.env[key]) throw new Error(`Variable ${key} manquante dans .env.local.`);
}

const connection = await createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL === 'true' ? {} : undefined,
});

try {
  const [users] = await connection.execute('SELECT id FROM students WHERE email = ? LIMIT 1', [email]);
  if (!Array.isArray(users) || users.length === 0) {
    throw new Error('Compte introuvable. Créez-le d’abord depuis la page d’inscription.');
  }
  await connection.execute('UPDATE students SET role = \'admin\' WHERE email = ?', [email]);
  console.log(`Le compte ${email} peut maintenant accéder à l’administration.`);
} finally {
  await connection.end();
}
