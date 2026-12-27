import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { loadSession, saveSession, setSignedOutHandler } from '@/lib/api';
import * as demo from '@/lib/demo';

const SessionContext = createContext(null);
const DEMO_USER = { name: 'Demo', isDemo: true };

const currentUser = () => (demo.isDemo() ? DEMO_USER : (loadSession()?.user ?? null));

export function SessionProvider({ children }) {
  const [user, setUser] = useState(currentUser);

  useEffect(() => {
    setSignedOutHandler(() => {
      saveSession(null);
      setUser(null);
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      signIn(session) {
        saveSession(session);
        setUser(session.user);
      },
      signOut() {
        if (demo.isDemo()) {
          demo.stopDemo();
        } else {
          saveSession(null);
        }
        setUser(currentUser());
      },
      startDemo() {
        demo.startDemo();
        setUser(DEMO_USER);
      },
    }),
    [user],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
