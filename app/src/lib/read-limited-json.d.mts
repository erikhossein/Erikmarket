export function readLimitedJsonObject(
  request: Request,
  maxBytes: number
): Promise<Record<string, unknown> | null>;
