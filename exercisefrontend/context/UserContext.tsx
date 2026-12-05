import {AppState} from 'react-native';
import React, {createContext, SetStateAction, useEffect, useRef, useState} from 'react';
import {authTokenObj, User} from '../interfaces/types';
import {API_URL, apiFetch, getSessionGeneration, loadSession, storeSessionProfile, readResponse, onConnectionFailure, onSessionExpired} from '../services/api';
import {startAuthTiming} from '../services/authTiming';
import SplashScreen from 'react-native-splash-screen';

interface UserContextTypes {
  user: User | undefined;
  setUser: React.Dispatch<SetStateAction<User | undefined>>;
  isAuthenticated: boolean | undefined;
  setIsAuthenticated: React.Dispatch<SetStateAction<boolean | undefined>>;
  token: authTokenObj | undefined | null;
  setToken: React.Dispatch<SetStateAction<authTokenObj | undefined | null>>;
  isReady: boolean;
  offline?: boolean;
  reconnectCount?: number;
}
export const UserContext = createContext<UserContextTypes | undefined>(undefined);

export const UserContextProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User>();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | undefined>(false);
  const [token, setToken] = useState<authTokenObj | undefined | null>();
  const [isReady, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const account = useRef(user);
  account.current = user;
  useEffect(() => {
    if (isAuthenticated && user) {
      void storeSessionProfile(user, getSessionGeneration()).catch(() => {});
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    let active = true;
    let failed = false;
    let pending = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const markReady = () => { setReady(true); SplashScreen.hide(); };
    const timing = startAuthTiming('session restoration');
    const verify = async (startup = false) => {
      if (!active || pending) { return; }
      pending = true;
      const generation = getSessionGeneration();
      try {
        const session = await loadSession();
        if (!active || generation !== getSessionGeneration()) { return; }
        if (startup) { timing('device session read'); }
        if (!session.hasCredentials) { return; }
        if (startup && session.user) {
          setUser(session.user);
          setIsAuthenticated(true);
          setOffline(true);
          markReady();
          timing('cached navigation enabled');
        }
        const profile = await readResponse(await apiFetch(`${API_URL}/user/`));
        if (startup) { timing('profile verified'); }
        if (!active || generation !== getSessionGeneration() || !profile?.id) { return; }
        if (!account.current || startup) {
          setUser(profile);
        } else if (account.current.id === profile.id && account.current.image_url !== profile.image_url) {
          setUser(previous => previous && previous.id === profile.id ? {...previous, image_url: profile.image_url} : previous);
        }
        setIsAuthenticated(true);
        setOffline(false);
        if (failed || (startup && session.user)) {
          setReconnectCount(count => count + 1);
        }
        failed = false;
        clearTimeout(retry);
      } catch {
        if (active && generation === getSessionGeneration()) { scheduleRetry(); }
      } finally {
        pending = false;
        if (active && startup) {
          markReady();
          timing('startup settled');
        }
      }
    };
    const scheduleRetry = () => {
      failed = true;
      setOffline(true);
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (AppState.currentState === 'active') { void verify(); }
      }, 5000);
    };
    const stopFailure = onConnectionFailure(() => {
      if (account.current) { scheduleRetry(); }
    });
    const stopExpiry = onSessionExpired(() => {
      clearTimeout(retry);
      failed = false;
      setOffline(false);
      setUser(undefined);
      setToken(null);
      setIsAuthenticated(false);
    });
    const foreground = AppState.addEventListener('change', next => {
      if (next === 'active' && (failed || account.current)) { void verify(); }
    });
    const profileRefresh = setInterval(() => {
      if (account.current && AppState.currentState === 'active') { void verify(); }
    }, 45 * 60 * 1000);
    void verify(true);
    return () => {
      active = false;
      clearTimeout(retry);
      clearInterval(profileRefresh);
      foreground.remove();
      stopFailure();
      stopExpiry();
    };
  }, []);
  return <UserContext.Provider value={{user, setUser, isAuthenticated, setIsAuthenticated, token, setToken, isReady, offline: isAuthenticated && offline, reconnectCount}}>{children}</UserContext.Provider>;
};
