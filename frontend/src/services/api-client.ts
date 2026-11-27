/**
 * Thin fetch wrapper for the backend API.
 *
 * - Always sends cookies (the session lives in an httpOnly cookie).
 * - Unwraps the `{ success, data, meta }` envelope.
 * - Throws ApiError with the server's code/message so UI can show it.
 * - Emits a global "session-expired" event on 401 so the app can redirect to login.
 */
export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const SESSION_EXPIRED_EVENT = 'tms:session-expired';
const API_BASE = '/api';

type Query = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = await response.json();
    return new ApiError(response.status, body?.error?.code ?? 'ERROR', body?.error?.message ?? response.statusText, body?.error?.details);
  } catch {
    return new ApiError(response.status, 'NETWORK_ERROR', response.statusText || 'Request failed');
  }
}

async function request<T>(method: string, path: string, options: { query?: Query; body?: unknown; form?: FormData } = {}): Promise<{ data: T; meta?: PageMeta }> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;
  if (options.form) body = options.form;
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), { method, headers, body, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
  }

  if (response.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return { data: undefined as T };
  const json = await response.json();
  return { data: json.data as T, meta: json.meta };
}

export const api = {
  get: async <T>(path: string, query?: Query) => (await request<T>('GET', path, { query })).data,
  getPage: <T>(path: string, query?: Query) => request<T>('GET', path, { query }) as Promise<{ data: T; meta: PageMeta }>,
  post: async <T>(path: string, body?: unknown) => (await request<T>('POST', path, { body })).data,
  put: async <T>(path: string, body?: unknown) => (await request<T>('PUT', path, { body })).data,
  patch: async <T>(path: string, body?: unknown) => (await request<T>('PATCH', path, { body })).data,
  delete: async <T = void>(path: string) => (await request<T>('DELETE', path)).data,
  /** multipart/form-data upload (POST by default). */
  upload: async <T>(path: string, form: FormData, method: 'POST' | 'PATCH' = 'POST') => (await request<T>(method, path, { form })).data,
};

/** URL for links/`<img src>` pointing at an API file endpoint (cookies are sent automatically). */
export const apiUrl = (path: string, query?: Query) => buildUrl(path, query);

/** Downloads a file from the API and triggers the browser's save dialog. */
export async function downloadFile(path: string, query?: Query, fallbackName = 'download'): Promise<void> {
  const response = await fetch(buildUrl(path, query), { credentials: 'include' });
  if (!response.ok) throw await parseError(response);
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename="([^"]+)"/i.exec(disposition)?.[1];
  const fileName = encoded ? decodeURIComponent(encoded) : (plain ?? fallbackName);

  const url = URL.createObjectURL(await response.blob());
  const anchor = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Builds FormData, JSON-encoding arrays and skipping empty values. */
export function toFormData(fields: Record<string, unknown>, files: Record<string, File[] | File | undefined | null> = {}): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    form.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  }
  for (const [key, value] of Object.entries(files)) {
    if (!value) continue;
    (Array.isArray(value) ? value : [value]).forEach((file) => form.append(key, file));
  }
  return form;
}
