// Old links. catalog.json "moved" maps an old address to a new one:
//   "<topic>": "<subject>"                        the topic lives in another subject under the same id
//   "<topic>[/<case>[/<example>]]": "[<subject>]?lab=<topic>&case=<case>&…"      merged or renamed
// The longest matching key wins; what the target does not say (sliders, example) is kept from the old link.
// Returns null (nothing moved), or { subject ('' = this page), search }.
export function resolveMoved(search, moved, here = []) {
  const q = new URLSearchParams(search), lab = q.get('lab'); if (!lab) return null;
  const path = [lab, q.get('case'), q.get('ex')], keys = [3, 2, 1].map((n) => path.slice(0, n)).filter((p) => p.every(Boolean)).map((p) => p.join('/'));
  const key = keys.find((k) => Object.hasOwn(moved, k)); if (!key) return null;
  const to = moved[key], i = to.indexOf('?');
  if (i < 0) return here.includes(lab) ? null : { subject: to, search: `?${q}` };
  const parts = key.split('/').length; if (parts > 1) q.delete('case'); if (parts > 2) q.delete('ex');
  for (const [k, v] of new URLSearchParams(to.slice(i))) q.set(k, v);
  return { subject: to.slice(0, i), search: `?${q}` };
}
