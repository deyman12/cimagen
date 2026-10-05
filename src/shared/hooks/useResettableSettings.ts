import { useCallback, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

/**
 * A tool's parameter panel, and the one way back to its defaults.
 *
 * Eleven features already held their tunables in a single `DEFAULT_*_SETTINGS`
 * object, and none of them could restore it: every control in those panels wrote
 * into that object, so the panel had no edge leading home. `reports/94` measured
 * the cost at the surface — nudge every slider on `/image-to-line-art`, upload a
 * new image, and the values stay where you left them, forever.
 *
 * `isDirty` is part of the contract, not a nicety. The live region has four
 * sentences and this phase refused a fifth, so the button's own enabled state is
 * the only feedback that says "there was something to undo" / "there is not".
 *
 * The comparison is shallow on purpose: every `DEFAULT_*_SETTINGS` in the tree
 * holds primitives only (measured, all 13 objects), so a deep walk would be
 * paying for nesting that does not exist and would silently miss a future
 * object-valued key rather than refusing it.
 */
export type ResettableSettings<T> = {
  settings: T;
  /** For the writers that are not one key — a preset that sets two fields at once. */
  setSettings: Dispatch<SetStateAction<T>>;
  updateSetting: <K extends keyof T>(key: K, value: T[K]) => void;
  resetSettings: () => void;
  isDirty: boolean;
};

export default function useResettableSettings<
  // `object`, not `Record<string, unknown>`: several settings types are
  // interfaces, which have no implicit index signature, so the wider constraint
  // silently infers `T` down to the constraint and the cards lose their props.
  T extends object,
>(
  defaults: T,
): ResettableSettings<T> {
  const [settings, setSettings] = useState<T>(defaults);

  const updateSetting = useCallback(
    <K extends keyof T>(key: K, value: T[K]): void => {
      setSettings(
        (current) =>
          // The computed key widens the literal to `{ [x: string]: ... }`, which
          // is why the cast is here once instead of in eleven features.
          ({ ...current, [key]: value }) as T,
      );
    },
    [],
  );

  const resetSettings = useCallback((): void => {
    setSettings(defaults);
  }, [defaults]);

  const isDirty = useMemo(
    () =>
      (Object.keys(defaults) as (keyof T)[]).some(
        (key) => settings[key] !== defaults[key],
      ),
    [settings, defaults],
  );

  return { settings, setSettings, updateSetting, resetSettings, isDirty };
}
