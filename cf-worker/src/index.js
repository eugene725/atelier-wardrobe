const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

const ALLOWED_IMAGE_HOST_SUFFIXES = [
  '.myqcloud.com',
  '.tencentcos.cn',
  '.volces.com',
  '.volccdn.com',
  '.bigmodel.cn',
  '.siliconflow.cn',
  '.aliyuncs.com',
];

function isAllowedImageUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_IMAGE_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function withCors(headersInit = {}) {
  const h = new Headers(headersInit);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    h.set(k, v);
  }
  return h;
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // Health check endpoint
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'atelier-look-proxy',
          message: '请将当前网址填入素衣阁「设置 → AI 搭配生图接口 → 生图反代地址」',
        }),
        { status: 200, headers: withCors({ 'Content-Type': 'application/json; charset=utf-8' }) }
      );
    }

    // Temporary COS / AI image download proxy (adds CORS header so browser can persist HD image)
    if (request.method === 'GET' && url.pathname === '/proxy-image') {
      const target = url.searchParams.get('url') || '';
      if (!isAllowedImageUrl(target)) {
        return new Response(
          JSON.stringify({ error: 'Unsupported or invalid image host' }),
          { status: 400, headers: withCors({ 'Content-Type': 'application/json' }) }
        );
      }
      const upstream = await fetch(target, { method: 'GET' });
      const outHeaders = withCors({
        'Content-Type': upstream.headers.get('Content-Type') || 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
      });
      return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
    }

    // Tencent Cloud TokenHub Hunyuan Image API proxy
    if (request.method === 'POST' && url.pathname.startsWith('/v1/wand/hunyuan-image/')) {
      const upstreamUrl = `https://tokenhub.tencentmaas.com${url.pathname}${url.search}`;
      const upstream = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': request.headers.get('Content-Type') || 'application/json',
          Authorization: request.headers.get('Authorization') || '',
        },
        body: await request.text(),
      });
      const outHeaders = withCors({
        'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
      });
      return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
    }

    return new Response(
      JSON.stringify({ error: 'Not found' }),
      { status: 404, headers: withCors({ 'Content-Type': 'application/json' }) }
    );
  },
};
