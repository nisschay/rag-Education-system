import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import Answer from '@/components/Answer';
import ConfirmDialog from '@/components/ConfirmDialog';
import Dialog from '@/components/Dialog';
import Files from '@/components/Files';
import { ask, clearMessages, getCourse, getMessages } from '@/lib/api';
import { demoQuestions } from '@/lib/demo';
import { useSession } from '@/lib/session';

const NEAR_BOTTOM_PX = 80;

function Question({ children }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-white [overflow-wrap:anywhere]">
        {children}
      </p>
    </div>
  );
}

export default function Course() {
  const { courseId } = useParams();
  const { user } = useSession();

  const [course, setCourse] = useState(null);
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState([]);
  const [loadError, setLoadError] = useState(null);

  const [draft, setDraft] = useState('');
  // The question being answered, with the answer so far.
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [source, setSource] = useState(null);
  const [showFiles, setShowFiles] = useState(false);
  const [clearing, setClearing] = useState(false);

  const scroller = useRef(null);
  const input = useRef(null);
  const followsAnswer = useRef(true);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [nextCourse, nextMessages] = await Promise.all([getCourse(courseId), getMessages(courseId)]);
      setCourse(nextCourse);
      setMessages(nextMessages);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [courseId]);

  useEffect(() => void load(), [load]);

  useEffect(() => {
    // Leaves the page alone when the reader has scrolled up.
    if (followsAnswer.current && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight;
    }
  }, [messages, pending, error]);

  useEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto';
      input.current.style.height = `${input.current.scrollHeight + 2}px`;
    }
  }, [draft, course]);

  const send = async (text) => {
    const question = text.trim();
    if (!question || pending) {
      return;
    }
    followsAnswer.current = true;
    setDraft('');
    setError(null);
    setPending({ question, answer: '' });
    try {
      const saved = await ask(courseId, question, (piece) =>
        setPending((current) => current && { ...current, answer: current.answer + piece }),
      );
      setMessages((current) => [...current, ...saved]);
    } catch (err) {
      setError(err.message);
      // Nothing was saved, so give the question back.
      setDraft((current) => current || question);
    } finally {
      setPending(null);
    }
  };

  if (loadError) {
    return (
      <div role="alert" className="px-4 py-24 text-center">
        <p>{loadError}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={load} className="btn">
            Try again
          </button>
          <Link to="/courses" className="btn">
            All courses
          </Link>
        </div>
      </div>
    );
  }
  if (!course) {
    return (
      <p role="status" className="py-24 text-center text-muted">
        Loading...
      </p>
    );
  }

  const hasReadyFile = files.some((file) => file.status === 'ready');
  const isReading = files.some((file) => file.status === 'pending');
  const suggestions = user.isDemo ? demoQuestions(courseId) : [];
  const unasked = suggestions.filter((question) => !messages.some((message) => message.content === question));

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:flex-row">
      <aside className="shrink-0 border-b border-line px-4 py-3 md:w-72 md:overflow-y-auto md:border-b-0 md:border-r md:py-5">
        <div className="flex items-start gap-3 md:block">
          <div className="min-w-0 flex-1">
            <Link to="/courses" className="hidden text-muted hover:text-ink md:inline">
              All courses
            </Link>
            <h1 className="text-lg font-semibold [overflow-wrap:anywhere] md:mt-3">{course.name}</h1>
            <p className="hidden text-muted [overflow-wrap:anywhere] md:block">{course.description}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowFiles((shown) => !shown)}
            aria-expanded={showFiles}
            className="btn h-8 px-3 md:hidden"
          >
            Files ({files.length})
          </button>
        </div>
        <div className={`mt-4 max-h-[45dvh] overflow-y-auto md:mt-6 md:block md:max-h-none ${showFiles ? '' : 'hidden'}`}>
          <Files courseId={courseId} readOnly={user.isDemo} onChange={setFiles} />
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Chat">
        <div
          ref={scroller}
          onScroll={({ currentTarget: box }) => {
            followsAnswer.current = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_BOTTOM_PX;
          }}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-6"
        >
          <div className="mx-auto max-w-2xl space-y-6" aria-live="polite" aria-busy={pending !== null}>
            {messages.length === 0 && !pending ? (
              <div className="py-8 text-center">
                <h2 className="text-lg font-semibold">
                  {hasReadyFile ? 'Ask about your files' : isReading ? 'Reading your files' : 'Add a file to start'}
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-muted">
                  {hasReadyFile
                    ? 'Answers cite the page or slide they come from. Select a number to read the passage.'
                    : isReading
                      ? 'You can ask questions as soon as the first one is ready.'
                      : 'Upload lecture notes, slides or a chapter, then ask questions about them.'}
                </p>
              </div>
            ) : null}

            {messages.map((message) =>
              message.role === 'user' ? (
                <Question key={message.id}>{message.content}</Question>
              ) : (
                <div key={message.id}>
                  <Answer content={message.content} sources={message.sources} onOpenSource={setSource} />
                  {message.sources.length > 0 ? (
                    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sources">
                      {message.sources.map((item) => (
                        <li key={item.number} className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setSource(item)}
                            className="max-w-full truncate rounded-md border border-line px-2 py-1 text-xs text-muted hover:bg-raised hover:text-ink"
                          >
                            {item.number}. {item.file}
                            {item.label ? `, ${item.label}` : ''}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ),
            )}

            {pending ? (
              <>
                <Question>{pending.question}</Question>
                {pending.answer ? <Answer content={pending.answer} /> : <p className="text-muted">Searching your files...</p>}
              </>
            ) : null}

            {error ? (
              <p role="alert" className="notice-error">
                {error}
              </p>
            ) : null}

            {unasked.length > 0 && !pending ? (
              <ul className="flex flex-col items-start gap-2" aria-label="Suggested questions">
                {unasked.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      onClick={() => send(question)}
                      className="btn h-auto whitespace-normal py-2 text-left font-normal"
                    >
                      {question}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
          className="shrink-0 px-4 pb-4"
        >
          <div className="mx-auto flex max-w-2xl items-end gap-2">
            <textarea
              ref={input}
              rows={1}
              maxLength={4000}
              aria-label="Your question"
              placeholder={hasReadyFile ? 'Ask a question' : 'Add a file first'}
              value={draft}
              disabled={!hasReadyFile}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
              className="field max-h-40 min-h-[44px] resize-none py-2.5"
            />
            <button type="submit" disabled={!draft.trim() || pending !== null} className="btn btn-primary h-11">
              Ask
            </button>
          </div>
          {messages.length > 0 ? (
            <div className="mx-auto mt-2 max-w-2xl text-xs text-muted">
              Answers can be wrong. Check the sources.{' '}
              <button type="button" onClick={() => setClearing(true)} disabled={pending !== null} className="link">
                Clear chat
              </button>
            </div>
          ) : null}
        </form>
      </section>

      {source ? (
        <Dialog title={source.file} onClose={() => setSource(null)}>
          <p className="mt-1 capitalize text-muted">{source.label}</p>
          <p className="mt-4 leading-relaxed [overflow-wrap:anywhere]">{source.text}</p>
          <div className="mt-6 flex justify-end">
            <button type="button" onClick={() => setSource(null)} className="btn">
              Close
            </button>
          </div>
        </Dialog>
      ) : null}

      {clearing ? (
        <ConfirmDialog
          title="Clear this chat?"
          message="All questions and answers in this course will be deleted. Your files stay."
          action="Clear chat"
          onConfirm={async () => {
            await clearMessages(courseId);
            setMessages([]);
          }}
          onClose={() => setClearing(false)}
        />
      ) : null}
    </div>
  );
}
