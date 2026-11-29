import { useEffect, useState } from "react";

export type AsyncState<T> =
  | { status: "loading"; data?: T; error?: undefined }
  | { status: "success"; data: T; error?: undefined }
  | { status: "error"; data?: T; error: Error };

interface Options {
  /** Keep showing the previous result while the next one loads (e.g. when filters change). */
  keepPrevious?: boolean;
  /** Change this number to run the request again (a "Try again" button). */
  retryToken?: number;
}

/** Runs `fn` whenever `key` changes and cancels the previous run. Pass key = null to skip. */
export function useAsync<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>, { keepPrevious = false, retryToken = 0 }: Options = {}) {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });

  useEffect(() => {
    if (key === null) {
      setState({ status: "loading" });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ status: "loading", data: keepPrevious ? s.data : undefined }));
    fn(ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setState({ status: "success", data });
      },
      (error: Error) => {
        if (ctrl.signal.aborted || error?.name === "AbortError") return;
        setState((s) => ({ status: "error", error, data: keepPrevious ? s.data : undefined }));
      },
    );
    return () => ctrl.abort();
    // `fn` is keyed by `key`; re-running on every render would refetch endlessly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retryToken]);

  return { ...state, idle: key === null };
}
