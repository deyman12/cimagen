/**
 * Generic request/response worker client (CQ-103, SEC-010).
 *
 * Fixes the structural gap both pre-Gen2 clients had: `worker.onerror` was never
 * wired, so a crashed worker left every pending promise hanging forever, and the
 * singleton worker was never recreated afterwards.
 */
import type { WorkerRequestId } from "./protocol.js";

export type ClassifiedResponse = {
  id: WorkerRequestId;
  /** null means success; a string is forwarded to reject(). */
  error: string | null;
  result: unknown;
};

export type RequestWorkerClient<Request extends { id: WorkerRequestId }> = {
  /**
   * Sends `buildRequest(id)` and resolves with the worker result. The result is
   * typed by the caller (boundary cast): the wire layer only knows it as `unknown`.
   */
  request<T>(buildRequest: (id: WorkerRequestId) => Request): Promise<T>;
  terminate(): void;
};

export type CreateRequestWorkerOptions = {
  /** Prefix for error messages, e.g. "background-removal". */
  label: string;
  /** Worker construction is left to the caller: Vite requires the literal
   * `new URL("./x.js", import.meta.url)` inside the feature module itself. */
  createWorker: () => Worker;
  /** Turn a raw worker message into the common envelope, or null to ignore. */
  classify: (data: unknown) => ClassifiedResponse | null;
  /** 0 (default) disables the timeout; opt in per feature when measured. */
  timeoutMs?: number;
  /**
   * Sees every crash, including one that lands after the worker already answered
   * and nothing is pending — that crash cannot travel through `request()`, whose
   * promise is settled. Features that show crashes in their own UI (palette,
   * SEC-010) need this channel; the same text rejects the pending callers.
   */
  onCrash?: (message: string) => void;
};

export function createRequestWorker<Request extends { id: WorkerRequestId }>(
  options: CreateRequestWorkerOptions,
): RequestWorkerClient<Request> {
  const { label, createWorker, classify, timeoutMs = 0, onCrash } = options;

  type Pending = {
    resolve: (value: unknown) => void;
    reject: (reason: Error) => void;
    timer?: ReturnType<typeof setTimeout>;
  };
  let worker: Worker | null = null;
  let nextId = 0;
  const pending = new Map<WorkerRequestId, Pending>();

  function failAll(error: Error): void {
    for (const entry of pending.values()) {
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(error);
    }
    pending.clear();
  }

  function ensureWorker(): Worker {
    if (!worker) {
      worker = createWorker();
      worker.onmessage = (event: MessageEvent<unknown>) => {
        const classified = classify(event.data);
        if (!classified) return;
        const entry = pending.get(classified.id);
        if (!entry) return;
        pending.delete(classified.id);
        if (entry.timer) clearTimeout(entry.timer);
        if (classified.error !== null) {
          entry.reject(new Error(classified.error));
        } else {
          entry.resolve(classified.result);
        }
      };
      worker.onerror = (event: ErrorEvent) => {
        // The crashed worker is discarded; the next request builds a fresh one.
        const message = `${label} worker crashed: ${event.message || "unknown error"}`;
        failAll(new Error(message));
        worker = null;
        onCrash?.(message);
      };
    }
    return worker;
  }

  return {
    request<T>(buildRequest: (id: WorkerRequestId) => Request): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        nextId += 1;
        const id = nextId;
        const entry: Pending = {
          resolve: resolve as (value: unknown) => void,
          reject,
        };
        if (timeoutMs > 0) {
          entry.timer = setTimeout(() => {
            if (pending.delete(id)) {
              reject(
                new Error(`${label} worker timed out after ${timeoutMs}ms`),
              );
            }
          }, timeoutMs);
        }
        pending.set(id, entry);
        try {
          ensureWorker().postMessage(buildRequest(id));
        } catch (err) {
          if (pending.delete(id) && entry.timer) clearTimeout(entry.timer);
          reject(
            new Error(
              `${label} worker failed to start: ${err instanceof Error ? err.message : String(err)}`,
            ),
          );
        }
      });
    },
    terminate(): void {
      failAll(new Error(`${label} worker terminated`));
      worker?.terminate();
      worker = null;
    },
  };
}
