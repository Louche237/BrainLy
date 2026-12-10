import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { localAdminOnly } from '@/lib/server/local-admin';
import { insertCourse } from '@/lib/server/repository';
import type { Course } from '@/types';

export const runtime = 'nodejs';

const maxFileBytes = 12 * 1024 * 1024;
const extensions: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export async function POST(request: NextRequest) {
  const blocked = localAdminOnly(request);
  if (blocked) return blocked;
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maxFileBytes + 64 * 1024) {
    return NextResponse.json({ error: 'Le fichier dépasse la taille maximale de 12 Mo.' }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Le formulaire de cours est invalide.' }, { status: 400 });
  }

  const title = String(form.get('title') ?? '').trim();
  const subject = String(form.get('subject') ?? '').trim();
  const content = String(form.get('content') ?? '').trim();
  const notions = String(form.get('notions') ?? '').split(',').map((notion) => notion.trim()).filter(Boolean);
  const file = form.get('file');

  if (!title || !subject || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Renseignez le titre, la matière et choisissez un PDF ou une image.' }, { status: 400 });
  }
  if (file.size > maxFileBytes) return NextResponse.json({ error: 'Le fichier dépasse la taille maximale de 12 Mo.' }, { status: 413 });

  const extension = extensions[file.type];
  if (!extension) return NextResponse.json({ error: 'Formats acceptés : PDF, JPG, PNG, WEBP ou GIF.' }, { status: 415 });

  const fileName = `${randomUUID()}${extension}`;
  const uploadDirectory = path.join(process.cwd(), 'public', 'uploads');
  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(path.join(uploadDirectory, fileName), Buffer.from(await file.arrayBuffer()), { flag: 'wx' });

  const course: Course = {
    id: randomUUID(),
    title,
    subject,
    content,
    notions,
    resourceUrl: `/uploads/${fileName}`,
    resourceName: file.name.replace(/[\\/]/g, '').slice(0, 120) || fileName,
    resourceType: file.type === 'application/pdf' ? 'pdf' : 'image',
  };
  await insertCourse(course);
  return NextResponse.json({ course }, { status: 201 });
}
