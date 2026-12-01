/** Prisma's `contains` does not escape LIKE wildcards; MySQL's default escape character is a backslash. */
export function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, '\\$&');
}
