import { createPool, type Pool, type RowDataPacket } from 'mysql2/promise';

declare global {
  var brainlyMysqlPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME) {
    throw new Error('MySQL non configuré : renseignez DB_HOST, DB_USER et DB_NAME dans .env.local.');
  }

  if (!globalThis.brainlyMysqlPool) {
    globalThis.brainlyMysqlPool = createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME,
      ssl: process.env.DB_SSL === 'true' ? {} : undefined,
      allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST),
      charset: 'utf8mb4',
      timezone: 'Z',
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 4),
      queueLimit: 0,
    });
  }

  return globalThis.brainlyMysqlPool;
}

export async function selectRows<T extends RowDataPacket>(sql: string, values: unknown[] = []): Promise<T[]> {
  const [rows] = await getPool().execute<T[]>(sql, values as never[]);
  return rows;
}

export function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value !== 'string') return [];

  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function dateToIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value.replace(' ', 'T')}Z`).toISOString();
}
