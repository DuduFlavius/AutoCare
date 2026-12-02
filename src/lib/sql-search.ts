import { sql, type SQLWrapper } from 'drizzle-orm';
import { normalizeSearch } from './relevant-search';

const accents = 'ăâîșşțţáàäãåçéèêëíìïñóòôöõúùüûýÿšž';
const plain =   'aaissttaaaaaceeeeiiinooooouuuuyysz';

function normalizedField(value: SQLWrapper) {
  return sql<string>`btrim(regexp_replace(translate(lower(${value}), ${accents}, ${plain}), '[^[:alnum:]]+', ' ', 'g'))`;
}

function oneEdit(word: string) {
  if (!/^[a-z0-9]{4,24}$/.test(word)) return '';
  const variants = new Set<string>();
  for (let i = 0; i <= word.length; i++) {
    const prefix = word.slice(0, i);
    variants.add(prefix + '[a-z0-9]?' + word.slice(i + 1));
    variants.add(prefix + '[a-z0-9]' + word.slice(i));
    if (i + 1 < word.length) variants.add(prefix + word[i + 1] + word[i] + word.slice(i + 2));
  }
  return '(^| )(' + [...variants].join('|') + ')( |$)';
}

/** The query and each alternative are bound parameters, including wildcards and punctuation. */
export function sqlSearch(value: string) {
  const needle = normalizeSearch(value);
  if (!needle) return null;
  const pattern = oneEdit(needle);
  return {
    contains(field: SQLWrapper) { return sql<boolean>`strpos(${normalizedField(field)}, ${needle}) > 0`; },
    rank(field: SQLWrapper) {
      const normalized = normalizedField(field);
      return sql<number>`CASE WHEN ${normalized}=${needle} THEN 0
        WHEN strpos(${normalized}, ${needle})=1 THEN 1 WHEN strpos(${normalized}, ${needle})>0 THEN 2
        ${pattern ? sql`WHEN ${normalized} ~ ${pattern} THEN 4` : sql.empty()} ELSE 5 END`;
    },
  };
}
