/**
 * Cloudflare Pages Function (tùy chọn cho chủ web):
 * Nếu bạn đặt biến môi trường GEMINI_API_KEY trong Cloudflare Pages Dashboard
 * (Settings -> Environment Variables), mọi người dùng web có thể chạy Gemini AI
 * mà KHÔNG cần tự nhập API Key hay đăng nhập tài khoản!
 */
interface Env {
  GEMINI_API_KEY?: string;
}

export async function onRequestPost(context: { request: Request; env: Env }) {
  const apiKey = context.env?.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'SERVER_KEY_NOT_CONFIGURED' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = (await context.request.json()) as {
      model?: string;
      payload?: unknown;
    };
    const model = (body.model || 'gemini-3.5-flash-lite').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.payload),
    });

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
