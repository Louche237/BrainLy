import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { NextRequest } from 'next/server';
import type { User } from '@/types';
import { findUserById, type StoredUser } from './repository';

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = 'brainly_session';
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;
const localSessionSecret = 'brainly-local-session-secret-change-for-deployment';

function getSessionSecret(): string {
  if (process.env.BRAINLY_SESSION_SECRET) return process.env.BRAINLY_SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('BRAINLY_SESSION_SECRET doit être défini en production.');
  }
  return localSessionSecret;
}

export function publicUser(user: StoredUser): User {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    name: user.name,
    email: user.email,
    className: user.className,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [algorithm, salt, keyHex] = storedHash.split(':');
  if (algorithm !== 'scrypt' || !salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, 'hex');
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sign(payload: string): string {
  return createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

export function createSessionToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({
    userId,
    expiresAt: Date.now() + SESSION_DURATION_SECONDS * 1000,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function setSessionCookie(response: Response, token: string): void {
  response.headers.append(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DURATION_SECONDS}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
  );
}

export function clearSessionCookie(response: Response): void {
  response.headers.append(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`,
  );
}

export async function getSessionUser(request: NextRequest): Promise<User | null> {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  let session: { userId: string; expiresAt: number };
  try {
    session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      userId: string;
      expiresAt: number;
    };
  } catch {
    return null;
  }
  if (!session.userId || session.expiresAt <= Date.now()) return null;

  const user = await findUserById(session.userId);
  return user ? publicUser(user) : null;
}

export const sessionDurationSeconds = SESSION_DURATION_SECONDS;
