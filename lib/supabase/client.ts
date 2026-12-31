import { createBrowserClient } from '@supabase/ssr'
import { getSupabaseKey, getSupabaseUrl } from './env'

type DirectMode = 'unknown' | 'direct' | 'proxy';
let directMode: DirectMode = 'unknown';
let probeInFlight: Promise<void> | null = null;

// One cheap reachability probe per session, with a hard 3s cap.
// AbortController is used instead of AbortSignal.timeout for older browsers.
async function probeDirectReachability(): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${getSupabaseUrl().replace(/\/+$/, '')}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: getSupabaseKey() },
      signal: controller.signal,
    });
    directMode = res.status < 500 ? 'direct' : 'proxy';
  } catch {
    directMode = 'proxy';
  } finally {
    clearTimeout(timer);
  }
}
function createResilientFetch() {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;
    
    // Only intercept requests directed to Supabase REST / Auth / Storage
    if (!urlStr || !urlStr.includes('.supabase.co')) {
      return fetch(input, init);
    }

    const forwardToProxy = async () => {
      const u = new URL(urlStr);
      const proxyUrl = `/api/supabase-proxy?path=${encodeURIComponent(u.pathname)}${u.search ? `&${u.search.slice(1)}` : ''}`;
      if (init || !(input instanceof Request)) {
        return fetch(proxyUrl, init);
      }
      const method = input.method || 'GET';
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())
        ? await input.clone().text()
        : undefined;
      return fetch(proxyUrl, {
        method,
        headers: input.headers,
        body,
      });
    };

        // On restricted networks (such as Maya OS / Linux with NIC DNS 164.100.3.1),
    // direct connection to *.supabase.co fails with net::ERR_SSL_PROTOCOL_ERROR.
    // Probe once per session: go direct where possible (keeps Supabase traffic off
    // Vercel Compute), and fall back to /api/supabase-proxy where it isn't.
     if (directMode === 'unknown') {
      probeInFlight = probeInFlight || probeDirectReachability();
      await probeInFlight;
    }

    if (directMode === 'direct') {
      try {
        return await fetch(input, init);
      } catch (directErr) {
        console.warn('Direct Supabase fetch failed mid-session, switching to proxy:', directErr);
        directMode = 'proxy';
        return await forwardToProxy();
      }
    }

    return await forwardToProxy();
  };
}


export function createClient() {
  return createBrowserClient(getSupabaseUrl(), getSupabaseKey(), {
    global: {
      fetch: createResilientFetch(),
    },
  });
}
