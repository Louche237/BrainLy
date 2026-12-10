import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAccess } from '@/lib/server/local-admin';
import { storePublicFile } from '@/lib/server/public-files';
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

function isPublicBlobUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

function parseNotions(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((notion) => notion.trim()).filter(Boolean);
  return [];
}

export async function POST(request: NextRequest) {
  const blocked = await adminAccess(request);
  if (blocked) return blocked;

  if (request.headers.get('content-type')?.includes('application/json')) {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Le formulaire de cours est invalide.' }, { status: 400 });
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const resourceType = body.resourceType === 'pdf' || body.resourceType === 'image' ? body.resourceType : null;
    if (!title || title.length > 180 || !subject || subject.length > 120 || !resourceType || !isPublicBlobUrl(body.resourceUrl)) {
      return NextResponse.json({ error: 'Renseignez le titre, la matière et un fichier hébergé dans le stockage du projet.' }, { status: 400 });
    }

    const course: Course = {
      id: randomUUID(),
      title,
      subject,
      content,
      notions: parseNotions(body.notions),
      resourceUrl: body.resourceUrl,
      resourceName: typeof body.resourceName === 'string' ? body.resourceName.replace(/[\\/]/g, '').slice(0, 180) : undefined,
      resourceType,
    };
    await insertCourse(course);
    return NextResponse.json({ course }, { status: 201 });
  }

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
  const notions = parseNotions(String(form.get('notions') ?? ''));
  const file = form.get('file');

  if (!title || !subject || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Renseignez le titre, la matière et choisissez un PDF ou une image.' }, { status: 400 });
  }
  if (title.length > 180 || subject.length > 120) return NextResponse.json({ error: 'Le titre ou la matière est trop long.' }, { status: 400 });
  if (file.size > maxFileBytes) return NextResponse.json({ error: 'Le fichier dépasse la taille maximale de 12 Mo.' }, { status: 413 });

  const extension = extensions[file.type];
  if (!extension) return NextResponse.json({ error: 'Formats acceptés : PDF, JPG, PNG, WEBP ou GIF.' }, { status: 415 });

  const resourceUrl = await storePublicFile(file, 'uploads', extension);
  const course: Course = {
    id: randomUUID(),
    title,
    subject,
    content,
    notions,
    resourceUrl,
    resourceName: file.name.replace(/[\\/]/g, '').slice(0, 180) || 'Support de cours',
    resourceType: file.type === 'application/pdf' ? 'pdf' : 'image',
  };
  await insertCourse(course);
  return NextResponse.json({ course }, { status: 201 });
}
