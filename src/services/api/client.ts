/**
 * Calls BRDRS-BACKEND. Every response comes wrapped as
 *
 *   success: { success: true, message, data? }
 *   failure: { success: false, message, errors?, code? }
 *
 * where `errors` (Zod validation, status 400) are "<dotted.path>: <message>"
 * strings. Requests carry the session's access token; a 401 refreshes the
 * tokens once and retries, and signs out if the refresh fails.
 */
import { API_BASE_URL } from "@/config/env";
import {
  getSession,
  setSession,
  toSession,
  type AuthResponse,
} from "@/services/session";

export interface ApiFieldError {
  /** Dotted path in the request body; "" for errors about the whole body. */
  path: string;
  message: string;
}

export class ApiError extends Error {
  /** HTTP status, or 0 when the server couldn't be reached. */
  readonly status: number;
  readonly fieldErrors: ApiFieldError[];
  /** What went wrong, for code to check, like "EMAIL_NOT_VERIFIED". */
  readonly code: string | null;
  /** What goes with it, like how many tries are left. */
  readonly facts: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    fieldErrors: ApiFieldError[] = [],
    code: string | null = null,
    facts: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
    this.facts = facts;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

const NETWORK_MESSAGE =
  "We can’t reach BRDRS right now. Check your connection and try again.";
const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again.";

/**
 * A message to show for a failed request: the server's own for 4xx errors,
 * which are written for people (the first field's when validation failed),
 * and `fallback` for anything else.
 */
export function errorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  if (error.isNetworkError) return NETWORK_MESSAGE;
  if (error.status >= 500) return fallback;
  // A validation error's own message is just "Validation failed".
  return error.fieldErrors[0]?.message || error.message || fallback;
}

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue | QueryValue[]>;
  body?: unknown;
  /** Send the access token. Default true; sign-in calls turn it off. */
  auth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ApiEnvelope<T> {
  message: string;
  data: T;
}

interface ErrorBody {
  message?: unknown;
  errors?: unknown;
  code?: unknown;
  facts?: Record<string, unknown>;
}

function buildUrl(path: string, query?: RequestOptions["query"]) {
  const url = new URL(API_BASE_URL + path);
  for (const [key, value] of Object.entries(query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null && item !== "") {
        url.searchParams.append(key, String(item));
      }
    }
  }
  return url;
}

function parseFieldError(entry: string): ApiFieldError {
  const separator = entry.indexOf(": ");
  if (separator === -1) return { path: "", message: entry.trim() };
  return {
    path: entry.slice(0, separator).trim(),
    message: entry.slice(separator + 2).trim(),
  };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function toApiError(response: Response) {
  const body = (await readBody(response)) as ErrorBody | null;
  const message =
    typeof body?.message === "string" ? body.message : response.statusText;
  const fieldErrors = Array.isArray(body?.errors)
    ? body.errors
        .filter((entry): entry is string => typeof entry === "string")
        .map(parseFieldError)
    : [];
  const code = typeof body?.code === "string" ? body.code : null;
  return new ApiError(message, response.status, fieldErrors, code, body?.facts);
}

async function send(
  method: string,
  path: string,
  options: RequestOptions,
  token: string | null,
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options.headers,
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError(NETWORK_MESSAGE, 0);
  }
}

/** One refresh at a time, however many requests got a 401 together. */
let refreshing: Promise<string | null> | null = null;

/** Swaps the refresh token for new tokens; null when that fails. */
function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    const refreshToken = getSession()?.refreshToken;
    if (!refreshToken) return null;
    try {
      const response = await send(
        "POST",
        "/auth/refresh-token",
        { body: { refreshToken } },
        null,
      );
      if (!response.ok) return null;
      const body = (await readBody(response)) as { data?: AuthResponse } | null;
      if (!body?.data?.accessToken) return null;
      const session = toSession(body.data);
      setSession(session);
      return session.accessToken;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Sends a request and returns the response, if it succeeded. */
async function sendRequest(
  method: string,
  path: string,
  options: RequestOptions,
): Promise<Response> {
  const useAuth = options.auth ?? true;
  const token = useAuth ? (getSession()?.accessToken ?? null) : null;
  let response = await send(method, path, options, token);

  if (response.status === 401 && token) {
    const fresh = await refreshAccessToken();
    if (!fresh) {
      setSession(null);
      throw new ApiError(SESSION_ENDED_MESSAGE, 401);
    }
    response = await send(method, path, options, fresh);
  }

  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Sends a request and returns the whole envelope, message included. */
export async function apiRequest<T = undefined>(
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const response = await sendRequest(method, path, options);
  const body = (await readBody(response)) as Partial<ApiEnvelope<T>> | null;
  return {
    message: typeof body?.message === "string" ? body.message : "",
    data: body?.data as T,
  };
}

type Options = Omit<RequestOptions, "body">;

/** Shorthands that return just `data`. */
export const api = {
  get: async <T>(path: string, options?: Options) =>
    (await apiRequest<T>("GET", path, options)).data,
  /** For the few responses that aren't an envelope, like CSV files. */
  getText: async (path: string, options: Options = {}) =>
    (await sendRequest("GET", path, options)).text(),
  post: async <T = undefined>(
    path: string,
    body?: unknown,
    options?: Options,
  ) => (await apiRequest<T>("POST", path, { ...options, body })).data,
  put: async <T = undefined>(path: string, body?: unknown, options?: Options) =>
    (await apiRequest<T>("PUT", path, { ...options, body })).data,
  patch: async <T = undefined>(
    path: string,
    body?: unknown,
    options?: Options,
  ) => (await apiRequest<T>("PATCH", path, { ...options, body })).data,
  delete: async <T = undefined>(path: string, options?: Options) =>
    (await apiRequest<T>("DELETE", path, options)).data,
};
