import { StrictMode, Suspense, lazy, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';

import Header from '@/components/Header';
import { SessionProvider, useSession } from '@/lib/session';
import Courses from '@/pages/Courses';
import Login from '@/pages/Login';
import '@/index.css';

// Markdown and formula rendering are most of the code, and only this page needs them.
const Course = lazy(() => import('@/pages/Course'));

// A tab that was open during a deploy asks for files that no longer exist. Reloading gets the new ones.
window.addEventListener('vite:preloadError', () => window.location.reload());

function Loading() {
  return (
    <p role="status" className="py-24 text-center text-muted">
      Loading...
    </p>
  );
}

function SignedOutOnly() {
  const { user } = useSession();
  return user ? <Navigate to="/courses" replace /> : <Outlet />;
}

function SignedInOnly() {
  const { user } = useSession();
  if (!user) {
    return <Navigate to="/" replace />;
  }
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </div>
  );
}

/** A link that opens the app with sample courses and no sign-up. */
function Demo() {
  const { user, startDemo } = useSession();
  useEffect(startDemo, [startDemo]);
  return user?.isDemo ? <Navigate to="/courses" replace /> : <Loading />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<SignedOutOnly />}>
            <Route path="/" element={<Login />} />
          </Route>
          <Route path="/demo" element={<Demo />} />
          <Route element={<SignedInOnly />}>
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:courseId" element={<Course />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  </StrictMode>,
);
