"use client";

// Small client island: gets only one string (the description), never the whole catalog
// and never the repository. It is still rendered to HTML on the server first.
import { useId, useState } from "react";
import styles from "./products.module.css";

export default function DescriptionToggle({ description }: { description: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Ukryj opis" : "Pokaż opis"}
      </button>
      <p id={panelId} hidden={!open} className={styles.description}>
        {description}
      </p>
    </div>
  );
}
