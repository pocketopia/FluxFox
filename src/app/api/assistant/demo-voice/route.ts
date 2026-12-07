import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';

let cachedVoiceBuffer: { data: Buffer; contentType: string } | null = null;

export async function GET(request: Request) {
  if (cachedVoiceBuffer) {
    return new NextResponse(new Uint8Array(cachedVoiceBuffer.data), {
      status: 200,
      headers: {
        'Content-Type': cachedVoiceBuffer.contentType,
        'Content-Length': String(cachedVoiceBuffer.data.length),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  // Tier 1: Stream real recorded call from production Vapi account if available
  const vapiKey = process.env.VAPI_PRIVATE_API_KEY?.trim();
  if (vapiKey) {
    try {
      const callsRes = await fetch('https://api.vapi.ai/call?limit=100', {
        headers: { Authorization: `Bearer ${vapiKey}` },
        cache: 'no-store',
      });
      if (callsRes.ok) {
        const calls = (await callsRes.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(calls)) {
          for (const c of calls) {
            const artifact = (c.artifact as Record<string, unknown> | undefined) ?? {};
            const recordingObj = (artifact.recording as Record<string, unknown> | undefined) ?? {};
            const monoObj = (recordingObj.mono as Record<string, unknown> | undefined) ?? {};
            const recUrl =
              (typeof c.stereoRecordingUrl === 'string' && c.stereoRecordingUrl) ||
              (typeof c.recordingUrl === 'string' && c.recordingUrl) ||
              (typeof artifact.stereoRecordingUrl === 'string' && artifact.stereoRecordingUrl) ||
              (typeof artifact.recordingUrl === 'string' && artifact.recordingUrl) ||
              (typeof monoObj.combinedUrl === 'string' && monoObj.combinedUrl) ||
              '';
            if (recUrl) {
              const audioRes = await fetch(recUrl);
              if (audioRes.ok) {
                const arr = await audioRes.arrayBuffer();
                if (arr.byteLength > 15000) {
                  const ct = audioRes.headers.get('content-type') || 'audio/mpeg';
                  cachedVoiceBuffer = { data: Buffer.from(arr), contentType: ct };
                  return new NextResponse(new Uint8Array(cachedVoiceBuffer.data), {
                    status: 200,
                    headers: {
                      'Content-Type': ct,
                      'Content-Length': String(cachedVoiceBuffer.data.length),
                      'Accept-Ranges': 'bytes',
                      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
                    },
                  });
                }
              }
            }
          }
        }
      }
    } catch (err) {
      console.error('[demo-voice] Vapi lookup note:', err);
    }
  }

  // Tier 2: Serve bundled 256kbps studio Vapi neural call recording (100% 200 OK guarantee)
  const localM4a = path.join(process.cwd(), 'public', 'audio', 'vapi-neural-call.m4a');
  if (fs.existsSync(localM4a)) {
    const buf = fs.readFileSync(localM4a);
    cachedVoiceBuffer = { data: buf, contentType: 'audio/mp4' };
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mp4',
        'Content-Length': String(buf.length),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  return NextResponse.redirect(new URL('/audio/vapi-neural-call.m4a', request.url), 302);
}
