/**
 * HTTP client shared by the REST API layer.
 *
 * Defaults to `/api/v1`, which Vite proxies to the Go backend (`http://localhost:8000`)
 * during development. Override with `VITE_API_URL` (e.g. `https://api.example.com/api/v1`).
 */

function resolveApiBaseUrl(raw: string | undefined): string {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) return "/api/v1";
  if (trimmed.endsWith("/api/v1")) return trimmed;
  if (trimmed.endsWith("/api")) return `${trimmed}/v1`;
  if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/api/v1`;
  return trimmed;
}

const configuredBase = import.meta.env["VITE_API_URL"] as string | undefined;
export const API_BASE_URL = resolveApiBaseUrl(configuredBase);

/** Simulated network latency for the legacy mock layer, in ms. */
export const MOCK_LATENCY = 220;

export function delay<T>(value: T, ms: number = MOCK_LATENCY): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setTokenProvider(provider: TokenProvider | null) {
  tokenProvider = provider;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = tokenProvider ? await tokenProvider() : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(
      "network_error",
      "Tidak dapat terhubung ke server backend. Pastikan server Go berjalan.",
      0,
    );
  }

  const rawText = await res.text();
  let body: unknown = null;
  if (rawText) {
    try {
      body = JSON.parse(rawText) as unknown;
    } catch {
      body = null;
    }
  }

  if (!res.ok) {
    let code = "unknown";
    let message = res.statusText || "Permintaan gagal";

    if (body && typeof body === "object" && "error" in body) {
      const errField = (body as { error?: unknown }).error;
      if (typeof errField === "string") {
        message = errField;
        code = `http_${res.status}`;
      } else if (errField && typeof errField === "object") {
        const obj = errField as { code?: string; message?: string };
        code = obj.code ?? `http_${res.status}`;
        message = obj.message ?? message;
      }
    }

    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }

    throw new ApiError(code, message, res.status);
  }

  return body as T;
}
