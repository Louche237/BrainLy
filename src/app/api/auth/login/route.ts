import { NextRequest, NextResponse } from 'next/server';
import { createSessionToken, publicUser, setSessionCookie, verifyPassword } from '@/lib/server/auth';
import { findUserByEmail } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Formulaire invalide.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const user = await findUserByEmail(email);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: 'Adresse mail ou mot de passe incorrect.' }, { status: 401 });
  }

  const response = NextResponse.json({ user: publicUser(user) });
  setSessionCookie(response, createSessionToken(user.id));
  return response;
}
