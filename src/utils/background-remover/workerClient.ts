/**
 * Background-removal worker client (formerly workerClient.js). Same module-singleton
 * API `runBackgroundRemovalWorker(task, payload)`; crash recovery + optional
 * timeouts now come from the shared createRequestWorker (CQ-103/SEC-010).
 */
import { createRequestWorker } from "../../shared/workers/createRequestWorker.js";
import type { ClassifiedResponse } from "../../shared/workers/createRequestWorker.js";
import type { BackgroundRemovalRequest } from "../../shared/workers/protocol.js";
import type { BackgroundRemovalTask } from "../../shared/workers/protocol.js";

const client = createRequestWorker<BackgroundRemovalRequest>({
  label: "background-removal",
  createWorker: () =>
    new Worker(
      new URL("../../workers/backgroundRemovalWorker.js", import.meta.url),
      { type: "module" },
    ),
  classify: (data): ClassifiedResponse | null => {
    if (
      typeof data === "object" &&
      data !== null &&
      typeof (data as { id?: unknown }).id === "number"
    ) {
      const envelope = data as {
        id: number;
        error?: unknown;
        result?: unknown;
      };
      return {
        id: envelope.id,
        error:
          typeof envelope.error === "string" && envelope.error.length > 0
            ? envelope.error
            : null,
        result: envelope.result,
      };
    }
    return null;
  },
});

export function runBackgroundRemovalWorker(
  task: BackgroundRemovalTask,
  payload: unknown,
): Promise<unknown> {
  return client.request((id) => ({ id, task, payload }));
}
