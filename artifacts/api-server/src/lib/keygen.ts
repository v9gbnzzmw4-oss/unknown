import { randomBytes } from "crypto";

export function generateKey(prefix = "KEY"): string {
  const part = () => randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${part()}-${part()}-${part()}`;
}
