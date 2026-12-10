import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { access, mkdir, readFile, readdir, rmdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConnection } from 'mysql2/promise';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(projectRoot, '.env.local');
let existingEnv = '';
try { existingEnv = await readFile(envPath, 'utf8'); } catch { /* new local configuration */ }
const localConfigValue = (key) => existingEnv.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.trim();
const configuredHost = process.env.DB_HOST || localConfigValue('DB_HOST');
const configuredPort = process.env.DB_PORT || localConfigValue('DB_PORT');
const configuredName = process.env.DB_NAME || localConfigValue('DB_NAME');
const configuredUser = process.env.DB_USER || localConfigValue('DB_USER');
const usesManagedLocalDb = configuredHost === '127.0.0.1' && configuredPort === '3307' && configuredName === 'brainly' && configuredUser === 'brainly';
if (configuredHost && !usesManagedLocalDb) {
  console.log('Une configuration MySQL externe est active; aucun serveur local n’a été démarré.');
  process.exit(0);
}

const dataDirectory = process.env.BRAINLY_MYSQL_DIR || localConfigValue('BRAINLY_MYSQL_DIR') || path.join(os.tmpdir(), 'brainly-mysql-brainly');
const socketPath = path.join(dataDirectory, 'mysql.sock');
const schemaPath = path.join(projectRoot, 'database', 'schema.sql');
const databasePort = 3307;

async function canConnect() {
  try {
    const connection = await createConnection({ host: '127.0.0.1', port: databasePort, user: 'root', password: '' });
    await connection.end();
    return true;
  } catch {
    return false;
  }
}

await mkdir(path.dirname(dataDirectory), { recursive: true });
try {
  await access(path.join(dataDirectory, 'mysql'));
} catch {
  try {
    if ((await readdir(dataDirectory)).length === 0) await rmdir(dataDirectory);
  } catch { /* a first-time install has no data directory yet */ }
  execFileSync('mysqld', [
    '--no-defaults', '--initialize-insecure', '--innodb-buffer-pool-size=64M', '--innodb-redo-log-capacity=64M',
    `--datadir=${dataDirectory}`,
  ], { stdio: 'inherit' });
}

if (!(await canConnect())) {
  const child = spawn('mysqld', [
    '--no-defaults',
    '--innodb-buffer-pool-size=64M',
    '--innodb-redo-log-capacity=64M',
    '--max-connections=32',
    '--mysqlx=OFF',
    `--datadir=${dataDirectory}`,
    `--socket=${socketPath}`,
    `--port=${databasePort}`,
    '--bind-address=127.0.0.1',
    `--pid-file=${path.join(dataDirectory, 'mysql.pid')}`,
    `--log-error=${path.join(dataDirectory, 'mysql.log')}`,
  ], { detached: true, stdio: 'ignore' });
  child.unref();
}

let rootConnection;
for (let attempt = 0; attempt < 60; attempt += 1) {
  try {
    rootConnection = await createConnection({ host: '127.0.0.1', port: databasePort, user: 'root', password: '', multipleStatements: true });
    break;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
if (!rootConnection) throw new Error(`MySQL ne répond pas sur le port local ${databasePort}. Consultez data/mysql/mysql.log.`);

const existingDbPassword = localConfigValue('DB_PASSWORD');
const dbPassword = existingDbPassword || randomBytes(24).toString('hex');
const sessionSecret = localConfigValue('BRAINLY_SESSION_SECRET') || randomBytes(48).toString('hex');

try {
  await rootConnection.query(await readFile(schemaPath, 'utf8'));
  await ensureAnswersColumn(rootConnection);
  await migrateLegacyJson(rootConnection);
  await rootConnection.query("CREATE USER IF NOT EXISTS 'brainly'@'127.0.0.1' IDENTIFIED BY ?", [dbPassword]);
  await rootConnection.query("ALTER USER 'brainly'@'127.0.0.1' IDENTIFIED BY ?", [dbPassword]);
  await rootConnection.query("CREATE USER IF NOT EXISTS 'brainly'@'localhost' IDENTIFIED BY ?", [dbPassword]);
  await rootConnection.query("ALTER USER 'brainly'@'localhost' IDENTIFIED BY ?", [dbPassword]);
  await rootConnection.query("GRANT SELECT, INSERT, UPDATE, DELETE ON brainly.* TO 'brainly'@'127.0.0.1'");
  await rootConnection.query("GRANT SELECT, INSERT, UPDATE, DELETE ON brainly.* TO 'brainly'@'localhost'");
} finally {
  await rootConnection.end();
}

const preservedLines = existingEnv.split(/\r?\n/).filter((line) => !/^(DB_HOST|DB_PORT|DB_NAME|DB_USER|DB_PASSWORD|BRAINLY_SESSION_SECRET|BRAINLY_MYSQL_DIR)=/.test(line));
const localConfig = [
  ...preservedLines.filter(Boolean),
  'DB_HOST=127.0.0.1',
  `DB_PORT=${databasePort}`,
  'DB_NAME=brainly',
  'DB_USER=brainly',
  `DB_PASSWORD=${dbPassword}`,
  `BRAINLY_SESSION_SECRET=${sessionSecret}`,
  `BRAINLY_MYSQL_DIR=${dataDirectory}`,
];
if (!/^XAI_API_KEY=/m.test(existingEnv)) localConfig.push('XAI_API_KEY=');
if (!/^XAI_MODEL=/m.test(existingEnv)) localConfig.push('XAI_MODEL=grok-4.7');
await writeFile(envPath, `${localConfig.join('\n')}\n`, { mode: 0o600 });

console.log(`Base MySQL brainly prête sur 127.0.0.1:${databasePort}.`);
console.log('Configuration locale écrite dans .env.local (ignoré par Git).');

async function ensureAnswersColumn(connection) {
  const [columns] = await connection.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'brainly' AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'answers'",
  );
  if (!columns.length) await connection.query('ALTER TABLE brainly.scores ADD COLUMN answers JSON NULL');
}

async function migrateLegacyJson(connection) {
  let legacy;
  try {
    legacy = JSON.parse(await readFile(path.join(projectRoot, 'data', 'brainly.json'), 'utf8'));
  } catch {
    return;
  }

  for (const user of legacy.users ?? []) {
    await connection.query(
      `INSERT IGNORE INTO students (id, first_name, last_name, email, class_name, password_hash, avatar_url, role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, user.firstName || '', user.lastName || '', user.email, user.className || '', user.passwordHash,
        user.avatarUrl || null, user.role === 'admin' ? 'admin' : 'student'],
    );
  }

  for (const course of legacy.courses ?? []) {
    await connection.query(
      `INSERT IGNORE INTO courses (id, title, subject, description, notions, resource_url, resource_name, resource_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [course.id, course.title, course.subject, course.content || '', JSON.stringify(course.notions ?? []),
        course.resourceUrl || null, course.resourceName || null, course.resourceType || null],
    );
  }

  for (const evaluation of legacy.evaluations ?? []) {
    await connection.query(
      `INSERT IGNORE INTO evaluations (id, link_id, title, subject, notions, duration, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [evaluation.id, evaluation.linkId || evaluation.id, evaluation.title, evaluation.subject,
        JSON.stringify(evaluation.notions ?? []), evaluation.duration, evaluation.status || 'active'],
    );
    for (const [position, question] of (evaluation.questions ?? []).entries()) {
      await connection.query(
        `INSERT IGNORE INTO questions (id, evaluation_id, position, question_text, options, correct_option)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [question.id || randomBytes(16).toString('hex'), evaluation.id, position, question.text,
          JSON.stringify(question.options ?? []), Number(question.correctOption) || 0],
      );
    }
  }

  for (const score of legacy.scores ?? []) {
    await connection.query(
      `INSERT IGNORE INTO scores (id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [score.id, score.evaluationId, score.studentId, score.studentName || '', score.studentEmail || '',
        score.studentClass || '', score.score || 0, score.totalQuestions || 0,
        score.completedAt ? new Date(score.completedAt) : new Date()],
    );
  }
}
