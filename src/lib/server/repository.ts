import { randomUUID } from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { AccessRequest, Course, Evaluation, Question, Score, User } from '@/types';
import { dateToIso, getPool, parseJsonArray, selectRows } from './db';

export interface StoredUser extends User {
  passwordHash: string;
  avatarUrl?: string;
}

type UserRow = RowDataPacket & {
  id: string; first_name: string; last_name: string; email: string; class_name: string;
  password_hash: string; avatar_url: string | null; role: User['role'];
};

type CourseRow = RowDataPacket & {
  id: string; title: string; subject: string; description: string; notions: unknown;
  resource_url: string | null; resource_name: string | null; resource_type: Course['resourceType'];
};

type EvaluationRow = RowDataPacket & {
  id: string; link_id: string; title: string; subject: string; notions: unknown;
  duration: number; status: Evaluation['status']; created_at: Date | string;
};

type QuestionRow = RowDataPacket & {
  id: string; question_text: string; options: unknown; correct_option: number;
};

type ScoreRow = RowDataPacket & {
  id: string; evaluation_id: string; evaluation_title?: string; student_id: string;
  student_name: string; student_email: string; student_class: string;
  score: number; total_questions: number; answers?: unknown; completed_at: Date | string;
};

export interface EvaluationAnalytics {
  evaluation: { title: string; subject: string; notions: string[] };
  participants: number;
  answerRecords: number;
  averageScore: number;
  averagePercentage: number;
  scoreDistribution: { range: string; count: number }[];
  questions: {
    text: string;
    options: string[];
    correctOption: number;
    responses: number;
    recordedParticipants: number;
    correctResponses: number;
    incorrectResponses: number;
    skippedResponses: number;
    successRate: number;
    optionCounts: number[];
  }[];
}

function mapUser(row: UserRow): StoredUser {
  const firstName = row.first_name;
  const lastName = row.last_name;
  return {
    id: row.id,
    firstName,
    lastName,
    name: `${firstName} ${lastName}`,
    email: row.email,
    className: row.class_name,
    role: row.role,
    passwordHash: row.password_hash,
    avatarUrl: row.avatar_url || undefined,
  };
}

function mapCourse(row: CourseRow): Course {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    content: row.description,
    notions: parseJsonArray(row.notions),
    resourceUrl: row.resource_url || undefined,
    resourceName: row.resource_name || undefined,
    resourceType: row.resource_type || undefined,
  };
}

function mapScore(row: ScoreRow): Score {
  return {
    id: row.id,
    evaluationId: row.evaluation_id,
    evaluationTitle: row.evaluation_title || 'Évaluation',
    studentId: row.student_id,
    studentName: row.student_name,
    studentEmail: row.student_email,
    studentClass: row.student_class,
    score: row.score,
    totalQuestions: row.total_questions,
    completedAt: dateToIso(row.completed_at),
  };
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const rows = await selectRows<UserRow>(
    'SELECT id, first_name, last_name, email, class_name, password_hash, avatar_url, role FROM students WHERE email = ? LIMIT 1',
    [email],
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const rows = await selectRows<UserRow>(
    'SELECT id, first_name, last_name, email, class_name, password_hash, avatar_url, role FROM students WHERE id = ? LIMIT 1',
    [id],
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function createStudent(input: {
  firstName: string; lastName: string; email: string; className: string; passwordHash: string;
}): Promise<StoredUser> {
  const id = randomUUID();
  await getPool().execute(
    'INSERT INTO students (id, first_name, last_name, email, class_name, password_hash) VALUES (?, ?, ?, ?, ?, ?)',
    [id, input.firstName, input.lastName, input.email, input.className, input.passwordHash],
  );
  const user = await findUserById(id);
  if (!user) throw new Error('Le compte étudiant n’a pas pu être relu après sa création.');
  return user;
}

export async function updateStudentProfile(
  id: string,
  input: { firstName: string; lastName: string; className: string; avatarUrl?: string },
): Promise<StoredUser | null> {
  await getPool().execute(
    'UPDATE students SET first_name = ?, last_name = ?, class_name = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?',
    [input.firstName, input.lastName, input.className, input.avatarUrl ?? null, id],
  );
  return findUserById(id);
}

export async function listCourses(): Promise<Course[]> {
  const rows = await selectRows<CourseRow>(
    'SELECT id, title, subject, description, notions, resource_url, resource_name, resource_type FROM courses ORDER BY created_at DESC',
  );
  return rows.map(mapCourse);
}

export async function insertCourse(course: Course): Promise<void> {
  await getPool().execute(
    'INSERT INTO courses (id, title, subject, description, notions, resource_url, resource_name, resource_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [course.id, course.title, course.subject, course.content, JSON.stringify(course.notions), course.resourceUrl ?? null, course.resourceName ?? null, course.resourceType ?? null],
  );
}

export async function listStudentScores(studentId: string): Promise<Score[]> {
  const rows = await selectRows<ScoreRow>(
    `SELECT s.id, s.evaluation_id, e.title AS evaluation_title, s.student_id, s.student_name,
      s.student_email, s.student_class, s.score, s.total_questions, s.completed_at
     FROM scores s JOIN evaluations e ON e.id = s.evaluation_id
     WHERE s.student_id = ? ORDER BY s.completed_at DESC`,
    [studentId],
  );
  return rows.map(mapScore);
}

export async function getAdminOverview(): Promise<{
  evaluations: Evaluation[]; scores: Score[]; requests: AccessRequest[]; students: User[]; courses: Course[];
}> {
  const [evaluationRows, questionRows, scoreRows, studentRows, courses] = await Promise.all([
    selectRows<EvaluationRow>('SELECT id, link_id, title, subject, notions, duration, status, created_at FROM evaluations ORDER BY created_at DESC'),
    selectRows<QuestionRow>('SELECT q.id, q.evaluation_id, q.question_text, q.options, q.correct_option FROM questions q JOIN evaluations e ON e.id = q.evaluation_id ORDER BY q.evaluation_id, q.position'),
    selectRows<ScoreRow>(
      `SELECT s.id, s.evaluation_id, e.title AS evaluation_title, s.student_id, s.student_name,
       s.student_email, s.student_class, s.score, s.total_questions, s.completed_at
       FROM scores s JOIN evaluations e ON e.id = s.evaluation_id ORDER BY s.completed_at DESC`,
    ),
    selectRows<UserRow>('SELECT id, first_name, last_name, email, class_name, password_hash, avatar_url, role FROM students WHERE role = \'student\' ORDER BY created_at DESC'),
    listCourses(),
  ]);
  const questionsByEvaluation = new Map<string, Question[]>();
  for (const row of questionRows) {
    const questions = questionsByEvaluation.get(row.evaluation_id) ?? [];
    questions.push({
      id: row.id,
      text: row.question_text,
      options: parseJsonArray(row.options),
      correctOption: row.correct_option,
    });
    questionsByEvaluation.set(row.evaluation_id, questions);
  }

  return {
    evaluations: evaluationRows.map((row) => ({
      id: row.id,
      linkId: row.link_id,
      title: row.title,
      subject: row.subject,
      notions: parseJsonArray(row.notions),
      duration: row.duration,
      status: row.status,
      startTime: dateToIso(row.created_at),
      questions: questionsByEvaluation.get(row.id) ?? [],
    })),
    scores: scoreRows.map(mapScore),
    requests: [],
    students: studentRows.map(({ id, first_name, last_name, email, class_name, role, avatar_url }) => ({
      id, firstName: first_name, lastName: last_name, name: `${first_name} ${last_name}`,
      email, className: class_name, role, avatarUrl: avatar_url || undefined,
    })),
    courses,
  };
}

export async function insertEvaluation(evaluation: Evaluation): Promise<void> {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      'INSERT INTO evaluations (id, link_id, title, subject, notions, duration, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [evaluation.id, evaluation.linkId, evaluation.title, evaluation.subject, JSON.stringify(evaluation.notions), evaluation.duration, evaluation.status],
    );
    for (const [position, question] of evaluation.questions.entries()) {
      await connection.execute(
        'INSERT INTO questions (id, evaluation_id, position, question_text, options, correct_option) VALUES (?, ?, ?, ?, ?, ?)',
        [question.id, evaluation.id, position, question.text, JSON.stringify(question.options), question.correctOption],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function readEvaluation(connection: PoolConnection, row: EvaluationRow): Promise<Evaluation> {
  const [questionRows] = await connection.execute<QuestionRow[]>(
    'SELECT id, question_text, options, correct_option FROM questions WHERE evaluation_id = ? ORDER BY position',
    [row.id],
  );
  return {
    id: row.id,
    linkId: row.link_id,
    title: row.title,
    subject: row.subject,
    notions: parseJsonArray(row.notions),
    duration: row.duration,
    status: row.status,
    startTime: dateToIso(row.created_at),
    questions: questionRows.map((question) => ({
      id: question.id,
      text: question.question_text,
      options: parseJsonArray(question.options),
      correctOption: question.correct_option,
    })),
  };
}

export async function findEvaluation(idOrLinkId: string): Promise<Evaluation | null> {
  const rows = await selectRows<EvaluationRow>(
    'SELECT id, link_id, title, subject, notions, duration, status, created_at FROM evaluations WHERE id = ? OR link_id = ? LIMIT 1',
    [idOrLinkId, idOrLinkId],
  );
  if (!rows[0]) return null;
  const connection = await getPool().getConnection();
  try {
    return await readEvaluation(connection, rows[0]);
  } finally {
    connection.release();
  }
}

export async function submitEvaluationScore(
  idOrLinkId: string,
  user: User,
  answers: Record<string, unknown>,
): Promise<{ score: Score } | { error: string; status: number }> {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [evaluationRows] = await connection.execute<EvaluationRow[]>(
      'SELECT id, link_id, title, subject, notions, duration, status, created_at FROM evaluations WHERE id = ? OR link_id = ? LIMIT 1 FOR UPDATE',
      [idOrLinkId, idOrLinkId],
    );
    const evaluationRow = evaluationRows[0];
    if (!evaluationRow) {
      await connection.rollback();
      return { error: 'Cette évaluation est introuvable.', status: 404 };
    }

    const [existing] = await connection.execute<RowDataPacket[]>(
      'SELECT id FROM scores WHERE evaluation_id = ? AND student_id = ? LIMIT 1',
      [evaluationRow.id, user.id],
    );
    if (existing.length) {
      await connection.rollback();
      return { error: 'Vous avez déjà envoyé cette évaluation.', status: 409 };
    }

    const evaluation = await readEvaluation(connection, evaluationRow);
    const normalizedAnswers: Record<string, number | null> = Object.fromEntries(
      evaluation.questions.map((question) => {
        const answer = answers[question.id];
        return [question.id, Number.isInteger(answer) && (answer as number) >= 0 && (answer as number) < question.options.length
          ? answer as number
          : null];
      }),
    );
    const score: Score = {
      id: randomUUID(),
      evaluationId: evaluation.id,
      evaluationTitle: evaluation.title,
      studentId: user.id,
      studentName: user.name,
      studentEmail: user.email,
      studentClass: user.className,
      score: evaluation.questions.reduce((total, question) => total + (normalizedAnswers[question.id] === question.correctOption ? 1 : 0), 0),
      totalQuestions: evaluation.questions.length,
      completedAt: new Date().toISOString(),
    };
    await connection.execute(
      `INSERT INTO scores (id, evaluation_id, student_id, student_name, student_email, student_class, score, total_questions, answers)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [score.id, score.evaluationId, score.studentId, score.studentName, score.studentEmail, score.studentClass, score.score, score.totalQuestions, JSON.stringify(normalizedAnswers)],
    );
    await connection.commit();
    return { score };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function parseAnswerMap(value: unknown): Record<string, number | null> | null {
  if (value == null) return null;
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value) as unknown; } catch { return null; }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return Object.fromEntries(Object.entries(parsed).map(([questionId, answer]) => [
    questionId,
    Number.isInteger(answer) && (answer as number) >= 0 ? answer as number : null,
  ]));
}

export async function getEvaluationAnalytics(idOrLinkId: string): Promise<EvaluationAnalytics | null> {
  const evaluation = await findEvaluation(idOrLinkId);
  if (!evaluation) return null;

  const scoreRows = await selectRows<ScoreRow>(
    'SELECT score, total_questions, answers FROM scores WHERE evaluation_id = ? ORDER BY completed_at ASC',
    [evaluation.id],
  );
  const participants = scoreRows.length;
  const averageScore = participants
    ? Number((scoreRows.reduce((sum, row) => sum + row.score, 0) / participants).toFixed(2))
    : 0;
  const averagePercentage = participants
    ? Math.round(scoreRows.reduce((sum, row) => sum + (row.total_questions ? row.score / row.total_questions * 100 : 0), 0) / participants)
    : 0;
  const ranges = [
    { range: '0–49 %', min: 0, max: 49 },
    { range: '50–69 %', min: 50, max: 69 },
    { range: '70–89 %', min: 70, max: 89 },
    { range: '90–100 %', min: 90, max: 100 },
  ];
  const scoreDistribution = ranges.map(({ range, min, max }) => ({
    range,
    count: scoreRows.filter((row) => {
      const percentage = row.total_questions ? Math.round(row.score / row.total_questions * 100) : 0;
      return percentage >= min && percentage <= max;
    }).length,
  }));
  const answerMaps = scoreRows.map((row) => parseAnswerMap(row.answers));
  const answerRecords = answerMaps.filter((answers) => answers !== null).length;
  const questions = evaluation.questions.map((question) => {
    const recordedAnswers = answerMaps.filter((answers): answers is Record<string, number | null> => answers !== null);
    const optionCounts = question.options.map((_, optionIndex) => recordedAnswers.reduce(
      (count, answers) => count + (answers[question.id] === optionIndex ? 1 : 0), 0,
    ));
    const skippedResponses = recordedAnswers.reduce((count, answers) => count + (answers[question.id] == null ? 1 : 0), 0);
    const correctResponses = optionCounts[question.correctOption] ?? 0;
    const recordedParticipants = recordedAnswers.length;
    const responses = recordedParticipants - skippedResponses;
    return {
      text: question.text,
      options: question.options,
      correctOption: question.correctOption,
      responses,
      recordedParticipants,
      correctResponses,
      incorrectResponses: Math.max(0, responses - correctResponses),
      skippedResponses,
      successRate: responses ? Math.round(correctResponses / responses * 100) : 0,
      optionCounts,
    };
  });

  return {
    evaluation: { title: evaluation.title, subject: evaluation.subject, notions: evaluation.notions },
    participants,
    answerRecords,
    averageScore,
    averagePercentage,
    scoreDistribution,
    questions,
  };
}
