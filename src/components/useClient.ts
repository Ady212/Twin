"use client";

import { useEffect, useState } from "react";

/** Run a browser-only read after the page loads (localStorage isn't there during the static build). */
export function useClient<T>(read: () => T): T | undefined {
  const [v, setV] = useState<T>();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setV(read());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}
