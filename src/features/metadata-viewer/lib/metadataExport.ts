import { removeMetadata } from "./metadataExtractor.js";
import type { MetadataTreeNode } from "./metadataNormalization.js";

function getBaseFilename(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "") || "metadata";
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function appendNodeLines(
  lines: string[],
  nodes: MetadataTreeNode[],
  depth = 0,
): void {
  const indent = "  ".repeat(depth);

  nodes.forEach((node) => {
    lines.push(`${indent}${node.label}: ${node.displayValue}`);

    if (node.children.length) {
      appendNodeLines(lines, node.children, depth + 1);
    }
  });
}

export function buildMetadataTreeText(nodes: MetadataTreeNode[]): string {
  const lines: string[] = [];
  appendNodeLines(lines, nodes);
  return lines.join("\n");
}

export function downloadMetadataJson(
  data: unknown,
  imageFilename: string,
): void {
  const filename = `${getBaseFilename(imageFilename)}_metadata.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  downloadBlob(blob, filename);
}

export function downloadMetadataText(
  nodes: MetadataTreeNode[],
  imageFilename: string,
): void {
  const filename = `${getBaseFilename(imageFilename)}_metadata.txt`;
  const blob = new Blob([buildMetadataTreeText(nodes)], { type: "text/plain" });
  downloadBlob(blob, filename);
}

export async function downloadCleanImage(
  file: File,
  imageFilename: string,
): Promise<void> {
  const cleanBlob = await removeMetadata(file);
  downloadBlob(cleanBlob, `clean_${imageFilename}`);
}
