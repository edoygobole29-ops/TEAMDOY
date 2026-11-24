/**
 * Safely parses JSON from a Fetch Response without ever throwing a raw
 * "Unexpected token '<'" SyntaxError when a proxy or server returns HTML.
 */
export async function parseJsonResponse(res) {
  const rawText = await res.text();
  if (!rawText) {
    return { data: null, isHtml: false };
  }

  const trimmed = rawText.trim();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const looksLikeHtml =
    trimmed.startsWith('<') || contentType.includes('text/html');

  if (looksLikeHtml) {
    return { data: null, isHtml: true };
  }

  try {
    return { data: JSON.parse(trimmed), isHtml: false };
  } catch (_err) {
    return { data: null, isHtml: false };
  }
}

/**
 * Performs a fetch request expecting JSON, retrying briefly if an upstream
 * proxy returns a transient 502/503/504 HTML response during server restart.
 */
export async function fetchJsonWithRetry(url, options = {}, maxRetries = 2) {
  let attempt = 0;
  let lastRes = null;
  let lastParsed = { data: null, isHtml: false };

  while (attempt <= maxRetries) {
    lastRes = await fetch(url, options);
    lastParsed = await parseJsonResponse(lastRes);

    const isTransientProxyHtml =
      lastParsed.isHtml ||
      lastRes.status === 502 ||
      lastRes.status === 503 ||
      lastRes.status === 504;

    if (!isTransientProxyHtml || attempt === maxRetries) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
    attempt += 1;
  }

  return {
    res: lastRes,
    data: lastParsed.data,
    isHtml: lastParsed.isHtml,
  };
}
