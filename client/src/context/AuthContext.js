import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getProfile, loginUser, registerUser } from '../services/authService';
import { setUnauthorizedHandler, TOKEN_STORAGE_KEY } from '../services/httpClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [sessionError, setSessionError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const persistSession = useCallback(({ token: newToken, user: newUser }) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
    setLoading(false);
    setSessionError('');
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setLoading(false);
    setSessionError('');
  }, []);

  // Si la API rechaza el token en cualquier petición (ej. venció), se cierra la sesión.
  // Se compara con el token actual por si llega tarde la respuesta de una sesión anterior.
  useEffect(() => {
    setUnauthorizedHandler((rejectedToken) => {
      if (rejectedToken === localStorage.getItem(TOKEN_STORAGE_KEY)) logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Al recargar la página hay token pero no usuario: se pide el perfil para recuperar la sesión.
  useEffect(() => {
    if (!token || user) return undefined;

    let cancelled = false;
    setLoading(true);
    setSessionError('');

    getProfile()
      .then((profile) => {
        if (cancelled) return;
        setUser(profile);
        setLoading(false);
      })
      .catch((error) => {
        // Con un 401 la sesión ya se cerró (ver el efecto anterior). Ante cualquier otra falla
        // (red, servidor caído) se conserva el token, porque puede seguir siendo válido.
        if (cancelled || error.status === 401) return;
        setSessionError('No pudimos verificar tu sesión. Revisá tu conexión y probá de nuevo.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user, attempt]);

  const retrySession = useCallback(() => setAttempt((current) => current + 1), []);

  const login = useCallback(
    async (credentials) => {
      const session = await loginUser(credentials);
      persistSession(session);
      return session.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async (data) => {
      const session = await registerUser(data);
      persistSession(session);
      return session.user;
    },
    [persistSession]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      sessionError,
      retrySession,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.rol === 'admin',
      login,
      register,
      logout,
    }),
    [user, token, loading, sessionError, retrySession, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}
