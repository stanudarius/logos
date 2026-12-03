// Scan past fully seen pages without holding the entire catalogue in memory.
export async function collectUnseen<T extends { id: string }>(
  seen: Set<string>, readPage: (after: string | null) => Promise<T[]>,
): Promise<T[]> {
  const available: T[] = [];
  let after: string | null = null;
  while (available.length < 4) {
    const rows = await readPage(after);
    if (!rows.length) break;
    available.push(...rows.filter(card => !seen.has(card.id)));
    after = rows[rows.length - 1].id;
  }
  return available;
}
