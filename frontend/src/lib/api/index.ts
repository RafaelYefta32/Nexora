import { mockApi, type MockApi } from "./mock-api";

/**
 * The single entry point the UI talks to.
 * Swap `mockApi` for a REST implementation to move onto the Go backend.
 */
export type KnowledgeApi = MockApi;

export const api: KnowledgeApi = mockApi;

export { ApiError, API_BASE_URL } from "./client";
