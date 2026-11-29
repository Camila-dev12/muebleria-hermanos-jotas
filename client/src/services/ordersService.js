import { apiRequest, apiRequestWithMeta } from './httpClient';

const ORDERS_PER_PAGE = 10;

/**
 * Registra un pedido con los ítems del carrito. El usuario sale del token y el total lo
 * calcula el servidor. `precioEsperado` hace que lo rechace si cambió el precio que vio el cliente.
 */
export function createOrder(cartItems) {
  return apiRequest('/api/pedidos', {
    method: 'POST',
    body: {
      items: cartItems.map(({ product, quantity }) => ({
        productoId: product._id,
        cantidad: quantity,
        precioEsperado: product.precio,
      })),
    },
  });
}

/** @returns {Promise<{ data: object[], pagination: object }>} */
export function getMyOrders(page = 1) {
  return apiRequestWithMeta(`/api/pedidos?page=${page}&limit=${ORDERS_PER_PAGE}`);
}

export function getMyOrder(id) {
  return apiRequest(`/api/pedidos/${id}`);
}
