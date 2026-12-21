import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';

const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_BYTES = 3 * 1024 * 1024;

export function goldUploadDir(): string {
  return process.env.GOLD_UPLOAD_DIR || join(process.cwd(), 'uploads', 'gold-products');
}

export function goldImagePublicUrl(fileName: string): string {
  return `/api/gold-counter/images/${fileName}`;
}

export function assertSafeGoldImageName(fileName: string): string {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(fileName)) {
    throw new BadRequestException('Görsel adı geçersiz');
  }
  return fileName;
}

export function decodeGoldImage(input: { mimeType?: string; dataBase64?: string }) {
  const mimeType = String(input.mimeType || '').toLowerCase();
  const ext = MIME_EXT[mimeType];
  if (!ext) throw new BadRequestException('Yalnızca JPEG, PNG veya WEBP yüklenebilir');
  const raw = String(input.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!raw) throw new BadRequestException('Görsel verisi boş');
  const buffer = Buffer.from(raw, 'base64');
  if (!buffer.length) throw new BadRequestException('Görsel okunamadı');
  if (buffer.length > MAX_BYTES) throw new BadRequestException('Görsel 3 MB sınırını aşıyor');
  return { buffer, ext, mimeType };
}

export async function storeGoldImage(input: { mimeType?: string; dataBase64?: string }) {
  const decoded = decodeGoldImage(input);
  const fileName = `${randomUUID()}${decoded.ext}`;
  const dir = goldUploadDir();
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, fileName), decoded.buffer);
  return { fileName, url: goldImagePublicUrl(fileName), mimeType: decoded.mimeType };
}

export function goldImagePath(fileName: string): string {
  return join(goldUploadDir(), assertSafeGoldImageName(fileName));
}

export function goldImageContentType(fileName: string): string {
  const ext = extname(fileName).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}
