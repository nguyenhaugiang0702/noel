import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const AUDIO_FILE_RE = /\.(mp3|m4a|mp4|ogg|wav|aac|flac|webm)$/i;

export async function GET() {
  const audioDir = path.join(process.cwd(), 'public', 'audio');

  try {
    const entries = await readdir(audioDir, { withFileTypes: true });
    const tracks = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          !entry.name.startsWith('.') &&
          AUDIO_FILE_RE.test(entry.name)
      )
      .map((entry) => entry.name)
      .sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
      )
      .map((name) => `/audio/${encodeURIComponent(name)}`);

    return NextResponse.json(
      { tracks },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { tracks: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
