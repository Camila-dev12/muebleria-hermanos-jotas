import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import CartControl from '../components/CartControl';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import useCartSync from '../hooks/useCartSync';
import { imageUrl } from '../services/productsService';
import { formatPrice } from '../utils/formatPrice';

/** Estados en los que el servidor rechazó el pedido porque cambió el precio, el stock o el producto. */
const OUTDATED_CART_STATUSES = [404, 409];

function CartPage() {
  const { isAuthenticated, loading: sessionLoading, sessionError, retrySession } = useAuth();
  const { items, notices, count, total, removeItem, checkout, checkoutState, resetCheckout, isCheckingOut } = useCart();
  const { syncing, syncError, sync } = useCartSync();
  const navigate = useNavigate();
  const location = useLocation();

  // Al salir se descarta el resultado, para no volver a mostrar una compra anterior.
  useEffect(() => resetCheckout, [resetCheckout]);

  async function handleCheckout() {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }

    const failedStatus = await checkout();
    if (OUTDATED_CART_STATUSES.includes(failedStatus)) sync();
  }

  if (checkoutState.status === 'success') {
    const { order } = checkoutState;

    return (
      <section className="section cart-page">
        <div className="auth-card cart-message" role="status">
          <p className="eyebrow">Pedido #{String(order._id).slice(-6)}</p>
          <h1>¡Gracias por tu compra!</h1>
          <p>
            Registramos tu pedido por un total de <strong>{formatPrice(order.total)}</strong>.
          </p>
          <div className="cart-message__actions">
            <Link className="button" to="/mis-pedidos">Ver mis pedidos</Link>
            <Link className="button button--ghost" to="/productos">Seguir comprando</Link>
          </div>
        </div>
      </section>
    );
  }

  function checkoutLabel() {
    if (isCheckingOut) return 'Procesando pedido…';
    if (sessionLoading) return 'Verificando sesión…';
    if (syncing) return 'Actualizando carrito…';
    return 'Finalizar Compra';
  }

  return (
    <section className="section cart-page">
      <div className="page-heading">
        <p className="eyebrow">Tu compra</p>
        <h1>Carrito</h1>
      </div>

      {notices.length > 0 && (
        <ul className="cart-notices" role="status">
          {notices.map((notice) => <li key={notice}>{notice}</li>)}
        </ul>
      )}

      {checkoutState.error && (
        <p className="form-error cart-page__error" role="alert">{checkoutState.error}</p>
      )}

      {items.length === 0 ? (
        <div className="auth-card cart-message">
          <p>Tu carrito está vacío.</p>
          <Link className="button" to="/productos">Explorar catálogo</Link>
        </div>
      ) : (
        <div className="cart-layout">
          <ul className="cart-items" aria-label="Productos del carrito">
            {items.map(({ product, quantity }) => (
              <li key={product._id} className="cart-item">
                <img className="cart-item__image" src={imageUrl(product.img)} alt="" />
                <div className="cart-item__info">
                  <Link className="cart-item__name" to={`/productos/${product._id}`}>{product.nombre}</Link>
                  <span className="cart-item__price">{formatPrice(product.precio)} por unidad</span>
                  <div className="cart-item__actions">
                    <CartControl product={product} />
                    <button
                      type="button"
                      className="link-button link-button--danger"
                      onClick={() => removeItem(product._id)}
                      disabled={isCheckingOut}
                    >
                      Eliminar <span className="sr-only">{product.nombre} del carrito</span>
                    </button>
                  </div>
                </div>
                <strong className="cart-item__subtotal">{formatPrice(product.precio * quantity)}</strong>
              </li>
            ))}
          </ul>

          <aside className="cart-summary" aria-label="Resumen de la compra">
            <h2>Resumen</h2>
            <dl className="cart-summary__rows">
              <div>
                <dt>Unidades</dt>
                <dd>{count}</dd>
              </div>
              <div className="cart-summary__total">
                <dt>Total</dt>
                <dd>{formatPrice(total)}</dd>
              </div>
            </dl>

            {syncError && <p className="cart-summary__hint" role="status">{syncError}</p>}

            {sessionError ? (
              <>
                <p className="form-error" role="alert">{sessionError}</p>
                <button type="button" className="button" onClick={retrySession}>Reintentar</button>
              </>
            ) : (
              <button
                type="button"
                className="button"
                onClick={handleCheckout}
                disabled={isCheckingOut || sessionLoading || syncing}
              >
                {checkoutLabel()}
              </button>
            )}

            {!isAuthenticated && !sessionLoading && !sessionError && (
              <p className="cart-summary__hint">
                Para finalizar la compra tenés que iniciar sesión. Tu carrito queda guardado.
              </p>
            )}
            <Link className="link-button" to="/productos">← Seguir comprando</Link>
          </aside>
        </div>
      )}
    </section>
  );
}

export default CartPage;
