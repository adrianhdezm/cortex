const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** A byte count for people: `0 B`, `512 B`, `1.5 KB`, `10 MB`. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? String(value) : String(Number(value.toFixed(1)));
  return `${rounded} ${UNITS[unit] ?? 'B'}`;
}

/** An ISO-8601 timestamp as a date and time in UTC, the same on the server render and in the browser. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso)) + ' UTC';
}

/** The `page` search param as a page number; anything but a positive integer is page 1. */
export function parsePage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}
