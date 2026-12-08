"use client";

// Modal for the intercepted route /product-list/<id>/image.
// <dialog>.showModal() makes the page behind it inert, traps Tab inside and closes on Escape.
// Closing = router.back(): the URL returns to the product page and Forward reopens the modal.
// Focus: remembered on open (the "enlarge" link) and given back when the modal unmounts.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export default function ImageModal({ title, children }: { title: string; children: React.ReactNode }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      // Runs when the slot no longer renders the modal (Back, Close, Escape, other navigation).
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const close = () => router.back();

  return (
    <dialog
      ref={dialogRef}
      className="image-modal"
      aria-labelledby="image-modal-title"
      onCancel={(event) => {
        // Escape: let the router close the modal so the URL changes too.
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        // Click on the backdrop (outside the content box) closes the modal.
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="image-modal-body">
        <div className="image-modal-header">
          <h2 id="image-modal-title">{title}</h2>
          <button type="button" onClick={close} autoFocus>
            Zamknij
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
