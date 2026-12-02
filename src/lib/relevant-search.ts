export function normalizeSearch(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function near(a: string, b: string) {
  const limit = a.length >= 8 ? 2 : 1;
  if (a.length < 4 || Math.abs(a.length - b.length) > limit) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let beforePrevious: number[] | undefined;
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(previous[j] + 1, next[j - 1] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (beforePrevious && j > 1 && a[i - 2] === b[j - 1] && a[i - 1] === b[j - 2])
        next[j] = Math.min(next[j], beforePrevious[j - 2] + 1);
    }
    beforePrevious = previous;
    previous = next;
  }
  return previous[b.length] <= limit;
}

/** Lower scores rank first. Callers keep their existing order for equally relevant results. */
export function searchRelevance(query: string, fields: readonly (string | null | undefined)[]) {
  const needle = normalizeSearch(query);
  if (!needle) return 0;
  let best = Infinity;
  const terms = needle.split(' ');
  for (const [index, raw] of fields.entries()) {
    if (!raw) continue;
    const value = normalizeSearch(raw);
    const words = value.split(' ');
    const score = value === needle ? 0
      : value.startsWith(needle) ? 1
      : value.includes(needle) ? 2
      : terms.every(term => words.some(word => word.startsWith(term))) ? 3
      : terms.every(term => words.some(word => word.includes(term) || near(term, word))) ? 4
      : Infinity;
    best = Math.min(best, score * 2 + Number(index !== 0));
    if (best === 0) break;
  }
  return best;
}

export function relevantResults<T>(items: readonly T[], query: string, fields: (item: T) => readonly (string | null | undefined)[]) {
  if (!normalizeSearch(query)) return [...items];
  return items.map(item => ({ item, score: searchRelevance(query, fields(item)) }))
    .filter(result => Number.isFinite(result.score))
    .sort((a, b) => a.score - b.score)
    .map(result => result.item);
}

export function searchHighlight(label: string, query: string): [string, string, string] | null {
  const needle = normalizeSearch(query);
  if (!needle) return null;
  const characters = Array.from(label.normalize('NFC'));
  const indexed = characters.map(char => normalizeSearch(char) || ' ').join('');
  const start = indexed.indexOf(needle);
  if (start < 0 || indexed.length !== characters.length) return null;
  return [characters.slice(0, start).join(''), characters.slice(start, start + needle.length).join(''), characters.slice(start + needle.length).join('')];
}
