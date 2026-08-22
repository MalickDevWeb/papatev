/**
 * authFetch.ts
 * Wrapper autour de fetch() qui injecte le token JWT conservé uniquement en mémoire.
 */
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeoutMs = init?.signal ? undefined : 15000;
  const timeoutController = timeoutMs !== undefined ? new AbortController() : undefined;
  const timeoutId = timeoutController ? setTimeout(() => timeoutController.abort(), timeoutMs) : undefined;
  const method = (init?.method || "GET").toUpperCase();
  const defaultHeaders: Record<string, string> = {};
  if (authToken) {
    defaultHeaders["Authorization"] = `Bearer ${authToken}`;
  }

  const customHeaders = init?.headers ? new Headers(init.headers) : new Headers();
  
  // Merge default auth headers with any provided headers
  for (const [key, value] of Object.entries(defaultHeaders)) {
    if (!customHeaders.has(key)) {
      customHeaders.set(key, value);
    }
  }

  const finalInit = {
    ...init,
    headers: customHeaders,
    cache: init?.cache || (method === "GET" ? "no-store" : undefined),
    signal: init?.signal || timeoutController?.signal,
  };

  try {
    return await fetch(input, finalInit);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
