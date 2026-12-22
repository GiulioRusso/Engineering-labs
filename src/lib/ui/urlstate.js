// URL state: ?lab=…&case=…&ex=…&N=40. Writing (topic.js) uses replaceState, which some browsers
// refuse on file://; reading always works.
export function readUrl(search = location.search) {
  return { params: Object.fromEntries(new URLSearchParams(search)) };
}
