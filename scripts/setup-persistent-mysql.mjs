import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(projectRoot, '.env.local');
const schemaPath = path.join(projectRoot, 'database', 'schema.sql');
const existingEnv = await readFile(envPath, 'utf8');
const localConfigValue = (key) => existingEnv.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim();

const source = {
  host: localConfigValue('DB_HOST'),
  port: Number(localConfigValue('DB_PORT') || 3307),
  user: localConfigValue('DB_USER'),
  password: localConfigValue('DB_PASSWORD'),
  database: localConfigValue('DB_NAME') || 'brainly',
  allowPublicKeyRetrieval: true,
};
if (!source.host || !source.user || !source.password) {
  throw new Error('La configuration de la base actuelle est incomplète dans .env.local.');
}

const appUser = `brainly_app_${randomBytes(4).toString('hex')}`;
const appPassword = randomBytes(24).toString('hex');
const appSql = [
  'CREATE DATABASE IF NOT EXISTS brainly CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
  `CREATE USER '${appUser}'@'127.0.0.1' IDENTIFIED BY '${appPassword}';`,
  `GRANT SELECT, INSERT, UPDATE, DELETE ON brainly.* TO '${appUser}'@'127.0.0.1';`,
  await readFile(schemaPath, 'utf8'),
  "SET @brainly_answers_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'brainly' AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'answers');",
  "SET @brainly_answers_migration = IF(@brainly_answers_exists = 0, 'ALTER TABLE scores ADD COLUMN answers JSON NULL', 'SELECT 1');",
  'PREPARE brainly_answers_stmt FROM @brainly_answers_migration;',
  'EXECUTE brainly_answers_stmt;',
  'DEALLOCATE PREPARE brainly_answers_stmt;',
].join('\n');

console.log('Une authentification administrateur système est requise pour activer MySQL et créer la base persistante.');
const authorization = spawnSync('sudo', ['-v'], { stdio: 'inherit' });
if (authorization.status !== 0) throw new Error('Autorisation sudo indisponible. Aucun changement de base n’a été effectué.');

const service = spawnSync('sudo', ['systemctl', 'enable', '--now', 'mysql'], { stdio: 'inherit' });
if (service.status !== 0) throw new Error('Le service MySQL système n’a pas pu démarrer.');

const bootstrap = spawnSync('sudo', ['mysql', '--protocol=socket'], {
  input: appSql,
  encoding: 'utf8',
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (bootstrap.status !== 0) throw new Error('La base brainly et son utilisateur applicatif n’ont pas pu être créés.');

const target = await mysql.createPool({
  host: '127.0.0.1',
  port: 3306,
  user: appUser,
  password: appPassword,
  database: 'brainly',
  allowPublicKeyRetrieval: true,
  timezone: 'Z',
  connectionLimit: 4,
});
const sourcePool = await mysql.createPool({ ...source, connectionLimit: 4, timezone: 'Z' });

const [students] = await sourcePool.query('SELECT id, first_name, last_name, email, class_name, password_hash, avatar_url, role, created_at FROM students');
const [courses] = await sourcePool.query('SELECT id, title, subject, description, notions, resource_url, resource_name, resource_type, created_at FROM courses');
const [evaluations] = await sourcePool.query('SELECT id, link_id, title, subject, notions, duration, status, created_at FROM evaluations');
const [questions] = await sourcePool.query('SELECT id, evaluation_id, position, question_text, options, correct_option FROM questions');
const [sourceAnswerColumn] = await sourcePool.query(
  "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'answers'",
  [source.database],
);
const answerField = sourceAnswerColumn.length ? 'answers' : 'NULL AS answers';
const [scores] = await sourcePool.query(`SELECT id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, ${answerField}, completed_at FROM scores`);

const connection = await target.getConnection();
try {
  await connection.beginTransaction();
  for (const row of students) {
    await connection.execute(
      `INSERT IGNORE INTO students (id, first_name, last_name, email, class_name, password_hash, avatar_url, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.id, row.first_name, row.last_name, row.email, row.class_name, row.password_hash, row.avatar_url, row.role, row.created_at],
    );
  }
  for (const row of courses) {
    await connection.execute(
      `INSERT IGNORE INTO courses (id, title, subject, description, notions, resource_url, resource_name, resource_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.id, row.title, row.subject, row.description, JSON.stringify(row.notions), row.resource_url, row.resource_name, row.resource_type, row.created_at],
    );
  }
  for (const row of evaluations) {
    await connection.execute(
      `INSERT IGNORE INTO evaluations (id, link_id, title, subject, notions, duration, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.id, row.link_id, row.title, row.subject, JSON.stringify(row.notions), row.duration, row.status, row.created_at],
    );
  }
  for (const row of questions) {
    await connection.execute(
      `INSERT IGNORE INTO questions (id, evaluation_id, position, question_text, options, correct_option)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [row.id, row.evaluation_id, row.position, row.question_text, JSON.stringify(row.options), row.correct_option],
    );
  }
  for (const row of scores) {
    await connection.execute(
      `INSERT IGNORE INTO scores (id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, answers, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.id, row.evaluation_id, row.student_id, row.student_name, row.student_email, row.student_class, row.score, row.total_questions,
        row.answers == null ? null : typeof row.answers === 'string' ? row.answers : JSON.stringify(row.answers), row.completed_at],
    );
  }
  await connection.commit();
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  connection.release();
  await Promise.all([sourcePool.end(), target.end()]);
}

const preservedLines = existingEnv.split(/\r?\n/).filter((line) => !/^(DB_HOST|DB_PORT|DB_NAME|DB_USER|DB_PASSWORD|BRAINLY_MYSQL_DIR)=/.test(line));
await writeFile(envPath, `${[
  ...preservedLines.filter(Boolean),
  'DB_HOST=127.0.0.1',
  'DB_PORT=3306',
  'DB_NAME=brainly',
  `DB_USER=${appUser}`,
  `DB_PASSWORD=${appPassword}`,
  ...(existingEnv.match(/^XAI_API_KEY=.*$/m) ? [] : ['XAI_API_KEY=']),
  ...(existingEnv.match(/^XAI_MODEL=.*$/m) ? [] : ['XAI_MODEL=grok-4.7']),
].join('\n')}\n`, { mode: 0o600 });

console.log(`MySQL persistant prêt; ${students.length} comptes, ${courses.length} cours, ${evaluations.length} évaluations et ${scores.length} résultats migrés.`);
console.log('Redémarrez Next.js pour qu’il utilise le nouveau serveur MySQL.');
