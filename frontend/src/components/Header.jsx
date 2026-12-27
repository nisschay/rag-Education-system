import { Link } from 'react-router-dom';

import Logo from '@/components/Logo';
import { useSession } from '@/lib/session';

export default function Header() {
  const { user, signOut } = useSession();

  return (
    <header className="shrink-0 border-b border-line bg-panel">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link to="/courses" className="flex items-center gap-2 whitespace-nowrap font-semibold">
          <Logo />
          <span className={user.isDemo ? 'hidden sm:inline' : ''}>RAG Education</span>
        </Link>
        <p className="ml-auto truncate text-muted">
          {user.isDemo ? 'Demo with sample files' : <span className="hidden sm:inline">{user.name}</span>}
        </p>
        <button type="button" onClick={signOut} className="btn h-8 px-3">
          {user.isDemo ? 'Exit demo' : 'Sign out'}
        </button>
      </div>
    </header>
  );
}
