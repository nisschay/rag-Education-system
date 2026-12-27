import { useCallback, useEffect, useRef, useState } from 'react';

import ConfirmDialog from '@/components/ConfirmDialog';
import { deleteFile, getFiles, uploadFiles } from '@/lib/api';

const POLL_MS = 2000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_FILES = 10;

/** The files of a course: upload, progress and delete. */
export default function Files({ courseId, readOnly, onChange }) {
  const picker = useRef(null);
  const [files, setFiles] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState([]);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    try {
      const next = await getFiles(courseId);
      setFiles(next);
      onChange(next);
    } catch (error) {
      setProblems([error.message]);
    }
  }, [courseId, onChange]);

  useEffect(() => void load(), [load]);

  const isIndexing = files?.some((file) => file.status === 'pending');
  useEffect(() => {
    if (!isIndexing) {
      return undefined;
    }
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [isIndexing, load]);

  const onPick = async (event) => {
    const picked = [...event.target.files];
    event.target.value = '';
    if (picked.length === 0) {
      return;
    }
    if (picked.length > MAX_FILES) {
      setProblems([`Upload up to ${MAX_FILES} files at a time.`]);
      return;
    }

    const tooLarge = picked.filter((file) => file.size > MAX_FILE_BYTES);
    const found = tooLarge.map((file) => `${file.name}: larger than 15 MB.`);
    const rest = picked.filter((file) => !tooLarge.includes(file));
    setProblems(found);
    if (rest.length === 0) {
      return;
    }

    setUploading(true);
    try {
      const { skipped } = await uploadFiles(courseId, rest);
      setProblems([...found, ...skipped.map((file) => `${file.name}: ${file.reason}`)]);
      await load();
    } catch (error) {
      setProblems([...found, error.message]);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Files</h2>
        {readOnly ? null : (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx"
              onChange={onPick}
              className="hidden"
              aria-label="Files to upload"
            />
            <button type="button" onClick={() => picker.current.click()} disabled={uploading} className="btn h-8 px-3">
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </>
        )}
      </div>

      {problems.length > 0 ? (
        <ul role="alert" className="notice-error mt-3 space-y-1 text-xs [overflow-wrap:anywhere]">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      {files?.length === 0 ? (
        <p className="mt-3 text-muted">Add PDF, DOCX or PPTX files, up to 15 MB each. Answers will come from them.</p>
      ) : null}

      <ul className="mt-3 space-y-1">
        {files?.map((file) => (
          <li key={file.id} className="flex items-start gap-2 rounded-lg py-1.5">
            <div className="min-w-0 flex-1">
              <p className="[overflow-wrap:anywhere]">{file.name}</p>
              {file.status === 'pending' ? <p className="text-xs text-muted">Reading...</p> : null}
              {file.status === 'failed' ? <p className="text-xs text-danger">{file.error}</p> : null}
            </div>
            {readOnly ? null : (
              <button
                type="button"
                onClick={() => setDeleting(file)}
                aria-label={`Delete ${file.name}`}
                className="btn h-7 px-2 text-xs"
              >
                Delete
              </button>
            )}
          </li>
        ))}
      </ul>

      {deleting ? (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message="New answers will no longer use it."
          action="Delete file"
          onConfirm={async () => {
            await deleteFile(courseId, deleting.id);
            await load();
          }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
