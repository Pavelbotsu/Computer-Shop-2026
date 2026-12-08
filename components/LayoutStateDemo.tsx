"use client";

// Layout experiment (extension): small local state inside a component of the root layout.
// - Navigation through <Link>: the root layout stays mounted, only the page segment is
//   replaced, so the counter keeps its value.
// - Full reload (F5 / typing the URL): the browser loads a new document and React builds
//   a new tree, so the counter starts again from 0.
import { useState } from "react";

export default function LayoutStateDemo() {
  const [clicks, setClicks] = useState(0);

  return (
    <p>
      <button type="button" onClick={() => setClicks((value) => value + 1)}>
        Licznik w layoucie: <span aria-live="polite">{clicks}</span>
      </button>
    </p>
  );
}
