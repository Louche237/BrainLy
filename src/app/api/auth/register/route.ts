import { NextRequest, NextResponse } from 'next/server';
import { createSessionToken, hashPassword, publicUser, setSessionCookie } from '@/lib/server/auth';
import { createStudent } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Formulaire invalide.' }, { status: 400 });
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const className = typeof body.className === 'string' ? body.className.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!firstName || !lastName || !className || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Renseignez un nom, un prénom, une classe et une adresse mail valide.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await createStudent({ firstName, lastName, email, className, passwordHash });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ error: 'Un compte existe déjà avec cette adresse mail.' }, { status: 409 });
    }
    throw error;
  }

  const response = NextResponse.json({ user: publicUser(user) }, { status: 201 });
  setSessionCookie(response, createSessionToken(user.id));
  return response;
}
