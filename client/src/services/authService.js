import { apiRequest } from './httpClient';

export function registerUser({ nombre, email, password }) {
  return apiRequest('/api/auth/registro', {
    method: 'POST',
    body: { nombre, email, password },
    auth: false,
  });
}

export function loginUser({ email, password }) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });
}

export function getProfile() {
  return apiRequest('/api/auth/perfil');
}
