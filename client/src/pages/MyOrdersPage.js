import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyOrders } from '../services/ordersService';

function formatPrice(value) {
  return `$${Number(value || 0).toLocaleString('es-AR')}`;
}

function formatDate(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    getMyOrders()
      .then((data) => {
        if (!cancelled) setOrders(Array.isArray(data) ? data : []);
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
  }, []);

  return (
    <section className="section orders-page">
      <div className="page-heading">
        <p className="eyebrow">Mi cuenta</p>
        <h1>Mis pedidos</h1>
        <p>Historial de compras registradas con tu cuenta.</p>
      </div>

      {loading && (
        <p className="catalog-message" aria-busy="true">
          Cargando tus pedidos…
        </p>
      )}

      {!loading && error && (
        <div className="catalog-message catalog-message--error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="auth-card orders-empty">
          <p>Todavía no realizaste pedidos.</p>
          <Link className="button" to="/productos">
            Explorar catálogo
          </Link>
        </div>
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <article key={order._id} className="order-card">
              <header className="order-card__header">
                <div>
                  <span className="order-card__label">Pedido #{String(order._id).slice(-6)}</span>
                  {order.createdAt && <p className="order-card__date">{formatDate(order.createdAt)}</p>}
                </div>
                <span className="order-card__status">{order.estado || 'confirmado'}</span>
              </header>

              <ul className="order-card__items">
                {(order.items || []).map((item, index) => (
                  <li key={`${order._id}-${item.producto || index}`} className="order-card__item">
                    <span>
                      {item.nombre} × {item.cantidad}
                    </span>
                    <span>{formatPrice(item.subtotal ?? item.precioUnitario * item.cantidad)}</span>
                  </li>
                ))}
              </ul>

              <footer className="order-card__footer">
                <span>Total</span>
                <strong>{formatPrice(order.total)}</strong>
              </footer>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyOrdersPage;
