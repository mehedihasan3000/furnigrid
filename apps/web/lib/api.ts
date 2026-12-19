import type { ApiError } from "@furnigrid/contracts";

export type ApiFailure = {
  ok: false;
  status: number;
  code: string | null;
  message: string;
  /** Parsed response body, for endpoints that return structured details. */
  body: unknown;
};

export type ApiSuccess<T> = { ok: true; status: number; data: T };

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/**
 * Same-origin JSON client. The browser only ever talks to the web origin, so
 * session cookies travel with every call and CORS never enters the picture.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "The API is not reachable. Check your connection and try again.",
      body: null,
    };
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (response.ok) {
    return { ok: true, status: response.status, data: body as T };
  }

  const parsed = body as { error?: ApiError["error"]; message?: string; code?: string } | null;
  const error = parsed?.error;
  return {
    ok: false,
    status: response.status,
    // Better Auth returns { message, code }; our own handlers return { error }.
    code: error?.code ?? parsed?.code ?? null,
    message: error?.message ?? parsed?.message ?? `Request failed with status ${response.status}.`,
    body,
  };
}
