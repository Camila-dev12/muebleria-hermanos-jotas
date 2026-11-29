import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children, requiredRole }) {
  const { user, loading, sessionError, retrySession, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <section className="auth-page">
        <p className="catalog-message" aria-busy="true">
          Verificando sesión…
        </p>
      </section>
    );
  }

  // Hay un token guardado pero no se pudo verificar: se ofrece reintentar en vez de pedir login.
  if (sessionError) {
    return (
      <section className="auth-page">
        <div className="catalog-message catalog-message--error" role="alert">
          <p>{sessionError}</p>
          <button type="button" className="button" onClick={retrySession}>
            Reintentar
          </button>
        </div>
      </section>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (requiredRole && user?.rol !== requiredRole) {
    return (
      <section className="auth-page">
        <div className="catalog-message catalog-message--error" role="alert">
          <h1>Acceso restringido</h1>
          <p>No tenés permisos para ingresar a esta sección.</p>
          <Link className="button" to="/">
            Volver al inicio
          </Link>
        </div>
      </section>
    );
  }

  return children;
}

export default ProtectedRoute;
