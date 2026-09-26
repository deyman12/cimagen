/**
 * Ambient minimal interface for lazily imported `@upscalerjs/*` model subpaths.
 * These packages ship no per-subpath `.d.ts`, so we declare the module shape
 * here (playbook: minimal local interfaces for dynamically-imported modules).
 * Values are cast to `UpscalerjsModelModule` at the call site in
 * createRealUpscalerModel.ts; runtime behavior is unchanged.
 */
declare module "@upscalerjs/*" {
  const modelDefinition: unknown;
  export default modelDefinition;
}
