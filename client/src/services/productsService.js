import { API_URL, apiRequest } from './httpClient';

export function getProducts() {
  return apiRequest('/api/productos?limit=50');
}

export function getProduct(id) {
  return apiRequest(`/api/productos/${id}`);
}

/**
 * Busca varios productos por id.
 * @returns {Promise<Map<string, object|null>>} id -> producto, o null si ya no existe.
 *   Falla si alguna petición falla por otro motivo (por ejemplo, un corte de red).
 */
export async function getProductsByIds(ids) {
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        return [id, await getProduct(id)];
      } catch (error) {
        if (error.status === 404 || error.status === 400) return [id, null];
        throw error;
      }
    })
  );
  return new Map(entries);
}

export function createProduct(product) {
  return apiRequest('/api/productos', { method: 'POST', body: product });
}

export function updateProduct(id, product) {
  return apiRequest(`/api/productos/${id}`, { method: 'PUT', body: product });
}

export function deleteProduct(id) {
  return apiRequest(`/api/productos/${id}`, { method: 'DELETE' });
}

export function imageUrl(img) {
  if (!img) return `${API_URL}/assets/img/placeholder.svg`;
  if (/^https?:\/\//.test(img)) return img;
  return `${API_URL}/${img.replace(/^\//, '')}`;
}
