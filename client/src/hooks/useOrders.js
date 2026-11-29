import { useEffect, useState } from 'react';
import { getMyOrders } from '../services/ordersService';

/** Agrega los pedidos nuevos sin repetir los que ya estaban (puede pasar si se crea uno entre páginas). */
function mergeOrders(current, next) {
  const ids = new Set(current.map((order) => order._id));
  return [...current, ...next.filter((order) => !ids.has(order._id))];
}

/**
 * Carga los pedidos del usuario, de a una página.
 * `loadMore` trae la página siguiente y `retry` repite la última petición.
 */
function useOrders() {
  // Es un objeto para que `retry` pueda repetir la misma página creando una copia.
  const [request, setRequest] = useState({ page: 1 });
  const [orders, setOrders] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    getMyOrders(request.page)
      .then(({ data, pagination }) => {
        if (cancelled) return;
        setOrders((current) => (request.page === 1 ? data : mergeOrders(current, data)));
        setHasMore(Boolean(pagination?.hasNextPage));
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [request]);

  return {
    orders,
    hasMore,
    loading,
    error,
    loadMore: () => setRequest(({ page }) => ({ page: page + 1 })),
    retry: () => setRequest(({ page }) => ({ page })),
  };
}

export default useOrders;
