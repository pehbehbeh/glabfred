export const matches = (haystack, query) => {
  const text = haystack.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
};

// How loosely word's letters sit in text, in order: 0 for a plain substring, undefined if they aren't all there.
// Counts the letters skipped in the tightest window, so "gfred" ranks glabfred above g…long…f…red
const spread = (text, word) => {
  if (text.includes(word)) return 0;
  let best;
  for (let start = text.indexOf(word[0]); start !== -1; start = text.indexOf(word[0], start + 1)) {
    let at = start;
    for (const char of word.slice(1)) if ((at = text.indexOf(char, at + 1)) === -1) return best;
    best = Math.min(best ?? Infinity, at - start + 1 - word.length);
  }
  return best;
};

// exact: text a word only matches as a substring, such as a host, whose letters would otherwise turn up in every query.
// A word may skip at most twice its length, so near-misses still find nothing instead of a tail of noise
export const fuzzyScore = (haystack, query, exact = "") => {
  const text = haystack.toLowerCase();
  const exactText = exact.toLowerCase();
  let score = 0;
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const s = exactText.includes(word) ? 0 : spread(text, word);
    if (s === undefined || s > 2 * word.length) return undefined;
    score += s;
  }
  return score;
};

// Entries whose title matches come first, so a file named after the query beats files that only match by their folder
export const search = (entries, query) => {
  const found = entries.filter((e) => matches(e.haystack, query));
  return [...found.filter((e) => matches(e.title, query)), ...found.filter((e) => !matches(e.title, query))];
};

// "42", "#42" or "!42"
// "042" is "42", so it isn't remembered twice
export const numberQuery = (query) => {
  const digits = query.trim().match(/^[#!]?(\d+)$/)?.[1];
  return digits && String(Number(digits));
};

// The entry with exactly that number comes first, so 12 isn't buried under #123 and #512
export const exactNumberFirst = (entries, number) => [
  ...entries.filter((e) => String(e.iid) === number),
  ...entries.filter((e) => String(e.iid) !== number),
];

export const ago = (iso, now = Date.now()) => {
  const seconds = (now - Date.parse(iso)) / 1000;
  const units = [["y", 31536000], ["mo", 2592000], ["d", 86400], ["h", 3600], ["m", 60]];
  for (const [unit, size] of units) if (seconds >= size) return `${Math.floor(seconds / size)}${unit} ago`;
  return "just now";
};

export const linkItem = (title, subtitle, url, copy = url) => ({
  uid: url,
  title,
  subtitle,
  arg: url,
  quicklookurl: url,
  text: { copy: url, largetype: title },
  mods: { alt: { arg: copy, subtitle: `Copy ${copy}` } },
});

export const loadingItem = (what) => ({ title: `Loading ${what} via glab…`, valid: false });

// glab pads its stderr with lines of only spaces
export const errorItems = (error) =>
  (error?.split("\n").map((line) => line.trim()).filter(Boolean) ?? []).map((line) => ({ title: "Could not load from GitLab", subtitle: line, valid: false }));

const MAX_ITEMS = 200;

export const entryItems = (entries) =>
  entries.map((e) => {
    const subtitle = [e.subtitle, e.time && ago(e.time)].filter(Boolean).join(" · ");
    const item = linkItem(e.title, subtitle, e.url, e.copy);
    if (e.cmdUrl) item.mods.cmd = { valid: true, arg: e.cmdUrl, subtitle: e.cmdUrl };
    return item;
  });

// loading: what is being loaded, shown as the first row. errors sit next to the last good entries.
// empty: the row for "nothing matched", passed only once a result is there, and left out while loading
export function listItems({ entries = [], loading, rerun = Boolean(loading), errors = [], empty, toItems = entryItems }) {
  const items = [];
  if (loading) items.push(loadingItem(loading));
  for (const error of errors) items.push(...errorItems(error || undefined));
  if (empty && !loading && entries.length === 0) items.push({ ...empty, valid: false });
  items.push(...toItems(entries.slice(0, MAX_ITEMS)));
  return { items, rerun };
}

export const output = ({ items, rerun }) => JSON.stringify({ ...(rerun && { rerun: 0.5 }), items });
