import { useEffect, useRef, useState } from 'react';

import Logo from '@/components/Logo';
import { googleLogin, login, register } from '@/lib/api';
import { useSession } from '@/lib/session';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';

function GoogleButton({ onCredential }) {
  const container = useRef(null);
  const latest = useRef(onCredential);
  latest.current = onCredential;

  useEffect(() => {
    const script = document.createElement('script');
    script.src = GOOGLE_SCRIPT;
    script.async = true;
    script.onload = () => {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: ({ credential }) => latest.current(credential),
      });
      window.google.accounts.id.renderButton(container.current, { size: 'large', width: 320, text: 'continue_with' });
    };
    document.head.append(script);
    return () => script.remove();
  }, []);

  return <div ref={container} className="mt-4 flex min-h-[44px] justify-center [color-scheme:light]" />;
}

/** What an answer looks like. Decorative, so hidden from screen readers. */
function Preview() {
  return (
    <div className="card mt-10 hidden max-w-xl space-y-4 p-5 lg:block" aria-hidden="true">
      <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-white">Why do cells need oxygen?</p>
      <p className="leading-relaxed">
        Oxygen is the <b>final electron acceptor</b> of the electron transport chain, where it becomes water{' '}
        <span className="rounded bg-raised px-1.5 text-xs font-medium text-accent">1</span>. Without it the chain stops, along
        with most ATP production.
      </p>
      <p className="w-fit rounded-md border border-line px-2 py-1 text-xs text-muted">1. Cellular respiration.pdf, page 6</p>
    </div>
  );
}

export default function Login() {
  const { signIn, startDemo } = useSession();
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (request) => {
    setBusy(true);
    setError(null);
    try {
      signIn(await request());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [name, email, password] = ['name', 'email', 'password'].map((field) => form.get(field));
    void run(() => (isNew ? register(name, email, password) : login(email, password)));
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-10 px-4 py-10 lg:max-w-6xl lg:grid-cols-[1fr_380px] lg:items-center lg:gap-16">
      <section>
        <div className="flex items-center gap-2 font-semibold">
          <Logo />
          RAG Education
        </div>
        <h1 className="mt-6 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          Study with a tutor that has read your notes.
        </h1>
        <p className="mt-3 max-w-xl text-balance text-base text-muted">
          Upload your course files, ask questions, and check every answer against the page it came from.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={startDemo} className="btn btn-primary h-11 px-5 text-base">
            Explore the demo
          </button>
          <span className="text-muted">Sample files, no account needed</span>
        </div>
        <Preview />
      </section>

      <section className="card p-6 sm:p-7" aria-labelledby="form-title">
        <h2 id="form-title" className="text-lg font-semibold">
          {isNew ? 'Create account' : 'Sign in'}
        </h2>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {isNew ? (
            <div>
              <label htmlFor="name" className="mb-1.5 block font-medium">
                Name
              </label>
              <input id="name" name="name" autoComplete="name" required maxLength={150} className="field" />
            </div>
          ) : null}
          <div>
            <label htmlFor="email" className="mb-1.5 block font-medium">
              Email
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required className="field" />
          </div>
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label htmlFor="password" className="font-medium">
                Password
              </label>
              {isNew ? <span className="text-xs text-muted">At least 8 characters</span> : null}
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={isNew ? 'new-password' : 'current-password'}
              required
              minLength={isNew ? 8 : undefined}
              className="field"
            />
          </div>

          {error ? (
            <p role="alert" className="notice-error">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy ? 'One moment...' : isNew ? 'Create account' : 'Sign in'}
          </button>
        </form>

        {GOOGLE_CLIENT_ID ? <GoogleButton onCredential={(credential) => run(() => googleLogin(credential))} /> : null}

        <p className="mt-5 text-center text-muted">
          {isNew ? 'Already have an account? ' : 'New here? '}
          <button
            type="button"
            onClick={() => {
              setIsNew(!isNew);
              setError(null);
            }}
            className="link"
          >
            {isNew ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </main>
  );
}
