/**
 * Sortable-ish unique id: base36 timestamp + random suffix.
 * crypto.randomUUID is not available in every mobile browser/webview we target.
 */
export function newId(prefix = ''): string {
  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}${time}${rand}`;
}
