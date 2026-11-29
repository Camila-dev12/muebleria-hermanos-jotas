import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';

const ACCOUNT_LINKS = [
  { to: '/perfil', label: 'Mi perfil' },
  { to: '/mis-pedidos', label: 'Mis pedidos' },
];

/**
 * Opciones de la cuenta del usuario. En escritorio es un menú desplegable, para que el navbar
 * no dependa del largo del nombre. En pantallas chicas las opciones se muestran siempre,
 * dentro del menú principal (ver App.css).
 *
 * @param {object} props.user - usuario con la sesión iniciada
 * @param {Function} props.onNavigate - se llama al elegir un link
 * @param {Function} props.onLogout - se llama al elegir "Cerrar sesión"
 */
function AccountMenu({ user, onNavigate, onLogout }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const firstName = user.nombre.trim().split(/\s+/)[0];

  // Se cierra con un clic afuera o con Escape, que además devuelve el foco al botón.
  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (!containerRef.current.contains(event.target)) setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current.focus();
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Si se sale del menú con Tab, se cierra. Sin relatedTarget (ej. un clic en una zona
  // sin foco) no se hace nada, porque de los clics se ocupa el efecto anterior.
  function handleBlur(event) {
    if (event.relatedTarget && !containerRef.current.contains(event.relatedTarget)) setOpen(false);
  }

  function handleNavigate() {
    setOpen(false);
    onNavigate();
  }

  return (
    <div className="account-menu" ref={containerRef} onBlur={handleBlur}>
      <button
        ref={buttonRef}
        type="button"
        className="account-menu__button"
        aria-label={`Cuenta de ${user.nombre}`}
        aria-expanded={open}
        aria-controls="account-menu-panel"
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <span className="account-menu__avatar" aria-hidden="true">{firstName.charAt(0).toUpperCase()}</span>
        <span className="account-menu__name">{firstName}</span>
        <svg className="account-menu__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div id="account-menu-panel" className={`account-menu__panel${open ? ' account-menu__panel--open' : ''}`}>
        <p className="account-menu__full-name">{user.nombre}</p>
        {ACCOUNT_LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) => (isActive ? 'navbar__link--active' : '')}
            onClick={handleNavigate}
          >
            {link.label}
          </NavLink>
        ))}
        <button type="button" className="account-menu__logout" onClick={onLogout}>
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

export default AccountMenu;
