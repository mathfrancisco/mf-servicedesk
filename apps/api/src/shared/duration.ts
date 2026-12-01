const secondsPerUnit = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

export const maxSessionSeconds = 8 * 3600;

/** Parses "<positive integer><s|m|h|d>" into seconds; returns null for anything else. */
export function parseDurationSeconds(value: string): number | null {
  const match = /^([1-9]\d*)([smhd])$/.exec(value);
  if (!match) return null;
  const seconds = Number(match[1]) * secondsPerUnit[match[2] as keyof typeof secondsPerUnit];
  return Number.isSafeInteger(seconds) ? seconds : null;
}