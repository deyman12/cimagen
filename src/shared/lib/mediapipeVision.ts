/**
 * MediaPipe tasks-vision bootstrap (formerly src/utils/mediapipeVision.js —
 * behavior unchanged). Resolves the locally bundled wasm set once and caches it.
 */

import * as TasksVision from "@mediapipe/tasks-vision";

type VisionFileset = Awaited<
  ReturnType<typeof TasksVision.FilesetResolver.forVisionTasks>
>;

export type MediaPipeVisionTasks = typeof TasksVision & {
  vision: VisionFileset;
  wasmRoot: string;
};

let cachedVisionTasks: MediaPipeVisionTasks | null = null;

function getMediaPipeRoot(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path}`.replace(/([^:]\/)\/+/, "$1");
}

export async function loadVisionTasks(): Promise<MediaPipeVisionTasks> {
  if (cachedVisionTasks) {
    return cachedVisionTasks;
  }

  const mediapipe = await import("@mediapipe/tasks-vision");
  const wasmRoot = getMediaPipeRoot("models/mediapipe/wasm");
  const vision = await mediapipe.FilesetResolver.forVisionTasks(wasmRoot);
  cachedVisionTasks = { ...mediapipe, vision, wasmRoot };
  return cachedVisionTasks;
}

export function getMediaPipeModelPath(relativePath: string): string {
  return getMediaPipeRoot(relativePath);
}
