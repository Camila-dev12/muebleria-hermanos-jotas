import { formatPrice } from './formatPrice';

export const CART_STORAGE_KEY = 'mhj_cart';

/** Deja solo los datos del producto que usa el carrito, para no guardar de más en el navegador. */
export function toCartProduct({ _id, nombre, precio, img, stock }) {
  return { _id, nombre, precio, img, stock };
}

function isValidItem(item) {
  return (
    typeof item?.product?._id === 'string' &&
    typeof item.product.nombre === 'string' &&
    Number.isFinite(item.product.precio) &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0
  );
}

/** Lee el carrito guardado. Si no hay, o los datos están dañados, empieza vacío. */
export function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter(isValidItem) : [];
  } catch {
    return [];
  }
}

export function saveCart(items) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Sin almacenamiento disponible, el carrito sigue funcionando hasta recargar la página.
  }
}

/**
 * Compara el carrito con los datos actuales de los productos.
 * Quita los que ya no están disponibles, ajusta cantidades al stock y actualiza precios.
 *
 * @param {Map<string, object|null>} productsById - null indica que el producto ya no existe.
 *   Los productos que no están en el Map quedan como estaban.
 * @returns {{ items: object[], notices: string[] }} el carrito actualizado y un aviso por cada cambio.
 */
export function reconcileCart(items, productsById) {
  const notices = [];

  const updatedItems = items.flatMap((item) => {
    const { _id, nombre, precio } = item.product;
    if (!productsById.has(_id)) return [item];

    const latest = productsById.get(_id);
    if (!latest || latest.stock === 0) {
      notices.push(`Quitamos "${nombre}" porque ya no está disponible.`);
      return [];
    }

    if (latest.precio !== precio) {
      notices.push(`El precio de "${latest.nombre}" cambió de ${formatPrice(precio)} a ${formatPrice(latest.precio)}.`);
    }

    let { quantity } = item;
    if (latest.stock != null && quantity > latest.stock) {
      quantity = latest.stock;
      notices.push(`Ajustamos la cantidad de "${latest.nombre}" a ${quantity}, que es el stock disponible.`);
    }

    return [{ product: toCartProduct(latest), quantity }];
  });

  return { items: updatedItems, notices };
}
