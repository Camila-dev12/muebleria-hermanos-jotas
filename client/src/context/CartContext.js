import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createOrder } from '../services/ordersService';
import { loadCart, reconcileCart, saveCart, toCartProduct } from '../utils/cart';

const CartContext = createContext(null);

const IDLE_CHECKOUT = { status: 'idle', order: null, error: '' };

/**
 * Mensaje para un pedido que falló. Si no hubo respuesta clara del servidor (corte de red
 * o error 5xx), el pedido pudo haberse registrado igual: se avisa para no duplicarlo.
 */
function checkoutErrorMessage(error) {
  if (error.status === 401) {
    return 'Tu sesión venció. Iniciá sesión de nuevo para finalizar la compra.';
  }
  if (!error.status || error.status >= 500) {
    return 'No pudimos confirmar tu pedido. Antes de reintentar, revisá en "Mis pedidos" si quedó registrado.';
  }
  return error.message;
}

export function CartProvider({ children }) {
  // Los avisos (cambios de precio o stock) se guardan junto a los ítems porque se calculan a la vez.
  const [{ items, notices }, setCart] = useState(() => ({ items: loadCart(), notices: [] }));
  // El estado de la compra vive acá y no en la página: si el usuario sale de /carrito
  // mientras el pedido está en curso y vuelve, no puede enviarlo dos veces.
  const [checkoutState, setCheckoutState] = useState(IDLE_CHECKOUT);
  const checkoutInProgress = useRef(false);

  useEffect(() => {
    saveCart(items);
  }, [items]);

  const add = useCallback((product) => {
    setCart((cart) => {
      const quantity = cart.items.find((item) => item.product._id === product._id)?.quantity ?? 0;
      if (product.stock != null && quantity >= product.stock) return cart;

      const updated = { product: toCartProduct(product), quantity: quantity + 1 };
      return {
        ...cart,
        items:
          quantity === 0
            ? [...cart.items, updated]
            : cart.items.map((item) => (item.product._id === product._id ? updated : item)),
      };
    });
  }, []);

  const remove = useCallback((productId) => {
    setCart((cart) => ({
      ...cart,
      items: cart.items
        .map((item) => (item.product._id === productId ? { ...item, quantity: item.quantity - 1 } : item))
        .filter((item) => item.quantity > 0),
    }));
  }, []);

  const removeItem = useCallback((productId) => {
    setCart((cart) => ({ ...cart, items: cart.items.filter((item) => item.product._id !== productId) }));
  }, []);

  /** Actualiza el carrito con los datos actuales de la API: un Map de id -> producto (o null si ya no existe). */
  const applyProducts = useCallback((productsById) => {
    setCart((cart) => reconcileCart(cart.items, productsById));
  }, []);

  /**
   * Registra el pedido y, si sale bien, vacía el carrito.
   * @returns {Promise<number|undefined>} el status HTTP si falló, para que la página pueda reaccionar.
   */
  const checkout = useCallback(async () => {
    if (checkoutInProgress.current || items.length === 0) return undefined;

    checkoutInProgress.current = true;
    setCheckoutState({ ...IDLE_CHECKOUT, status: 'loading' });

    try {
      const order = await createOrder(items);
      setCart({ items: [], notices: [] });
      setCheckoutState({ ...IDLE_CHECKOUT, status: 'success', order });
      return undefined;
    } catch (error) {
      setCheckoutState({ ...IDLE_CHECKOUT, status: 'error', error: checkoutErrorMessage(error) });
      return error.status;
    } finally {
      checkoutInProgress.current = false;
    }
  }, [items]);

  /** Descarta el resultado de la última compra. No hace nada si hay una en curso. */
  const resetCheckout = useCallback(() => {
    if (!checkoutInProgress.current) setCheckoutState(IDLE_CHECKOUT);
  }, []);

  const value = useMemo(
    () => ({
      items,
      notices,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      total: items.reduce((sum, item) => sum + item.product.precio * item.quantity, 0),
      quantityOf: (productId) => items.find((item) => item.product._id === productId)?.quantity ?? 0,
      add,
      remove,
      removeItem,
      applyProducts,
      checkout,
      resetCheckout,
      checkoutState,
      isCheckingOut: checkoutState.status === 'loading',
    }),
    [items, notices, add, remove, removeItem, applyProducts, checkout, resetCheckout, checkoutState]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart debe usarse dentro de un CartProvider');
  }
  return context;
}
