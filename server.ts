import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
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

function getClientIp(req: express.Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket.remoteAddress ?? undefined;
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
    if (typeof body?.fbp === 'string' && body.fbp.trim().length > 0) {
      userData.fbp = body.fbp.trim().slice(0, 256);
    }
    if (typeof body?.fbc === 'string' && body.fbc.trim().length > 0) {
      userData.fbc = body.fbc.trim().slice(0, 256);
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
