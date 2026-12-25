import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import {isIP} from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_EVENTS = new Set([
  'MAG_PageView',
  'MAG_Brochure50Percent',
  'MAG_Brochure100Percent',
  'MAG_ViewChargesClick',
  'MAG_WhatsAppConfirm',
  'MAG_CallNow',
  'MAG_PropertyInterest',
]);

const DEFAULT_PIXEL_ID = '29159766070361419';
const DIRECT_CAPI_ENABLED = false;
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Bounded server-side deduplication cache keyed by eventName:eventId
const MAX_DEDUPE_ENTRIES = 5000;
const completedEvents = new Set<string>();
const inFlightEvents = new Set<string>();

function markCompletedEvent(key: string): void {
  if (completedEvents.size >= MAX_DEDUPE_ENTRIES) {
    const firstKey = completedEvents.values().next().value;
    if (firstKey !== undefined) {
      completedEvents.delete(firstKey);
    }
  }
  completedEvents.add(key);
}

let invalidTokenWarningLogged = false;
let invalidTokenRejectedByMeta = false;

function normalizeAccessToken(raw: string | undefined): string {
  if (!raw) {
    return '';
  }
  let token = raw.trim();
  if (
    (token.startsWith('"') && token.endsWith('"')) ||
    (token.startsWith("'") && token.endsWith("'"))
  ) {
    token = token.slice(1, -1).trim();
  }
  token = token.replace(/^Bearer\s+/i, '');
  token = token.replace(/\s+/g, '');
  return token;
}

function looksLikeValidMetaToken(token: string): boolean {
  if (!token || token.length < 40) {
    return false;
  }
  if (/^(MY_|YOUR_|PLACEHOLDER|REPLACE)/i.test(token)) {
    return false;
  }
  return token.startsWith('EAA') && /^[A-Za-z0-9_-]+$/.test(token);
}

const FBCLID_PATTERN = /^[A-Za-z0-9._-]+$/;
const FBC_PATTERN = /^fb\.\d+\.\d+\.[A-Za-z0-9._-]+$/;
const FBP_PATTERN = /^fb\.\d+\.\d+\.\d+$/;

function parseCookieHeader(
  cookieHeader: string | undefined,
  name: string
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const prefix = `${name}=`;
  const parts = cookieHeader.split(';');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    if (part.startsWith(prefix)) {
      const rawValue = part.slice(prefix.length).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return undefined;
}

function isValidFbp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 256 &&
    FBP_PATTERN.test(value)
  );
}

function isValidFbc(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 512 &&
    FBC_PATTERN.test(value)
  );
}

function deriveFbcFromUrl(
  urlStr: string | undefined,
  eventTimeSec: number
): string | undefined {
  if (!urlStr) {
    return undefined;
  }
  try {
    const parsed = new URL(urlStr);
    const fbclid = parsed.searchParams.get('fbclid')?.trim();
    if (!fbclid || fbclid.length > 512 || !FBCLID_PATTERN.test(fbclid)) {
      return undefined;
    }
    return `fb.1.${eventTimeSec * 1000}.${fbclid}`;
  } catch {
    return undefined;
  }
}

function normalizeAndValidatePublicIp(
  raw: string | undefined
): string | undefined {
  if (!raw) {
    return undefined;
  }
  let candidate = raw.trim();
  if (!candidate) {
    return undefined;
  }
  // Strip IPv6 brackets if present (e.g. [2001:db8::1]).
  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1).trim();
  }
  // Strip IPv4-mapped IPv6 prefix (e.g. ::ffff:94.200.10.5 -> 94.200.10.5).
  if (/^::ffff:/i.test(candidate)) {
    const mapped = candidate.slice(7);
    if (isIP(mapped) === 4) {
      candidate = mapped;
    }
  }

  const family = isIP(candidate);
  if (family === 4) {
    const octets = candidate.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n))) {
      return undefined;
    }
    const [a, b, c] = octets;
    // Reject unspecified, private RFC1918, CGNAT, loopback, link-local,
    // documentation TEST-NETs, multicast, and reserved ranges.
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    ) {
      return undefined;
    }
    return candidate;
  }

  if (family === 6) {
    const lower = candidate.toLowerCase();
    // Reject unspecified, loopback, unique local (fc00::/7), link-local (fe80::/10),
    // and multicast (ff00::/8) addresses.
    if (
      lower === '::' ||
      lower === '::1' ||
      /^0+:0+:0+:0+:0+:0+:0+:[01]$/.test(lower) ||
      /^f[cd]/i.test(lower) ||
      /^fe[89ab]/i.test(lower) ||
      /^ff/i.test(lower)
    ) {
      return undefined;
    }
    return candidate;
  }

  return undefined;
}

function getClientIp(req: express.Request): string | undefined {
  // Check trusted deployment proxy header x-forwarded-for from right to left so
  // client-spoofed leading entries are ignored while internal private proxy hops
  // are skipped.
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedRaw = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
  if (typeof forwardedRaw === 'string' && forwardedRaw.trim().length > 0) {
    const parts = forwardedRaw.split(',');
    for (let i = parts.length - 1; i >= 0; i--) {
      const publicIp = normalizeAndValidatePublicIp(parts[i]);
      if (publicIp) {
        return publicIp;
      }
    }
  }

  const realIpHeader = req.headers['x-real-ip'];
  const realIpRaw = Array.isArray(realIpHeader) ? realIpHeader[0] : realIpHeader;
  const realIp = normalizeAndValidatePublicIp(realIpRaw);
  if (realIp) {
    return realIp;
  }

  return normalizeAndValidatePublicIp(req.socket.remoteAddress);
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '16kb'}));

  app.post('/api/meta-capi', async (req, res) => {
    if (!DIRECT_CAPI_ENABLED) {
      res.status(200).json({
        ok: false,
        disabled: true,
        reason: 'Direct Conversions API dispatch is currently disabled',
      });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const eventName =
      typeof body?.eventName === 'string' ? body.eventName.trim() : '';
    const eventId =
      typeof body?.eventId === 'string' ? body.eventId.trim() : '';

    if (
      !ALLOWED_EVENTS.has(eventName) ||
      eventId.length === 0 ||
      eventId.length > 128
    ) {
      res.status(400).json({ok: false, error: 'Invalid event payload'});
      return;
    }

    const dedupeKey = `${eventName}:${eventId}`;
    if (completedEvents.has(dedupeKey) || inFlightEvents.has(dedupeKey)) {
      res.status(200).json({ok: true, deduplicated: true});
      return;
    }

    const accessToken = normalizeAccessToken(process.env.META_CAPI_ACCESS_TOKEN);
    const pixelId = process.env.META_PIXEL_ID?.trim() || DEFAULT_PIXEL_ID;
    const testEventCode = process.env.META_TEST_EVENT_CODE?.trim();

    if (!accessToken) {
      markCompletedEvent(dedupeKey);
      res.status(202).json({
        ok: false,
        skipped: true,
        reason: 'META_CAPI_ACCESS_TOKEN is not configured on the server',
      });
      return;
    }

    if (invalidTokenRejectedByMeta || !looksLikeValidMetaToken(accessToken)) {
      markCompletedEvent(dedupeKey);
      if (!invalidTokenWarningLogged) {
        invalidTokenWarningLogged = true;
        console.warn(
          '[meta-capi] Skipping server-side CAPI delivery: META_CAPI_ACCESS_TOKEN is invalid or placeholder. Set a valid Meta Conversions API token (starting with "EAA") in Secrets.'
        );
      }
      res.status(202).json({
        ok: false,
        skipped: true,
        reason: 'META_CAPI_ACCESS_TOKEN is invalid; browser Pixel tracking remains active',
      });
      return;
    }

    inFlightEvents.add(dedupeKey);

    const rawEventTime = body?.eventTime;
    const nowSec = Math.floor(Date.now() / 1000);
    const eventTime =
      typeof rawEventTime === 'number' &&
      Number.isFinite(rawEventTime) &&
      rawEventTime > 0 &&
      Math.abs(nowSec - rawEventTime) < 60 * 60 * 24 * 7
        ? Math.floor(rawEventTime)
        : nowSec;

    const rawSourceUrl =
      typeof body?.eventSourceUrl === 'string'
        ? body.eventSourceUrl.trim()
        : '';
    const eventSourceUrl =
      rawSourceUrl.startsWith('http://') || rawSourceUrl.startsWith('https://')
        ? rawSourceUrl.slice(0, 1024)
        : undefined;

    const userData: Record<string, string> = {};
    const ip = getClientIp(req);
    if (ip) {
      userData.client_ip_address = ip;
    }
    const ua = req.headers['user-agent'];
    if (typeof ua === 'string' && ua.trim().length > 0) {
      userData.client_user_agent = ua;
    }
    const bodyFbp = typeof body?.fbp === 'string' ? body.fbp.trim() : undefined;
    const cookieFbp = parseCookieHeader(req.headers.cookie, '_fbp')?.trim();
    const resolvedFbp = isValidFbp(bodyFbp)
      ? bodyFbp
      : isValidFbp(cookieFbp)
        ? cookieFbp
        : undefined;
    if (resolvedFbp) {
      userData.fbp = resolvedFbp;
    }

    const bodyFbc = typeof body?.fbc === 'string' ? body.fbc.trim() : undefined;
    const cookieFbc = parseCookieHeader(req.headers.cookie, '_fbc')?.trim();
    const resolvedFbc = isValidFbc(bodyFbc)
      ? bodyFbc
      : isValidFbc(cookieFbc)
        ? cookieFbc
        : deriveFbcFromUrl(eventSourceUrl, eventTime);
    if (resolvedFbc) {
      userData.fbc = resolvedFbc;
    }

    const payload: Record<string, unknown> = {
      access_token: accessToken,
      data: [
        {
          event_name: eventName,
          event_time: eventTime,
          event_id: eventId,
          action_source: 'website',
          ...(eventSourceUrl ? {event_source_url: eventSourceUrl} : {}),
          user_data: userData,
        },
      ],
    };

    if (testEventCode) {
      payload.test_event_code = testEventCode;
    }

    try {
      const response = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          pixelId
        )}/events`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        const isClientError = response.status >= 400 && response.status < 500;
        if (isClientError) {
          markCompletedEvent(dedupeKey);
        }
        if (text.includes('"code":190')) {
          invalidTokenRejectedByMeta = true;
          if (!invalidTokenWarningLogged) {
            invalidTokenWarningLogged = true;
            console.warn(
              '[meta-capi] META_CAPI_ACCESS_TOKEN was rejected by Meta (OAuth error 190). Replace it in Secrets with a valid Conversions API token.'
            );
          }
          res.status(202).json({
            ok: false,
            skipped: true,
            reason: 'META_CAPI_ACCESS_TOKEN rejected by Meta (OAuth error 190)',
          });
          return;
        }
        console.error('[meta-capi] Graph API error:', response.status, text);
        res
          .status(isClientError ? response.status : 502)
          .json({ok: false, status: response.status});
        return;
      }

      const result = await response.json();
      markCompletedEvent(dedupeKey);
      res.status(200).json({ok: true, result});
    } catch (error) {
      console.error('[meta-capi] Request failed:', error);
      res.status(502).json({ok: false, error: 'Failed to reach Meta CAPI'});
    } finally {
      inFlightEvents.delete(dedupeKey);
    }
  });

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
