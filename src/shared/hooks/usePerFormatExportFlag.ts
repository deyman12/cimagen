import { useCallback, useMemo, useState } from "react";

/**
 * The per-format "this export is running" map that a multi-format button row
 * renders its disabled state and spinner from.
 *
 * This is the React-state half of the export guard; `useExportSingleFlight`
 * owns the synchronous ref half. A tool needs both because they reject
 * different clicks: the state flag rejects one that arrives after the previous
 * export's commit has rendered, the ref guard rejects the one that arrives
 * inside the same task, while that commit is still pending.
 *
 * `beginExport`/`endExport` only write the flag. Claiming the export stays the
 * caller's `flight.tryBegin(key)`, and so does the order of the two clears in
 * its `finally` (or in each arm of a `canvas.toBlob` callback).
 */

/** In-flight flags keyed by export id; absent means "not exporting". */
export type PerFormatExportFlags<Key extends string = string> = Partial<
  Record<Key, boolean>
>;

export type PerFormatExportFlagControls<Key extends string> = {
  exportingFormats: PerFormatExportFlags<Key>;
  /** Mark `key` as exporting — after the single-flight claim succeeded. */
  beginExport: (key: Key) => void;
  /** Clear `key` on every exit path, async callback arms included. */
  endExport: (key: Key) => void;
};

export default function usePerFormatExportFlag<
  Key extends string = string,
>(): PerFormatExportFlagControls<Key> {
  const [exportingFormats, setExportingFormats] =
    useState<PerFormatExportFlags<Key>>({});

  const beginExport = useCallback((key: Key): void => {
    setExportingFormats((current) => ({ ...current, [key]: true }));
  }, []);

  const endExport = useCallback((key: Key): void => {
    setExportingFormats((current) => ({ ...current, [key]: false }));
  }, []);

  return useMemo(
    () => ({ exportingFormats, beginExport, endExport }),
    [exportingFormats, beginExport, endExport],
  );
}
