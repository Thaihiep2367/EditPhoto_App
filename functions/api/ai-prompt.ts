/**
 * Cloudflare Pages Function — Proxy bảo vệ cho Gemini API Key:
 * - Giới hạn lượt gọi theo IP/ngày bằng Cloudflare KV (binding: AI_RATE_LIMIT, mặc định 20 lượt/IP/ngày)
 * - Chặn gọi từ domain lạ (kiểm tra Origin/Referer trùng host)
 * - Giới hạn dung lượng request <= 4 MB và chỉ cho phép tên model Gemini hợp lệ
 */
interface KvNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  GEMINI_API_KEY?: string;
  AI_RATE_LIMIT?: KvNamespace;
  DAILY_LIMIT?: string;
}

const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB
const MODEL_PATTERN = /^gemini-[a-z0-9.-]+$/i;

// Fallback giới hạn mềm trong RAM nếu chủ web chưa gắn Cloudflare KV
const memoryHits = new Map<string, { day: string; count: number }>();

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function isSameOriginAllowed(request: Request): boolean {
  const reqHost = new URL(request.url).host;
  const origin = request.headers.get('Origin');
  const referer = request.headers.get('Referer');

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === reqHost || originHost.startsWith('localhost')) return true;
      return false;
    } catch {
      return false;
    }
  }
  if (referer) {
    try {
      const refHost = new URL(referer).host;
      if (refHost === reqHost || refHost.startsWith('localhost')) return true;
      return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function consumeDailyQuota(
  ip: string,
  limit: number,
  kv?: KvNamespace
): Promise<{ allowed: boolean; remaining: number }> {
  const day = getUtcDayKey();
  const key = `rl:${day}:${ip}`;

  if (kv) {
    const raw = await kv.get(key);
    const current = raw ? parseInt(raw, 10) || 0 : 0;
    if (current >= limit) {
      return { allowed: false, remaining: 0 };
    }
    const next = current + 1;
    await kv.put(key, String(next), { expirationTtl: 90000 }); // ~25 giờ
    return { allowed: true, remaining: Math.max(0, limit - next) };
  }

  // Fallback mềm khi chưa gắn KV
  const rec = memoryHits.get(ip);
  const current = rec && rec.day === day ? rec.count : 0;
  if (current >= limit) {
    return { allowed: false, remaining: 0 };
  }
  const next = current + 1;
  memoryHits.set(ip, { day, count: next });
  return { allowed: true, remaining: Math.max(0, limit - next) };
}

export async function onRequestPost(context: { request: Request; env: Env }) {
  const { request, env } = context;
  const apiKey = env?.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'SERVER_KEY_NOT_CONFIGURED' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (!isSameOriginAllowed(request)) {
    return new Response(
      JSON.stringify({ error: 'Truy cập bị từ chối: nguồn gọi không hợp lệ.' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return new Response(
      JSON.stringify({ error: 'Ảnh gửi lên vượt quá giới hạn 4 MB.' }),
      { status: 413, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const dailyLimit = Math.max(1, parseInt(env.DAILY_LIMIT || '20', 10) || 20);
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';

  const quota = await consumeDailyQuota(ip, dailyLimit, env.AI_RATE_LIMIT);
  const rateHeaders = {
    'Content-Type': 'application/json',
    'X-RateLimit-Limit': String(dailyLimit),
    'X-RateLimit-Remaining': String(quota.remaining),
  };

  if (!quota.allowed) {
    return new Response(
      JSON.stringify({
        error: `Bạn đã dùng hết ${dailyLimit} lượt AI miễn phí hôm nay. Quay lại vào ngày mai hoặc nhập Gemini API Key riêng trong mục Cài đặt (bánh răng).`,
      }),
      { status: 429, headers: rateHeaders }
    );
  }

  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_BODY_BYTES) {
      return new Response(
        JSON.stringify({ error: 'Dữ liệu gửi lên vượt quá 4 MB.' }),
        { status: 413, headers: rateHeaders }
      );
    }

    const body = JSON.parse(rawBody) as { model?: string; payload?: unknown };
    const model = (body.model || 'gemini-3.5-flash-lite').trim();
    if (!MODEL_PATTERN.test(model)) {
      return new Response(
        JSON.stringify({ error: 'Tên model Gemini không hợp lệ.' }),
        { status: 400, headers: rateHeaders }
      );
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.payload),
    });

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: rateHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy error' }),
      { status: 500, headers: rateHeaders }
    );
  }
}
