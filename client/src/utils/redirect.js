/**
 * Ruta a la que hay que volver después de iniciar sesión o registrarse.
 * Es la que guardó quien mandó al usuario al login (`state.from`) o, si no hay, el inicio.
 */
export function getRedirectPath(location) {
  const from = location.state?.from;
  return from?.pathname ? `${from.pathname}${from.search || ''}` : '/';
}
