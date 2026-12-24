import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const LAST_ACTIVITY_KEY = 'lastActivityAt';

const isSessionInactive = () => {
  const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  return Boolean(lastActivity) && Date.now() - lastActivity >= INACTIVITY_TIMEOUT_MS;
};

const recordActivity = () => {
  localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initialize = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setLoading(false);
        return;
      }

      if (isSessionInactive()) {
        localStorage.removeItem('token');
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/auth/me');
        setUser(data.user);
      } catch {
        localStorage.removeItem('token');
        localStorage.removeItem(LAST_ACTIVITY_KEY);
      } finally {
        setLoading(false);
      }
    };

    initialize();
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    recordActivity();
    let inactivityTimer;

    const scheduleLogout = () => {
      window.clearTimeout(inactivityTimer);
      recordActivity();
      inactivityTimer = window.setTimeout(() => {
        logout();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isSessionInactive()) {
        logout();
        return;
      }
      scheduleLogout();
    };

    const activityEvents = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((eventName) => window.addEventListener(eventName, scheduleLogout, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    inactivityTimer = window.setTimeout(() => logout(), INACTIVITY_TIMEOUT_MS);

    return () => {
      window.clearTimeout(inactivityTimer);
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, scheduleLogout));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  const login = async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    localStorage.setItem('token', data.token);
    recordActivity();
    setUser(data.user);
  };

  const signup = async (payload) => {
    const { data } = await api.post('/auth/signup', payload);
    localStorage.setItem('token', data.token);
    recordActivity();
    setUser(data.user);
  };

  const logout = () => {
    if (localStorage.getItem('token')) {
      api.post('/auth/logout').catch(() => {});
    }
    localStorage.removeItem('token');
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
