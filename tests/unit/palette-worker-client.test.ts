import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  runPaletteExtraction,
  subscribePaletteWorkerCrash,
  terminatePaletteWorker,
} from "../../src/features/color-palette-extractor/lib/paletteWorkerClient.js";
import type { PaletteExtractionResult } from "../../src/features/color-palette-extractor/lib/paletteWorkerClient.js";

/**
 * B4: the palette now runs on the shared createRequestWorker. These tests pin the
 * two things the old hand-rolled client did and that the browser spec
 * (tests/workers/palette-crash-recovery.spec.ts) depends on: a crash reaches the
 * UI even after the worker answered, and the next request gets a fresh worker.
 */

type FakeWorker = {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message: string }) => void) | null;
  posted: unknown[];
  terminated: boolean;
  postMessage(message: unknown): void;
  terminate(): void;
};

const built: FakeWorker[] = [];

function newFakeWorker(): FakeWorker {
  const worker: FakeWorker = {
    onmessage: null,
    onerror: null,
    posted: [],
    terminated: false,
    postMessage: (message) => {
      worker.posted.push(message);
    },
    terminate: () => {
      worker.terminated = true;
    },
  };
  built.push(worker);
  return worker;
}

function latest(): FakeWorker {
  const worker = built.at(-1);
  if (!worker) {
    throw new Error("no worker was constructed");
  }
  return worker;
}

function latestId(): number {
  const message = latest().posted.at(-1) as { id: number };
  return message.id;
}

function successArm(overrides: Partial<PaletteExtractionResult> = {}) {
  return {
    id: latestId(),
    palette: [{ hex: "#ffffff", rgb: { r: 255, g: 255, b: 255 }, hsl: { h: 0, s: 0, l: 100 }, percentage: 100 }],
    average: { hex: "#ffffff", rgb: { r: 255, g: 255, b: 255 }, hsl: { h: 0, s: 0, l: 100 } },
    sampleCount: 12,
    ...overrides,
  };
}

const PIXELS = [{ r: 1, g: 2, b: 3 }];

function extract() {
  return runPaletteExtraction({ pixels: PIXELS, colorCount: 5 });
}

beforeEach(() => {
  built.length = 0;
  vi.stubGlobal(
    "Worker",
    function FakeWorkerConstructor() {
      return newFakeWorker();
    } as unknown as typeof Worker,
  );
});

afterEach(() => {
  terminatePaletteWorker();
  vi.unstubAllGlobals();
});

describe("palette worker client (shared createRequestWorker)", () => {
  it("sends the frozen request arm and resolves the flattened success arm", async () => {
    const pending = extract();
    const sent = latest().posted.at(-1) as Record<string, unknown>;
    expect(sent).toMatchObject({ pixels: PIXELS, colorCount: 5 });
    expect(typeof sent["id"]).toBe("number");

    latest().onmessage?.({ data: successArm() });
    await expect(pending).resolves.toMatchObject({ sampleCount: 12 });
  });

  it("rejects with the worker's own error message", async () => {
    const pending = extract();
    latest().onmessage?.({ data: { id: latestId(), error: "Palette extraction failed" } });
    await expect(pending).rejects.toThrow("Palette extraction failed");
  });

  it("ignores messages that are not part of the protocol", async () => {
    const pending = extract();
    latest().onmessage?.({ data: null });
    latest().onmessage?.({ data: { notAnId: true } });
    latest().onmessage?.({ data: { id: latestId() } });
    latest().onmessage?.({ data: successArm({ sampleCount: 7 }) });
    await expect(pending).resolves.toMatchObject({ sampleCount: 7 });
  });

  it("rejects the in-flight request and notifies crash listeners on a crash", async () => {
    const crashes: string[] = [];
    const unsubscribe = subscribePaletteWorkerCrash((message) => crashes.push(message));
    const pending = extract();

    latest().onerror?.({ message: "simulated worker crash" });

    await expect(pending).rejects.toThrow("simulated worker crash");
    expect(crashes).toEqual(["palette worker crashed: simulated worker crash"]);
    unsubscribe();
  });

  it("still reports a crash that lands after the worker answered (SEC-010)", async () => {
    const crashes: string[] = [];
    const unsubscribe = subscribePaletteWorkerCrash((message) => crashes.push(message));
    const pending = extract();
    latest().onmessage?.({ data: successArm() });
    await pending;

    latest().onerror?.({ message: "simulated worker crash" });
    expect(crashes).toEqual(["palette worker crashed: simulated worker crash"]);
    unsubscribe();
  });

  it("builds a fresh worker for the request after a crash", async () => {
    const pending = extract();
    latest().onerror?.({ message: "died" });
    await expect(pending).rejects.toThrow("died");

    const rebuilt = extract();
    expect(built.length).toBe(2);
    latest().onmessage?.({ data: successArm() });
    await expect(rebuilt).resolves.toBeTruthy();
  });

  it("stops notifying after unsubscribe", () => {
    const crashes: string[] = [];
    subscribePaletteWorkerCrash((message) => crashes.push(message))();
    const pending = extract();
    latest().onerror?.({ message: "died" });
    void pending.catch(() => undefined);
    expect(crashes).toEqual([]);
  });
});
