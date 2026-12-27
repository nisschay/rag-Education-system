import { useState } from 'react';

import Dialog from '@/components/Dialog';

export default function ConfirmDialog({ title, message, action, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <p className="mt-2 text-muted">{message}</p>
      {error ? (
        <p role="alert" className="notice-error mt-4">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn">
          Cancel
        </button>
        <button type="button" onClick={confirm} disabled={busy} className="btn btn-danger">
          {busy ? 'Working...' : action}
        </button>
      </div>
    </Dialog>
  );
}
