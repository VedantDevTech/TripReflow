"use client";

/**
 * Lightweight browser API helper for `/api/account/*` endpoints.
 * Automatically attaches double-submit CSRF tokens on mutating requests (`POST`, `PATCH`, `DELETE`).
 */

let cachedCsrfToken: string | null = null;

export async function getBrowserCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  const res = await fetch("/api/auth/csrf", {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Could not initialize security token. Please refresh the page.");
  }
  const data = (await res.json()) as { csrfToken?: string };
  cachedCsrfToken = data.csrfToken ?? "";
  return cachedCsrfToken;
}

export interface ApiJsonResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  code?: string;
  message?: string;
}

export async function accountApiFetch<T>(
  url: string,
  options?: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
  }
): Promise<ApiJsonResult<T>> {
  const method = options?.method ?? "GET";
  const headers: Record<string, string> = {};

  if (method !== "GET") {
    const csrfToken = await getBrowserCsrfToken();
    headers["x-csrf-token"] = csrfToken;
    if (options?.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
  }

  let res = await fetch(url, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  // If CSRF token rotated/expired, refresh once and retry safely
  if (res.status === 403 && method !== "GET") {
    const freshToken = await getBrowserCsrfToken(true);
    headers["x-csrf-token"] = freshToken;
    res = await fetch(url, {
      method,
      headers,
      body:
        options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  }

  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    json = {};
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: typeof json.code === "string" ? json.code : "REQUEST_FAILED",
      message:
        typeof json.message === "string"
          ? json.message
          : "Request could not be completed right now.",
    };
  }

  return {
    ok: true,
    status: res.status,
    data: json as T,
  };
}

export function generateClientRecordId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}
