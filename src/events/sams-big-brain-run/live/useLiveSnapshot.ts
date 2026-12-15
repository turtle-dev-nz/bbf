import { useEffect, useState } from "react";
import { fetchSnapshot, type LiveSnapshot } from "./liveData";

type LiveSnapshotState = {
  snapshot: LiveSnapshot | null;
  error: string | null;
};

/**
 * Polls the live-data proxy. An empty `url` does nothing (the caller supplies mock or planned data).
 * The position is delayed by design, so there is no point polling fast; hidden tabs skip a turn.
 */
export function useLiveSnapshot(url: string, intervalMs = 2 * 60 * 1000): LiveSnapshotState {
  const [state, setState] = useState<LiveSnapshotState>({ snapshot: null, error: null });

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();

    const load = () => {
      if (document.visibilityState === "hidden") return;
      fetchSnapshot(url, controller.signal)
        .then((snapshot) => setState({ snapshot, error: null }))
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          // Keep the last good snapshot on screen; just report the failure.
          setState((prev) => ({ ...prev, error: e instanceof Error ? e.message : String(e) }));
        });
    };

    load();
    const id = window.setInterval(load, intervalMs);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, [url, intervalMs]);

  return state;
}
