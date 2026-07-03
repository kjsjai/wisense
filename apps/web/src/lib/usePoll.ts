import { useEffect, useRef, useState } from "react";
import { get } from "./api";

/**
 * Poll a GET endpoint on an interval. Used by the sensing-lab pages, which
 * refresh live mock data (the API is the only data source — architecture.md §5).
 */
export function usePoll<T>(path: string, intervalMs: number, enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () =>
      get<T>(pathRef.current)
        .then((d) => {
          if (alive) {
            setData(d);
            setError(null);
          }
        })
        .catch((e) => alive && setError(e instanceof Error ? e.message : "request failed"));
    load();
    const t = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [intervalMs, enabled]);

  return { data, error };
}
