import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, View } from 'react-native';
import {
  cerrarSesionServidor,
  clearSession,
  getStoredSession,
  saveSession,
  setOnUnauthorized,
  updateStoredUser,
} from '@/services/api';
import { cancelarTodasNotificaciones } from '@/utils/notificaciones';

export interface SessionData {
  access_token: string;
  refresh_token: string | null;
  user: Record<string, unknown>;
}

type LogoutReason = 'manual' | 'expired' | 'inactivity' | null;

interface AuthContextValue {
  session: SessionData | null;
  loadingSession: boolean;
  logoutReason: LogoutReason;
  loginSuccess: (data: SessionData) => Promise<void>;
  logout: (reason?: 'manual' | 'expired' | 'inactivity') => Promise<void>;
  userUpdated: (partialUser: Record<string, unknown>) => Promise<void>;
  clearLogoutReason: () => void;
}

const INACTIVITY_TIMEOUT_MS =
  Number(process.env.EXPO_PUBLIC_INACTIVITY_TIMEOUT_MS) || 5 * 60 * 1000;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [logoutReason, setLogoutReason] = useState<LogoutReason>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const sessionRef = useRef<SessionData | null>(null);
  sessionRef.current = session;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const logout = useCallback(
    async (reason: 'manual' | 'expired' | 'inactivity' = 'manual') => {
      stopTimer();
      try {
        if (reason === 'manual') {
          try {
            await cerrarSesionServidor();
          } catch (error) {
            console.warn('No se pudo cerrar la sesión en el servidor:', error);
          }
        }
      } finally {
        try {
          await cancelarTodasNotificaciones();
        } catch (error) {
          console.warn('No se pudieron cancelar las notificaciones:', error);
        } finally {
          try {
            await clearSession();
          } catch (error) {
            console.error('No se pudo borrar la sesión local:', error);
          } finally {
            setLogoutReason(reason === 'manual' ? null : reason);
            setSession(null);
          }
        }
      }
    },
    [stopTimer]
  );

  const resetInactivityTimer = useCallback(() => {
    if (!sessionRef.current) return;
    lastActivityRef.current = Date.now();
    stopTimer();
    timerRef.current = setTimeout(() => {
      logout('inactivity');
    }, INACTIVITY_TIMEOUT_MS);
  }, [logout, stopTimer]);

  const loginSuccess = useCallback(async (data: SessionData) => {
    const nextSession: SessionData = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      user: data.user,
    };
    await saveSession(nextSession);
    setLogoutReason(null);
    setSession(nextSession);
  }, []);

  const userUpdated = useCallback(async (partialUser: Record<string, unknown>) => {
    const merged = await updateStoredUser({
      ...partialUser,
      ...(typeof partialUser?.name === 'string'
        ? { user_metadata: { full_name: partialUser.name } }
        : {}),
    });
    setSession((prev) => (prev ? { ...prev, user: merged } : prev));
  }, []);

  const clearLogoutReason = useCallback(() => setLogoutReason(null), []);

  useEffect(() => {
    let mounted = true;
    setOnUnauthorized(() => {
      if (mounted) {
        stopTimer();
        setLogoutReason('expired');
        setSession(null);
      }
    });

    getStoredSession()
      .then((saved: SessionData | null) => {
        if (mounted && saved) setSession(saved);
      })
      .catch((error: unknown) => {
        console.error('No se pudo recuperar la sesión almacenada:', error);
        if (mounted) setSession(null);
      })
      .finally(() => {
        if (mounted) setLoadingSession(false);
      });

    return () => {
      mounted = false;
      stopTimer();
      setOnUnauthorized(null);
    };
  }, [stopTimer]);

  useEffect(() => {
    if (session) {
      resetInactivityTimer();
    } else {
      stopTimer();
    }
  }, [session, resetInactivityTimer, stopTimer]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && sessionRef.current) {
        const elapsed = Date.now() - lastActivityRef.current;
        if (elapsed >= INACTIVITY_TIMEOUT_MS) {
          logout('inactivity');
        } else {
          resetInactivityTimer();
        }
      }
    });
    return () => subscription.remove();
  }, [logout, resetInactivityTimer]);

  const value: AuthContextValue = {
    session,
    loadingSession,
    logoutReason,
    loginSuccess,
    logout,
    userUpdated,
    clearLogoutReason,
  };

  return (
    <AuthContext.Provider value={value}>
      <View
        style={{ flex: 1 }}
        onStartShouldSetResponderCapture={() => {
          resetInactivityTimer();
          return false;
        }}
      >
        {children}
      </View>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
