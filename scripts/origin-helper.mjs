const ALLOWED_LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function parseHost(urlString) {
  if (!urlString || typeof urlString !== 'string') return null;
  try {
    return new URL(urlString);
  } catch {
    return null;
  }
}

function isAllowedOrigin(originUrl, headers, appUrl) {
  if (ALLOWED_LOCAL_HOSTNAMES.has(originUrl.hostname)) {
    return true;
  }

  const forwardedHost = headers['x-forwarded-host'];
  if (typeof forwardedHost === 'string') {
    const primaryForwardedHost = forwardedHost.split(',')[0].trim();
    if (primaryForwardedHost && originUrl.host === primaryForwardedHost) {
      return true;
    }
  }

  const parsedAppUrl = parseHost(appUrl);
  if (parsedAppUrl && originUrl.origin === parsedAppUrl.origin) {
    return true;
  }

  // AI Studio preview proxy hosts (*.run.app)
  if (originUrl.protocol === 'https:' && originUrl.hostname.endsWith('.run.app')) {
    return true;
  }

  return false;
}

/**
 * Resolves the Host header to forward to Remotion Studio so reverse-proxied
 * same-app requests satisfy Remotion's validateSameOrigin check while
 * unauthorized third-party origins remain rejected.
 */
export function resolveForwardedHost(headers, appUrl = process.env.APP_URL) {
  const origin = headers.origin;
  if (typeof origin !== 'string') {
    return headers.host;
  }

  const originUrl = parseHost(origin);
  if (!originUrl) {
    return headers.host;
  }

  if (isAllowedOrigin(originUrl, headers, appUrl)) {
    return originUrl.host;
  }

  return headers.host;
}
