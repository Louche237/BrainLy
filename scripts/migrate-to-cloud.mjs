import { loadEnvConfig } from '@next/env';
import { put } from '@vercel/blob';
import { createConnection } from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const projectRoot = process.cwd();
const publicDirectory = path.join(projectRoot, 'public');
const uploadsDirectory = path.join(publicDirectory, 'uploads');
const migrationEnvPath = path.join(projectRoot, '.env.migration.local');
loadEnvConfig(projectRoot);

function parseEnvFile(contents) {
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#')) continue;
    let value = match[2];
    if (value.startsWith('"') && value.endsWith('"')) value = JSON.parse(value);
    else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    values[match[1]] = value;
  }
  return values;
}

function required(value, name) {
  if (!value) throw new Error(`Variable ${name} manquante dans .env.migration.local.`);
  return value;
}

function databaseConfig(prefix, env, defaults = {}) {
  return {
    host: required(env[`${prefix}HOST`], `${prefix}HOST`),
    port: Number(env[`${prefix}PORT`] || defaults.port || 3306),
    user: required(env[`${prefix}USER`], `${prefix}USER`),
    password: env[`${prefix}PASSWORD`] || '',
    database: required(env[`${prefix}NAME`], `${prefix}NAME`),
    ssl: env[`${prefix}SSL`] === 'false' ? undefined : {},
    timezone: 'Z',
    dateStrings: false,
  };
}

function jsonForMysql(value) {
  if (value == null || typeof value === 'string') return value;
  return JSON.stringify(value);
}

const mimeTypes = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

async function migrateUploadUrl(value, migratedUrls) {
  if (typeof value !== 'string' || !value.startsWith('/uploads/')) return value;
  if (migratedUrls.has(value)) return migratedUrls.get(value);

  const relativePath = decodeURIComponent(value.split(/[?#]/, 1)[0]).replace(/^\/+/, '');
  const filePath = path.resolve(publicDirectory, relativePath);
  if (!filePath.startsWith(`${uploadsDirectory}${path.sep}`)) {
    throw new Error('Un chemin de fichier local invalide a été trouvé dans la base.');
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[extension];
  if (!contentType) throw new Error(`Format de fichier non pris en charge pour ${path.basename(filePath)}.`);
  const file = await readFile(filePath);
  const blob = await put(relativePath, file, {
    access: 'public',
    addRandomSuffix: true,
    contentType,
  });
  migratedUrls.set(value, blob.url);
  return blob.url;
}

const source = databaseConfig('DB_', process.env, { port: 3307 });
let migrationEnv;
try {
  migrationEnv = parseEnvFile(await readFile(migrationEnvPath, 'utf8'));
} catch {
  throw new Error('Créez .env.migration.local depuis .env.migration.example et renseignez les accès de la base cible et le jeton Blob.');
}

const target = databaseConfig('CLOUD_DB_', migrationEnv);
required(target.password, 'CLOUD_DB_PASSWORD');
const blobToken = required(migrationEnv.BLOB_READ_WRITE_TOKEN, 'BLOB_READ_WRITE_TOKEN');
if (blobToken.includes('replace-with')) throw new Error('Remplacez le jeton Blob fictif dans .env.migration.local.');
process.env.BLOB_READ_WRITE_TOKEN = blobToken;

if (source.host.toLowerCase() === target.host.toLowerCase() && source.port === target.port && source.database === target.database) {
  throw new Error('La base source et la base cible doivent être différentes.');
}

const sourceConnection = await createConnection(source);
let targetConnection;
try {
  targetConnection = await createConnection(target);
  const tableNames = ['students', 'courses', 'evaluations', 'questions', 'scores'];
  const counts = {};
  for (const table of tableNames) {
    const [[row]] = await sourceConnection.query(`SELECT COUNT(*) AS count FROM \`${table}\``);
    counts[table] = Number(row.count);
  }

  const targetCounts = {};
  for (const table of tableNames) {
    const [[row]] = await targetConnection.query(`SELECT COUNT(*) AS count FROM \`${table}\``);
    targetCounts[table] = Number(row.count);
  }
  const allowedSeedIds = new Set(['course-algorithmes', 'course-structures']);
  const [targetCourses] = await targetConnection.query('SELECT id FROM courses');
  const targetHasOnlySeeds = targetCourses.every((course) => allowedSeedIds.has(course.id));
  if (targetCounts.students || targetCounts.evaluations || targetCounts.questions || targetCounts.scores || !targetHasOnlySeeds) {
    throw new Error('La base cible contient déjà des données. La migration s’arrête sans rien modifier.');
  }

  const confirmed = process.argv.includes('--yes');
  if (!confirmed) {
    if (!input.isTTY) throw new Error('Relancez avec --yes après avoir vérifié la base cible et les comptes ci-dessous.');
    const prompt = readline.createInterface({ input, output });
    const answer = await prompt.question(
      `Copier ${counts.students} comptes, ${counts.courses} cours, ${counts.evaluations} évaluations et ${counts.scores} résultats vers ${target.host}/${target.database} ? (oui/non) `,
    );
    prompt.close();
    if (answer.trim().toLowerCase() !== 'oui') throw new Error('Migration annulée.');
  }

  const [students] = await sourceConnection.query(
    'SELECT id, first_name, last_name, email, class_name, password_hash, avatar_url, role, created_at FROM students',
  );
  const [courses] = await sourceConnection.query(
    'SELECT id, title, subject, description, notions, resource_url, resource_name, resource_type, created_at FROM courses',
  );
  const [evaluations] = await sourceConnection.query(
    'SELECT id, link_id, title, subject, notions, duration, status, created_at FROM evaluations',
  );
  const [questions] = await sourceConnection.query(
    'SELECT id, evaluation_id, position, question_text, options, correct_option FROM questions',
  );
  const [answerColumn] = await sourceConnection.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'answers'",
    [source.database],
  );
  const answerField = answerColumn.length ? 'answers' : 'NULL AS answers';
  const [scores] = await sourceConnection.query(
    `SELECT id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, ${answerField}, completed_at FROM scores`,
  );

  const migratedUrls = new Map();
  for (const student of students) student.avatar_url = await migrateUploadUrl(student.avatar_url, migratedUrls);
  for (const course of courses) course.resource_url = await migrateUploadUrl(course.resource_url, migratedUrls);

  await targetConnection.beginTransaction();
  try {
    await targetConnection.query("DELETE FROM courses WHERE id IN ('course-algorithmes', 'course-structures')");
    for (const student of students) {
      await targetConnection.execute(
        'INSERT INTO students (id, first_name, last_name, email, class_name, password_hash, avatar_url, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [student.id, student.first_name, student.last_name, student.email, student.class_name, student.password_hash, student.avatar_url, student.role, student.created_at],
      );
    }
    for (const course of courses) {
      await targetConnection.execute(
        'INSERT INTO courses (id, title, subject, description, notions, resource_url, resource_name, resource_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [course.id, course.title, course.subject, course.description, jsonForMysql(course.notions), course.resource_url, course.resource_name, course.resource_type, course.created_at],
      );
    }
    for (const evaluation of evaluations) {
      await targetConnection.execute(
        'INSERT INTO evaluations (id, link_id, title, subject, notions, duration, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [evaluation.id, evaluation.link_id, evaluation.title, evaluation.subject, jsonForMysql(evaluation.notions), evaluation.duration, evaluation.status, evaluation.created_at],
      );
    }
    for (const question of questions) {
      await targetConnection.execute(
        'INSERT INTO questions (id, evaluation_id, position, question_text, options, correct_option) VALUES (?, ?, ?, ?, ?, ?)',
        [question.id, question.evaluation_id, question.position, question.question_text, jsonForMysql(question.options), question.correct_option],
      );
    }
    for (const score of scores) {
      await targetConnection.execute(
        'INSERT INTO scores (id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, answers, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [score.id, score.evaluation_id, score.student_id, score.student_name, score.student_email, score.student_class, score.score, score.total_questions, jsonForMysql(score.answers), score.completed_at],
      );
    }
    await targetConnection.commit();
  } catch (error) {
    await targetConnection.rollback();
    throw error;
  }

  console.log(`Migration terminée : ${students.length} comptes, ${courses.length} cours, ${evaluations.length} évaluations et ${scores.length} résultats.`);
  console.log('Les mots de passe ont été copiés sous forme de hachages. Les fichiers locaux référencés ont été transférés vers Vercel Blob.');
} finally {
  await Promise.all([sourceConnection.end(), targetConnection?.end()]);
}
