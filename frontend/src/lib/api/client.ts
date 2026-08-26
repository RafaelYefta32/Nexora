/**
 * Transport shim.
 *
 * Everything the app does goes through the `KnowledgeApi` interface in
 * `./index.ts`. Today it is fulfilled by an in-memory mock (`./mock-api.ts`).
 * To move to a Go REST backend later, implement the same interface with
 * `request()` below and swap the export in `./index.ts` — no UI changes.
 */

export const API_BASE_URL = "/api/v1";

/** Simulated network latency for the mock layer, in ms. */
export const MOCK_LATENCY = 220;

export function delay<T>(value: T, ms: number = MOCK_LATENCY): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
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

/** Reserved for the future REST implementation. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const body = (await res.json()) as unknown;
  if (!res.ok) {
    const err = body as { error?: { code?: string; message?: string } };
    throw new ApiError(err.error?.code ?? "unknown", err.error?.message ?? res.statusText, res.status);
  }
  return body as T;
}
