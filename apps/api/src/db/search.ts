/** A case-insensitive LIKE pattern matching `text` anywhere. Wildcards are escaped, so "50%" matches the text, not everything. */
export function likePattern(text: string): string {
  return `%${text.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
