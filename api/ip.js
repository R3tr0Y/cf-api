function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      ...headers
    }
  });
}

function ipResponse(ip, fields, readme) {
  const { latitude, longitude } = fields;
  const loc = latitude != null && latitude !== '' && longitude != null && longitude !== ''
    ? `${latitude},${longitude}`
    : '';
  const asn = fields.asn ? `AS${fields.asn}` : '';

  return jsonResponse({
    ip,
    city: fields.city || '',
    region: fields.region || '',
    country: fields.country || '',
    loc,
    org: [asn, fields.asOrganization].filter(Boolean).join(' '),
    postal: fields.postalCode || '',
    timezone: fields.timezone || '',
    timestamp: new Date().toISOString(),
    readme
  });
}

export async function handleRequest(request) {
  const clientIP = request.headers.get('cf-connecting-ip') ||
                   request.headers.get('x-forwarded-for') ||
                   '127.0.0.1';

  return ipResponse(clientIP, request.cf || {}, 'https://dash.cloudflare.com/');
}

function isIPAddress(ip) {
  if (!ip || ip.length > 45 || /[^0-9a-f:.]/i.test(ip)) return false;

  if (ip.includes(':')) {
    // URL 解析器会校验括号内的 IPv6 字面量。
    return URL.canParse(`http://[${ip}]/`);
  }

  const octets = ip.split('.');
  return octets.length === 4 && octets.every(octet => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
}

export async function handleLookup(address) {
  let ip;
  try {
    ip = decodeURIComponent(address);
  } catch {
    return jsonResponse({ error: 'Invalid IP address', status: 400 }, 400);
  }
  if (!isIPAddress(ip)) {
    return jsonResponse({ error: 'Invalid IP address', status: 400 }, 400);
  }

  let upstream;
  let result;
  try {
    upstream = await fetch(`https://api.ip.sb/geoip/${ip}`, {
      headers: { 'User-Agent': 'r3tr0young-cf-api/1.0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(5000)
    });
    result = await upstream.json().catch(() => null);
  } catch {
    return jsonResponse({ error: 'IP lookup service unavailable', status: 502 }, 502);
  }

  if (upstream.status === 429 || result?.error === 'rate_limit_exceeded') {
    const retryAfter = upstream.headers.get('Retry-After');
    return jsonResponse({ error: 'IP lookup rate limit exceeded', status: 429 }, 429,
      retryAfter ? { 'Retry-After': retryAfter } : {});
  }
  if (upstream.status === 404 || (upstream.status === 400 && result?.code === 403)) {
    return jsonResponse({ error: 'IP information not found', status: 404 }, 404);
  }
  if (!upstream.ok || typeof result?.ip !== 'string') {
    return jsonResponse({ error: 'IP lookup service unavailable', status: 502 }, 502);
  }

  return ipResponse(ip, {
    city: result.city,
    region: result.region,
    country: result.country_code,
    latitude: result.latitude,
    longitude: result.longitude,
    asn: result.asn,
    asOrganization: result.asn_organization || result.organization || result.isp,
    postalCode: result.postal_code,
    timezone: result.timezone
  }, 'https://ip.sb/api/');
}
