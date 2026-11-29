import { apiRequest } from './httpClient';

export function getMyOrders() {
  return apiRequest('/api/pedidos');
}

export function getMyOrder(id) {
  return apiRequest(`/api/pedidos/${id}`);
}
