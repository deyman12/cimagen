/**
 * Reads a File as a data URL. Rejects with a user-presentable message on
 * read failure. Single implementation of the former 4× feature-lib clone.
 */
export function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // NOTE: readAsDataURL always yields a string; the typeof guard mirrors
    // the original `event.target?.result || null` narrowing.
    reader.onload = (event) => {
      const result = event.target?.result;
      resolve(typeof result === "string" ? result : null);
    };
    reader.onerror = () =>
      reject(new Error("Failed to read the file. Please try again."));
    reader.readAsDataURL(file);
  });
}
