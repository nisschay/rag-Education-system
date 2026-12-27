import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import ConfirmDialog from '@/components/ConfirmDialog';
import Dialog from '@/components/Dialog';
import { createCourse, deleteCourse, getCourses } from '@/lib/api';
import { useSession } from '@/lib/session';

function NewCourseDialog({ onClose }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const onSubmit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const course = await createCourse(form.get('name'), form.get('description'));
      navigate(`/courses/${course.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog title="New course" onClose={onClose}>
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="name" className="mb-1.5 block font-medium">
            Name
          </label>
          <input id="name" name="name" required autoFocus maxLength={120} className="field" />
        </div>
        <div>
          <label htmlFor="description" className="mb-1.5 block font-medium">
            Description <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="description" name="description" maxLength={500} className="field" />
        </div>
        {error ? (
          <p role="alert" className="notice-error">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? 'Creating...' : 'Create course'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Courses() {
  const { user } = useSession();
  const [courses, setCourses] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCourses(await getCourses());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => void load(), [load]);

  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Courses</h1>
          {user.isDemo ? null : (
            <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
              New course
            </button>
          )}
        </div>

        {error ? (
          <div role="alert" className="card p-8 text-center">
            <p>{error}</p>
            <button type="button" onClick={load} className="btn mt-4">
              Try again
            </button>
          </div>
        ) : !courses ? (
          <p role="status" className="py-16 text-center text-muted">
            Loading...
          </p>
        ) : courses.length === 0 ? (
          <div className="card px-6 py-16 text-center">
            <h2 className="text-lg font-semibold">No courses yet</h2>
            <p className="mt-1 text-muted">Create one for each subject, so answers only use the right files.</p>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <li key={course.id} className="card relative flex flex-col p-5 transition-colors hover:border-control">
                <h2 className="font-medium [overflow-wrap:anywhere]">
                  {/* Stretches over the whole card. */}
                  <Link to={`/courses/${course.id}`} className="after:absolute after:inset-0 after:rounded-xl">
                    {course.name}
                  </Link>
                </h2>
                <p className="mt-1 text-muted [overflow-wrap:anywhere]">{course.description}</p>
                <div className="mt-auto flex h-8 items-end justify-between pt-4 text-xs text-muted">
                  {course.file_count} {course.file_count === 1 ? 'file' : 'files'}
                  {user.isDemo ? null : (
                    <button
                      type="button"
                      onClick={() => setDeleting(course)}
                      aria-label={`Delete ${course.name}`}
                      className="btn relative z-10 h-7 px-2 text-xs"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creating ? <NewCourseDialog onClose={() => setCreating(false)} /> : null}
      {deleting ? (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message="Its files and chat will be deleted too. This cannot be undone."
          action="Delete course"
          onConfirm={async () => {
            await deleteCourse(deleting.id);
            await load();
          }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </main>
  );
}
