"use client";

import { useEffect, useState } from "react";

// SC-004: bottom bar under 900px, sidebar at 900px and above.
const BREAKPOINT = 900;

export function useWide(): boolean {
  // Starts false on both server and the first client render so hydration matches; the effect
  // below (which only runs after hydration) corrects it to the real viewport width.
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= BREAKPOINT);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return wide;
}
