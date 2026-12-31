import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseUrl, getSupabaseKey } from '@/lib/supabase/env';
import { gzipSync } from 'zlib';

export const dynamic = 'force-dynamic';

async function handleProxy(req: NextRequest) {
  try {
    const supabaseUrl = getSupabaseUrl().replace(/\/+$/, '');
    const supabaseKey = getSupabaseKey();
    const url = new URL(req.url);

    // Extract target path from query param "path" or "endpoint"
    const targetParam = url.searchParams.get('path') || url.searchParams.get('endpoint') || '';
    url.searchParams.delete('path');
    url.searchParams.delete('endpoint');
    let cleanPath = targetParam.startsWith('/') ? targetParam : `/${targetParam}`;
    // If endpoint was passed as just "batches", normalize to "/rest/v1/batches"
    if (!cleanPath.startsWith('/rest/v1') && !cleanPath.startsWith('/auth') && !cleanPath.startsWith('/storage')) {
      cleanPath = `/rest/v1${cleanPath}`;
    }
    const destinationUrl = `${supabaseUrl}${cleanPath}${url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''}`;

    // Clone incoming headers, ensuring Supabase apikey & auth
    const headers = new Headers();
    req.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (!['host', 'connection', 'content-length'].includes(lowerKey)) {
        headers.set(key, value);
      }
    });

    if (!headers.has('apikey')) {
      headers.set('apikey', supabaseKey);
    }
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${supabaseKey}`);
    }

    // Read body if present
    let body: any = null;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      try {
        const text = await req.text();
        if (text && text.trim().length > 0) {
          body = text;
        }
      } catch (_) {}
    }

    const response = await fetch(destinationUrl, {
      method: req.method,
      headers,
      body,
      cache: 'no-store',
    });

    const respText = await response.text();
    const respHeaders = new Headers();

    response.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (!['transfer-encoding', 'content-encoding', 'connection', 'content-length', 'keep-alive'].includes(lower)) {
        respHeaders.set(key, value);
      }
    });

    respHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate');

    const isNoBody = response.status === 204 || response.status === 205 || response.status === 304;
    if (isNoBody) {
      respHeaders.delete('content-type');
      respHeaders.delete('content-length');
      return new Response(null, {
        status: response.status,
        statusText: response.statusText,
        headers: respHeaders,
      });
    }

     // Supabase sends gzip, but fetch() decompresses it. Returning the plain
    // string ships the full uncompressed body to Vercel's CDN, and Fast Origin
    // Transfer bills those bytes. Re-compress before returning.
    const acceptsGzip = (req.headers.get('accept-encoding') || '').includes('gzip');
    const rawBody = Buffer.from(respText, 'utf8');

    if (acceptsGzip && rawBody.byteLength > 1024) {
      const gzipped = gzipSync(rawBody);
      respHeaders.set('Content-Encoding', 'gzip');
      respHeaders.set('Content-Length', String(gzipped.byteLength));
      respHeaders.set('Vary', 'Accept-Encoding');
      return new Response(gzipped, {
        status: response.status,
        statusText: response.statusText,
        headers: respHeaders,
      });
    }

    return new Response(respText, {
      status: response.status,
      statusText: response.statusText,
      headers: respHeaders,
    });

  } catch (err: any) {
    console.error('Supabase Proxy Error (phulwari-admin):', err);
    return NextResponse.json(
      { error: err.message || 'Supabase proxy request failed' },
      { status: 502 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleProxy(req);
}

export async function POST(req: NextRequest) {
  return handleProxy(req);
}

export async function PUT(req: NextRequest) {
  return handleProxy(req);
}

export async function PATCH(req: NextRequest) {
  return handleProxy(req);
}

export async function DELETE(req: NextRequest) {
  return handleProxy(req);
}

export async function HEAD(req: NextRequest) {
  return handleProxy(req);
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD',
      'Access-Control-Allow-Headers': '*',
    },
  });
}
