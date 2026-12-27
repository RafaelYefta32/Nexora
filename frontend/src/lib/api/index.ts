import { authApi, restApi, type RestApi } from "./rest-api";

/**
 * The single entry point the UI talks to (backed by the Go REST API + Firebase Auth).
 */
export type KnowledgeApi = RestApi;

export const api: KnowledgeApi = restApi;
export { authApi };
export { ApiError, API_BASE_URL, setTokenProvider } from "./client";
