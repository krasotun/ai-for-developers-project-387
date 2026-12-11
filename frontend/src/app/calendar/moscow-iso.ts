/** Calendar responses already carry Moscow wall time and its UTC offset. */
export function moscowIsoDate(timestamp: string): string {
  return timestamp.slice(0, 10);
}

export function moscowIsoTime(timestamp: string): string {
  return timestamp.slice(11, 16);
}
