/** A normalized, renderable node of the extracted metadata tree. */
export interface MetadataTreeNode {
  id: string;
  label: string;
  rawValue: unknown;
  displayValue: string;
  copyValue: string;
  isExpandable: boolean;
  children: MetadataTreeNode[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function isPrimitiveValue(value: unknown): boolean {
  return (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  );
}

function formatPrimitiveValue(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (value === undefined) {
    // The tag is real even though JSON.stringify drops it, so the row stays; "-"
    // is the placeholder this feature already uses for a missing value.
    return "-";
  }

  if (typeof value === "string") {
    return value;
  }

  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }

  return serializeValue(value);
}

function summarizeValue(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value as unknown[];
    if (items.length === 0) {
      return "[]";
    }

    if (items.every((item) => isPrimitiveValue(item)) && items.length <= 4) {
      return items.map((item) => formatPrimitiveValue(item)).join(", ");
    }

    return `${items.length} items`;
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value);

    if (keys.length === 0) {
      return "{}";
    }

    for (const preferredKey of [
      "description",
      "value",
      "text",
      "label",
      "formatted",
      "computed",
    ]) {
      if (preferredKey in value && isPrimitiveValue(value[preferredKey])) {
        return formatPrimitiveValue(value[preferredKey]);
      }
    }

    return `${keys.length} fields`;
  }

  return formatPrimitiveValue(value);
}

function serializeValue(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function createChildEntries(value: unknown): Array<[string, unknown]> {
  if (Array.isArray(value)) {
    return (value as unknown[]).map((item, index) => [`[${index}]`, item]);
  }

  if (isPlainObject(value)) {
    return Object.entries(value);
  }

  return [];
}

function buildNode(
  key: string | number,
  value: unknown,
  path: string,
): MetadataTreeNode {
  const children = createChildEntries(value).map(
    ([childKey, childValue], index) =>
      buildNode(childKey, childValue, `${path}.${String(childKey)}.${index}`),
  );
  const isExpandable = children.length > 0;

  return {
    id: path,
    label: String(key),
    rawValue: value,
    displayValue: isExpandable
      ? summarizeValue(value)
      : formatPrimitiveValue(value),
    copyValue: isExpandable
      ? serializeValue(value)
      : formatPrimitiveValue(value),
    isExpandable,
    children,
  };
}

export function normalizeMetadataTree(data: unknown): MetadataTreeNode[] {
  if (data == null) {
    return [];
  }

  if (Array.isArray(data)) {
    return (data as unknown[]).map((item, index) =>
      buildNode(`[${index}]`, item, `root.${index}`),
    );
  }

  if (isPlainObject(data)) {
    return Object.entries(data).map(([key, value], index) =>
      buildNode(key, value, `root.${key}.${index}`),
    );
  }

  return [buildNode("value", data, "root.value")];
}
