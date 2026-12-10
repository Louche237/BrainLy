import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, publicUser } from '@/lib/server/auth';
import { findUserById, updateStudentProfile } from '@/lib/server/repository';

export const runtime = 'nodejs';

const maxAvatarBytes = 4 * 1024 * 1024;
const imageExtensions: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export async function PUT(request: NextRequest) {
  const sessionUser = await getSessionUser(request);
  if (!sessionUser || sessionUser.role !== 'student') {
    return NextResponse.json({ error: 'Connectez-vous pour modifier votre profil.' }, { status: 401 });
  }

  const user = await findUserById(sessionUser.id);
  if (!user) return NextResponse.json({ error: 'Ce compte étudiant est introuvable.' }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Formulaire de profil invalide.' }, { status: 400 });
  }

  const firstName = String(form.get('firstName') ?? user.firstName).trim();
  const lastName = String(form.get('lastName') ?? user.lastName).trim();
  const className = String(form.get('className') ?? user.className).trim();
  const photo = form.get('photo');
  if (!firstName || !lastName || !className || firstName.length > 100 || lastName.length > 100 || className.length > 120) {
    return NextResponse.json({ error: 'Vérifiez le prénom, le nom et la classe (120 caractères maximum).' }, { status: 400 });
  }

  let avatarUrl: string | undefined;
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > maxAvatarBytes) {
      return NextResponse.json({ error: 'La photo de profil ne peut pas dépasser 4 Mo.' }, { status: 413 });
    }
    const extension = imageExtensions[photo.type];
    if (!extension) return NextResponse.json({ error: 'Formats acceptés pour la photo : JPG, PNG ou WEBP.' }, { status: 415 });

    const fileName = `${randomUUID()}${extension}`;
    const directory = path.join(process.cwd(), 'public', 'uploads', 'profiles');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, fileName), Buffer.from(await photo.arrayBuffer()), { flag: 'wx' });
    avatarUrl = `/uploads/profiles/${fileName}`;
  }

  const updated = await updateStudentProfile(sessionUser.id, { firstName, lastName, className, avatarUrl });
  if (!updated) return NextResponse.json({ error: 'Le profil n’a pas pu être mis à jour.' }, { status: 500 });
  return NextResponse.json({ user: publicUser(updated) });
}
