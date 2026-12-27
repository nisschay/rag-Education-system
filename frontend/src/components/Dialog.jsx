import { useEffect, useId, useRef } from 'react';

/** A modal while mounted. The native element handles focus, Escape and the backdrop. */
export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="card m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-6 text-ink"
    >
      <h2 id={titleId} className="text-lg font-semibold [overflow-wrap:anywhere]">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
