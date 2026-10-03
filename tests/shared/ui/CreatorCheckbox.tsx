/**
 * Test-only resolution shim. NOT a checkbox implementation and NOT a second
 * contract — it re-exports the one real control.
 *
 * Why it exists: the frozen wrapper goldens in
 * `tests/unit/fixtures/checkbox-pre-merge/` are byte-identical to `HEAD`, and
 * each one imports the shared control as
 * `../../../shared/ui/CreatorCheckbox.tsx`, which is correct from
 * `src/features/<tool>/components/` but resolves to `tests/shared/ui/...` from
 * the fixture directory. Rewriting the specifier would break the byte-exact
 * freeze that is the whole point of a golden, so the path is satisfied instead
 * of edited.
 *
 * This file's location is forced by that arithmetic (`<fixtures>/../../..` ===
 * `tests/`), not chosen. `checkbox-single-source.test.ts` asserts the re-export
 * is the *same module* as the real path, so a render comparison can never be
 * comparing two copies.
 */
export { default } from "../../../src/shared/ui/CreatorCheckbox.tsx";
