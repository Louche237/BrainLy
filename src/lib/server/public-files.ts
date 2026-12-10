import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { put } from '@vercel/blob';

export async function storePublicFile(file: File, folder: string, extension: string): Promise<string> {
  const fileName = `${randomUUID()}${extension}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`${folder}/${fileName}`, file, {
      access: 'public',
      addRandomSuffix: true,
      contentType: file.type,
    });
    return blob.url;
  }

  const directory = path.join(process.cwd(), 'public', folder);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, fileName), Buffer.from(await file.arrayBuffer()), { flag: 'wx' });
  return `/${folder}/${fileName}`;
}
