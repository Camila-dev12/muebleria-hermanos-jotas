export const API_URL = process.env.REACT_APP_API_URL || '';
export const TOKEN_STORAGE_KEY = 'mhj_auth_token';

let unauthorizedHandler = null;

/**
 * Registra qué hacer cuando la API rechaza un token (401). Recibe el token rechazado.
 * Lo usa AuthContext para cerrar la sesión, sin que este módulo dependa de React.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function buildHeaders(body, token) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/**
 * Hace la petición y devuelve la respuesta completa (`data` y, en los listados, `pagination`).
 * Envía el token guardado, salvo con `auth: false` (login y registro).
 */
export async function apiRequestWithMeta(endpoint, { method = 'GET', body, auth = true } = {}) {
  const token = auth ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  let response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: buildHeaders(body, token),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('No pudimos conectarnos con el servidor. Probá de nuevo en unos minutos.');
  }

  const result = await response.json().catch(() => null);

  if (response.status === 401 && token) unauthorizedHandler?.(token);

  if (!response.ok) {
    const error = new Error(result?.error?.message || 'Ocurrió un error inesperado.');
    error.status = response.status;
    throw error;
  }

  if (!result) {
    throw new Error('No pudimos conectarnos con el servidor. Probá de nuevo en unos minutos.');
  }

  return result;
}

/** Igual que `apiRequestWithMeta`, pero devuelve solo el contenido de `data`. */
export async function apiRequest(endpoint, options) {
  const { data } = await apiRequestWithMeta(endpoint, options);
  return data;
}
