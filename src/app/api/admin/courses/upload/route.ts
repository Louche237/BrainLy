import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';
import { adminAccess } from '@/lib/server/local-admin';

export const runtime = 'nodejs';

const allowedContentTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const maxFileBytes = 12 * 1024 * 1024;

export async function POST(request: NextRequest) {
  let body: HandleUploadBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête de téléversement invalide.' }, { status: 400 });
  }

  const isBlobCompletion = 'type' in body && body.type === 'blob.upload-completed';
  if (!isBlobCompletion) {
    const blocked = await adminAccess(request);
    if (blocked) return blocked;
  }

  try {
    const response = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const accessError = await adminAccess(request);
        if (accessError) throw new Error('Accès administrateur requis.');
        if (!pathname.startsWith('uploads/')) throw new Error('Chemin de fichier invalide.');
        return {
          allowedContentTypes,
          maximumSizeInBytes: maxFileBytes,
          addRandomSuffix: true,
          validUntil: Date.now() + 5 * 60 * 1000,
        };
      },
    });
    return NextResponse.json(response);
  } catch {
    return NextResponse.json({ error: 'Le stockage de fichiers est indisponible ou le fichier n’est pas autorisé.' }, { status: 400 });
  }
}
