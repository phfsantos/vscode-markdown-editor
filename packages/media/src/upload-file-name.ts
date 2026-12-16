import { format } from "date-fns";

/** Name for a pasted/uploaded file: local timestamp prefix, first unsafe run replaced. */
export function uploadFileName(name: string, now: Date = new Date()): string {
  return `${format(now, "yyyyMMdd_HHmmss")}_${name}`.replace(/[^\w-_.]+/, "_");
}
