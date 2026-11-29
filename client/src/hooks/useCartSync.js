import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { getProductsByIds } from '../services/productsService';

/**
 * Actualiza precios y stock del carrito con los datos de la API, al abrir la página
 * y cada vez que se llama a `sync()`. El carrito guardado puede tener datos viejos.
 */
function useCartSync() {
  const { items, applyProducts } = useCart();
  const [request, setRequest] = useState(0);
  const [syncing, setSyncing] = useState(items.length > 0);
  const [syncError, setSyncError] = useState('');

  // Ref para leer los ítems actuales sin volver a pedirlos cada vez que cambia una cantidad.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const ids = itemsRef.current.map((item) => item.product._id);
    if (ids.length === 0) {
      setSyncing(false);
      return undefined;
    }

    let cancelled = false;
    setSyncing(true);
    setSyncError('');

    getProductsByIds(ids)
      .then((productsById) => {
        if (!cancelled) applyProducts(productsById);
      })
      .catch(() => {
        if (!cancelled) {
          setSyncError('No pudimos actualizar los precios y el stock. Se van a verificar al finalizar la compra.');
        }
      })
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [request, applyProducts]);

  const sync = useCallback(() => setRequest((current) => current + 1), []);

  return { syncing, syncError, sync };
}

export default useCartSync;
