// Coding programs, part 4: prefix sums, Kadane, binary search, cyclic sort, bits and matrices.
import { L, forRange, nums as parse, JOIN_CPP, JOIN_JAVA } from './tracer.mjs';

const LIST = L('list', 'std::vector<int>', 'Array', 'int[]'), DICT = L('dict', 'std::unordered_map<int, int>', 'Map', 'Map<Integer, Integer>');
const marks = (n, f) => Object.fromEntries([...Array(n).keys()].map((k) => [k, f(k)]).filter((e) => e[1]));
const bits = (v, w) => [...Array(w)].map((_, k) => (v >> (w - 1 - k)) & 1);

export default [
  {
    id: 'prefix_sum', name: 'Prefix sums', chapter: '10 · Prefix sums',
    what: 'Store the running totals once; then the sum of any stretch is one subtraction, prefix[hi + 1] − prefix[lo].',
    complexity: { time: 'O(n + q)', space: 'O(n)' },
    legend: { win: 'the stretch asked for', found: 'prefix[hi + 1]', sel: 'prefix[lo]', cur: 'being added' },
    inputs: [{ label: '[3, 1, 4, 1, 5, 9, 2, 6]', args: { nums: '3, 1, 4, 1, 5, 9, 2, 6' } }],
    expect: ({ nums }) => { const a = parse(nums), s = (l, h) => a.slice(l, h + 1).reduce((x, y) => x + y, 0); return { '*': [s(1, 3), s(2, 5), s(0, 7)].map(String) }; },
    src: {
      python: `
# Prefix sums: the sum of any stretch with one subtraction.
nums = [{{nums}}]                               @@1
prefix = [0] * (len(nums) + 1)                  @@2
for i in range(len(nums)):                      @@3
    prefix[i + 1] = prefix[i] + nums[i]         @@4
queries = [(1, 3), (2, 5), (0, 7)]              @@5
for lo, hi in queries:                          @@6
    print(prefix[hi + 1] - prefix[lo])          @@7`,
      cpp: `
// Prefix sums: the sum of any stretch with one subtraction.
#include <iostream>
#include <utility>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                                   @@1
    std::vector<int> prefix(nums.size() + 1, 0);                          @@2
    for (size_t i = 0; i < nums.size(); i++) {                            @@3
        prefix[i + 1] = prefix[i] + nums[i];                              @@4
    }
    std::vector<std::pair<int, int>> queries = {{1, 3}, {2, 5}, {0, 7}};  @@5
    for (auto [lo, hi] : queries) {                                       @@6
        std::cout << prefix[hi + 1] - prefix[lo] << "\\n";                 @@7
    }
    return 0;
}`,
      javascript: `
// Prefix sums: the sum of any stretch with one subtraction.
const nums = [{{nums}}];                                  @@1
const prefix = new Array(nums.length + 1).fill(0);        @@2
for (let i = 0; i < nums.length; i++) {                   @@3
  prefix[i + 1] = prefix[i] + nums[i];                    @@4
}
const queries = [[1, 3], [2, 5], [0, 7]];                 @@5
for (const [lo, hi] of queries) {                         @@6
  console.log(prefix[hi + 1] - prefix[lo]);               @@7
}`,
      java: `
// Prefix sums: the sum of any stretch with one subtraction.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                   @@1
        int[] prefix = new int[nums.length + 1];                   @@2
        for (int i = 0; i < nums.length; i++) {                    @@3
            prefix[i + 1] = prefix[i] + nums[i];                   @@4
        }
        int[][] queries = {{1, 3}, {2, 5}, {0, 7}};                @@5
        for (int[] q : queries) {                                  @@6
            int lo = q[0], hi = q[1];
            System.out.println(prefix[hi + 1] - prefix[lo]);       @@7
        }
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, p = Array(n + 1).fill(0), Q = [[1, 3], [2, 5], [0, 7]];
      const draw = (i, q) => {
        t.show('nums', { kind: 'array', values: a, ptrs: i !== null && i < n ? { i } : {}, marks: i !== null && i < n ? { [i]: 'cur' } : {}, ranges: q ? [{ from: q[0], to: q[1], label: `lo..hi = ${q[0]}..${q[1]}` }] : [] });
        t.show('prefix', { kind: 'array', label: 'prefix: sum of the first k values', values: p, marks: q ? { [q[1] + 1]: 'found', [q[0]]: 'sel' } : i !== null && i < n ? { [i + 1]: 'cur', [i]: 'sel' } : {}, ptrs: {} });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'Many questions of the form "what is the sum from index lo to hi?". Adding up each stretch afresh costs up to n per question.');
      t.set('prefix', p, LIST); draw(null); t.step(2, 'prefix[k] will hold the sum of the first k values. One extra slot: prefix[0] = 0, the sum of nothing.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'len(nums)'); draw(go ? i : null); t.step(3, go ? `Running total up to index ${i}.` : 'The table is complete: n additions, done once.');
        if (!go) break;
        p[i + 1] = p[i] + a[i]; t.set('prefix', p, LIST); t.focus('prefix', i + 1); draw(i); t.step(4, `prefix[${i + 1}] = prefix[${i}] + nums[${i}] = ${p[i]} + ${a[i]} = ${p[i + 1]}.`);
      }
      t.set('queries', Q, L('list', 'std::vector<std::pair<int, int>>', 'Array', 'int[][]')); t.step(5, 'Three questions, each a pair (lo, hi).');
      for (const q of Q) {
        t.set('lo', q[0]); t.set('hi', q[1]); draw(null, q); t.step(6, `Sum of nums[${q[0]}..${q[1]}]?`);
        const r = p[q[1] + 1] - p[q[0]]; t.print(String(r)); draw(null, q);
        t.step(7, `prefix[${q[1] + 1}] − prefix[${q[0]}] = ${p[q[1] + 1]} − ${p[q[0]]} = ${r}: the first ${q[1] + 1} values minus the first ${q[0]} leaves exactly the stretch. One subtraction, however long it is.`);
      }
    },
  },
  {
    id: 'subarray_sum_k', name: 'Prefix sums with a hash map', chapter: '10 · Prefix sums',
    what: 'Count the stretches adding up to k: a stretch ending here sums to k when an earlier running total equals running − k.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    legend: { found: 'a stretch summing to k', cur: 'added now' },
    inputs: [{ label: '[3, 4, 7, 2, -3, 1, 4, 2], k = 7', args: { nums: '3, 4, 7, 2, -3, 1, 4, 2', k: 7 } }, { label: '[1, 1, 1], k = 2', args: { nums: '1, 1, 1', k: 2 } }],
    expect: ({ nums, k }) => { const a = parse(nums); let c = 0; for (let i = 0; i < a.length; i++) { let s = 0; for (let j = i; j < a.length; j++) { s += a[j]; if (s === k) c++; } } return { '*': [String(c)] }; },
    src: {
      python: `
# Count the stretches that add up to k (prefix sums + a hash map).
nums = [{{nums}}]                                   @@1
k = {{k}}                                           @@2
count = 0                                           @@3
running = 0                                         @@4
seen = {0: 1}                                       @@5
for x in nums:                                      @@6
    running += x                                    @@7
    count += seen.get(running - k, 0)               @@8
    seen[running] = seen.get(running, 0) + 1        @@9
print(count)                                        @@10`,
      cpp: `
// Count the stretches that add up to k (prefix sums + a hash map).
#include <iostream>
#include <unordered_map>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                              @@1
    int k = {{k}};                                                   @@2
    int count = 0;                                                   @@3
    int running = 0;                                                 @@4
    std::unordered_map<int, int> seen = {{0, 1}};                    @@5
    for (int x : nums) {                                             @@6
        running += x;                                                @@7
        count += seen.count(running - k) ? seen[running - k] : 0;    @@8
        seen[running]++;                                             @@9
    }
    std::cout << count << "\\n";                                      @@10
    return 0;
}`,
      javascript: `
// Count the stretches that add up to k (prefix sums + a hash map).
const nums = [{{nums}}];                                 @@1
const k = {{k}};                                         @@2
let count = 0;                                           @@3
let running = 0;                                         @@4
const seen = new Map([[0, 1]]);                          @@5
for (const x of nums) {                                  @@6
  running += x;                                          @@7
  count += seen.get(running - k) || 0;                   @@8
  seen.set(running, (seen.get(running) || 0) + 1);       @@9
}
console.log(count);                                      @@10`,
      java: `
// Count the stretches that add up to k (prefix sums + a hash map).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                     @@1
        int k = {{k}};                                               @@2
        int count = 0;                                               @@3
        int running = 0;                                             @@4
        Map<Integer, Integer> seen = new HashMap<>(Map.of(0, 1));    @@5
        for (int x : nums) {                                         @@6
            running += x;                                            @@7
            count += seen.getOrDefault(running - k, 0);              @@8
            seen.put(running, seen.getOrDefault(running, 0) + 1);    @@9
        }
        System.out.println(count);                                   @@10
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), K = t.args.k, n = a.length, P = [0], seen = [[0, 1]]; let count = 0, run = 0;
      const draw = (i, hits = [], mk = {}) => {
        t.show('nums', { kind: 'array', values: a, ptrs: i === null ? {} : { x: i }, marks: i === null ? {} : { [i]: hits.length ? 'found' : 'cur' }, ranges: hits.map((j, q) => ({ from: j, to: i, state: 'found', label: q ? '' : `sum ${K}` })) });
        t.show('seen', { kind: 'map', label: 'seen: running total → times', k: 'total', v: 'times', entries: seen.map((e) => [...e]), marks: mk, beside: true });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'Values may be negative, so a sliding window cannot work: adding a value does not always make the sum bigger.');
      t.set('k', K); t.step(2, `Count every stretch nums[i..j] adding up to ${K}.`);
      t.set('count', 0); t.step(3, 'Stretches found so far.');
      t.set('running', 0); t.step(4, 'The running total: the sum of everything up to here (a prefix sum).');
      t.set('seen', { map: seen.map((e) => [...e]) }, DICT); draw(null); t.step(5, 'How many times each running total has occurred. The empty start, total 0, counts once.');
      for (let i = 0; ; i++) {
        if (i === n) { draw(null); t.step(6, 'Every value has been added.'); break; }
        t.set('x', a[i]); draw(i); t.step(6, `Next value: ${a[i]}.`);
        run += a[i]; P.push(run); t.set('running', run); draw(i); t.step(7, `running = ${run}.`);
        const want = run - K, e = seen.find((x) => x[0] === want), c = e ? e[1] : 0, hits = P.slice(0, -1).map((v, j) => (v === want ? j : -1)).filter((j) => j >= 0);
        count += c; t.set('count', count); draw(i, hits, { [want]: c ? 'found' : 'bad' });
        t.step(8, c ? `A stretch ending here sums to ${K} when the total before it was ${run} − ${K} = ${want}. ${want} occurred ${c} time${c > 1 ? 's' : ''}: ${c} stretch${c > 1 ? 'es' : ''} (boxed). count = ${count}.` : `Is there an earlier total of ${run} − ${K} = ${want}? No: no stretch ending here sums to ${K}.`);
        const f = seen.find((x) => x[0] === run); if (f) f[1]++; else seen.push([run, 1]);
        t.set('seen', { map: seen.map((x) => [...x]) }, DICT); t.focus('seen', run); draw(i, [], { [run]: 'cur' }); t.step(9, `Record total ${run} for the stretches that will end later.`);
      }
      t.print(String(count)); t.step(10, `${count} stretches, in one pass. The brute force adds up all n(n + 1)/2 stretches.`);
    },
  },
  {
    id: 'kadane_max', name: "Kadane's algorithm", chapter: '11 · Kadane',
    what: 'The largest sum of a stretch: at every value, either extend the best stretch ending before it or start afresh.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { sel: 'starts afresh' },
    inputs: [{ label: '[-2, 1, -3, 4, -1, 2, 1, -5, 4]', args: { nums: '-2, 1, -3, 4, -1, 2, 1, -5, 4' } }, { label: '[-3, -1, -2]', args: { nums: '-3, -1, -2' } }],
    expect: ({ nums }) => { const a = parse(nums); let b = -Infinity; for (let i = 0; i < a.length; i++) { let s = 0; for (let j = i; j < a.length; j++) { s += a[j]; b = Math.max(b, s); } } return { '*': [String(b)] }; },
    src: {
      python: `
# Kadane: the largest sum of a non-empty stretch.
nums = [{{nums}}]                                   @@1
current = nums[0]                                   @@2
best = nums[0]                                      @@3
for i in range(1, len(nums)):                       @@4
    current = max(nums[i], current + nums[i])       @@5
    best = max(best, current)                       @@6
print(best)                                         @@7`,
      cpp: `
// Kadane: the largest sum of a non-empty stretch.
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                          @@1
    int current = nums[0];                                       @@2
    int best = nums[0];                                          @@3
    for (size_t i = 1; i < nums.size(); i++) {                   @@4
        current = std::max(nums[i], current + nums[i]);          @@5
        best = std::max(best, current);                          @@6
    }
    std::cout << best << "\\n";                                   @@7
    return 0;
}`,
      javascript: `
// Kadane: the largest sum of a non-empty stretch.
const nums = [{{nums}}];                                  @@1
let current = nums[0];                                    @@2
let best = nums[0];                                       @@3
for (let i = 1; i < nums.length; i++) {                   @@4
  current = Math.max(nums[i], current + nums[i]);         @@5
  best = Math.max(best, current);                         @@6
}
console.log(best);                                        @@7`,
      java: `
// Kadane: the largest sum of a non-empty stretch.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                   @@1
        int current = nums[0];                                     @@2
        int best = nums[0];                                        @@3
        for (int i = 1; i < nums.length; i++) {                    @@4
            current = Math.max(nums[i], current + nums[i]);        @@5
            best = Math.max(best, current);                        @@6
        }
        System.out.println(best);                                  @@7
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length; let cur = a[0], best = a[0], start = 0, bs = [0, 0];
      const draw = (i, ex = {}) => {
        const rg = [{ from: start, to: i, label: `current ${cur}` }];
        if (bs[0] !== start || bs[1] !== i) rg.unshift({ from: bs[0], to: bs[1], state: 'done', label: `best ${best}` });
        t.show('nums', { kind: 'array', values: a, ptrs: i < n ? { i } : {}, marks: ex, ranges: i < n ? rg : [{ from: bs[0], to: bs[1], state: 'found', label: `best ${best}` }] });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'All stretches: about n²/2 of them. Kadane needs one pass, by asking one question per value.');
      t.set('current', cur); draw(0); t.step(2, 'current = the best sum of a stretch that ends exactly here. At index 0 there is only one.');
      t.set('best', best); t.step(3, 'best = the best stretch ending anywhere so far.');
      for (let i = 1; ; i++) {
        const go = forRange(t, 'i', i, 1, n, 'len(nums)'); if (go) draw(i - 1); t.step(4, go ? `Index ${i}, value ${a[i]}.` : 'Every index has been the end of a stretch.');
        if (!go) break;
        const ext = cur + a[i], fresh = a[i] > ext; cur = fresh ? a[i] : ext; if (fresh) start = i;
        t.set('current', cur); draw(i, fresh ? { [i]: 'sel' } : {});
        t.step(5, fresh ? `Extending gives ${ext - a[i]} + ${a[i]} = ${ext}, less than ${a[i]} alone: the stretch before is a burden, so drop it and start afresh at index ${i}.` : `Extend: ${ext - a[i]} + ${a[i]} = ${ext} beats ${a[i]} alone. The stretch now runs from ${start} to ${i}.`);
        if (cur > best) { best = cur; bs = [start, i]; }
        t.set('best', best); draw(i); t.step(6, best === cur && bs[1] === i ? `New best: ${best}.` : `best stays ${best}.`);
      }
      draw(n); t.print(String(best)); t.step(7, `The largest sum is ${best}. A negative running sum never helps what follows: that is the whole idea.`);
    },
  },
  {
    id: 'bin_search', name: 'Binary search', chapter: '12 · Binary search',
    what: 'In a sorted list, look at the middle: the target is either there, or in the left half, or in the right half. Halve until found.',
    complexity: { time: 'O(log n)', space: 'O(1)' },
    legend: { skip: 'ruled out', cur: 'mid' },
    inputs: [{ label: 'find 13', args: { nums: '1, 3, 5, 7, 9, 11, 13, 15, 17', target: 13 } }, { label: 'find 4 (absent)', args: { nums: '1, 3, 5, 7, 9, 11, 13, 15, 17', target: 4 } }],
    expect: ({ nums, target }) => ({ '*': [String(parse(nums).indexOf(target))] }),
    src: {
      python: `
# Binary search in a sorted list: halve the range at every step.
nums = [{{nums}}]                    @@1
target = {{target}}                  @@2
lo, hi = 0, len(nums) - 1            @@3
found = -1                           @@4
while lo <= hi:                      @@5
    mid = lo + (hi - lo) // 2        @@6
    if nums[mid] == target:          @@7
        found = mid                  @@8
        break                        @@9
    elif nums[mid] < target:         @@10
        lo = mid + 1                 @@11
    else:
        hi = mid - 1                 @@12
print(found)                         @@13`,
      cpp: `
// Binary search in a sorted list: halve the range at every step.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                  @@1
    int target = {{target}};                             @@2
    int lo = 0, hi = (int)nums.size() - 1;               @@3
    int found = -1;                                      @@4
    while (lo <= hi) {                                   @@5
        int mid = lo + (hi - lo) / 2;                    @@6
        if (nums[mid] == target) {                       @@7
            found = mid;                                 @@8
            break;                                       @@9
        } else if (nums[mid] < target) {                 @@10
            lo = mid + 1;                                @@11
        } else {
            hi = mid - 1;                                @@12
        }
    }
    std::cout << found << "\\n";                          @@13
    return 0;
}`,
      javascript: `
// Binary search in a sorted list: halve the range at every step.
const nums = [{{nums}}];                       @@1
const target = {{target}};                     @@2
let lo = 0, hi = nums.length - 1;              @@3
let found = -1;                                @@4
while (lo <= hi) {                             @@5
  const mid = lo + Math.floor((hi - lo) / 2);  @@6
  if (nums[mid] === target) {                  @@7
    found = mid;                               @@8
    break;                                     @@9
  } else if (nums[mid] < target) {             @@10
    lo = mid + 1;                              @@11
  } else {
    hi = mid - 1;                              @@12
  }
}
console.log(found);                            @@13`,
      java: `
// Binary search in a sorted list: halve the range at every step.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                             @@1
        int target = {{target}};                             @@2
        int lo = 0, hi = nums.length - 1;                    @@3
        int found = -1;                                      @@4
        while (lo <= hi) {                                   @@5
            int mid = lo + (hi - lo) / 2;                    @@6
            if (nums[mid] == target) {                       @@7
                found = mid;                                 @@8
                break;                                       @@9
            } else if (nums[mid] < target) {                 @@10
                lo = mid + 1;                                @@11
            } else {
                hi = mid - 1;                                @@12
            }
        }
        System.out.println(found);                           @@13
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), T = t.args.target, n = a.length; let lo = 0, hi = n - 1, mid = null, found = -1;
      const draw = (hit) => t.show('nums', { kind: 'array', values: a, ptrs: { lo, ...(mid !== null ? { mid } : {}), hi }, marks: { ...marks(n, (k) => (k < lo || k > hi ? 'skip' : null)), ...(mid !== null ? { [mid]: hit ? 'found' : 'cur' } : {}) }, ranges: lo <= hi ? [{ from: lo, to: hi, label: `${hi - lo + 1} left` }] : [], note: `target ${T}` });
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'Sorted. A linear scan looks at up to n values; binary search at about log₂ n.');
      t.set('target', T); t.step(2, `Looking for ${T}.`);
      t.set('lo', lo); t.set('hi', hi); draw(); t.step(3, 'The target, if present, lies in nums[lo..hi]: at first, everywhere.');
      t.set('found', -1); t.step(4, '-1 means "not found".');
      for (let round = 1; ; round++) {
        mid = null; const go = t.cond(`lo <= hi  →  ${lo} <= ${hi}`, lo <= hi); draw(); t.step(5, go ? `${hi - lo + 1} candidates remain.` : 'The range is empty: the target is not in the list.');
        if (!go) break;
        mid = lo + Math.floor((hi - lo) / 2); t.set('mid', mid); draw(); t.step(6, `The middle of ${lo}..${hi} is ${mid}. (Written lo + (hi − lo) / 2, so lo + hi cannot overflow.)`);
        const eq = t.cond(`nums[mid] == target  →  ${a[mid]} == ${T}`, a[mid] === T); t.step(7, eq ? `nums[${mid}] is ${T}.` : `nums[${mid}] = ${a[mid]}.`);
        if (eq) { found = mid; t.set('found', found); draw(true); t.step(8, `Found at index ${mid}, after ${round} look${round > 1 ? 's' : ''}.`); t.step(9, 'break.'); break; }
        const lt = t.cond(`nums[mid] < target  →  ${a[mid]} < ${T}`, a[mid] < T); t.step(10, lt ? `${a[mid]} < ${T}: so is everything left of mid. Discard the left half.` : `${a[mid]} > ${T}: so is everything right of mid. Discard the right half.`);
        if (lt) { lo = mid + 1; t.set('lo', lo); mid = null; draw(); t.step(11, `lo = ${lo}.`); } else { hi = mid - 1; t.set('hi', hi); mid = null; draw(); t.step(12, `hi = ${hi}.`); }
      }
      t.print(String(found)); t.step(13, found >= 0 ? `${found}. With a million values, at most 20 looks.` : `-1: ${T} is absent, and proving it took only a few looks.`);
    },
  },
  {
    id: 'lower_bound', name: 'Binary search: first occurrence', chapter: '12 · Binary search',
    what: 'With repeats, finding the target is not enough: on a match, remember it and keep searching the left half.',
    complexity: { time: 'O(log n)', space: 'O(1)' },
    legend: { skip: 'ruled out', cur: 'mid', sel: 'best answer so far' },
    inputs: [{ label: 'first 2 in [1, 2, 2, 2, 2, 3, 5, 8]', args: { nums: '1, 2, 2, 2, 2, 3, 5, 8', target: 2 } }, { label: 'first 8 in [5, 7, 7, 8, 8, 8, 10]', args: { nums: '5, 7, 7, 8, 8, 8, 10', target: 8 } }],
    expect: ({ nums, target }) => ({ '*': [String(parse(nums).indexOf(target))] }),
    src: {
      python: `
# The first position of target in a sorted list with repeats.
nums = [{{nums}}]                    @@1
target = {{target}}                  @@2
lo, hi = 0, len(nums) - 1            @@3
first = -1                           @@4
while lo <= hi:                      @@5
    mid = lo + (hi - lo) // 2        @@6
    if nums[mid] == target:          @@7
        first = mid                  @@8
        hi = mid - 1                 @@9
    elif nums[mid] < target:         @@10
        lo = mid + 1                 @@11
    else:
        hi = mid - 1                 @@12
print(first)                         @@13`,
      cpp: `
// The first position of target in a sorted list with repeats.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                  @@1
    int target = {{target}};                             @@2
    int lo = 0, hi = (int)nums.size() - 1;               @@3
    int first = -1;                                      @@4
    while (lo <= hi) {                                   @@5
        int mid = lo + (hi - lo) / 2;                    @@6
        if (nums[mid] == target) {                       @@7
            first = mid;                                 @@8
            hi = mid - 1;                                @@9
        } else if (nums[mid] < target) {                 @@10
            lo = mid + 1;                                @@11
        } else {
            hi = mid - 1;                                @@12
        }
    }
    std::cout << first << "\\n";                          @@13
    return 0;
}`,
      javascript: `
// The first position of target in a sorted list with repeats.
const nums = [{{nums}}];                       @@1
const target = {{target}};                     @@2
let lo = 0, hi = nums.length - 1;              @@3
let first = -1;                                @@4
while (lo <= hi) {                             @@5
  const mid = lo + Math.floor((hi - lo) / 2);  @@6
  if (nums[mid] === target) {                  @@7
    first = mid;                               @@8
    hi = mid - 1;                              @@9
  } else if (nums[mid] < target) {             @@10
    lo = mid + 1;                              @@11
  } else {
    hi = mid - 1;                              @@12
  }
}
console.log(first);                            @@13`,
      java: `
// The first position of target in a sorted list with repeats.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                             @@1
        int target = {{target}};                             @@2
        int lo = 0, hi = nums.length - 1;                    @@3
        int first = -1;                                      @@4
        while (lo <= hi) {                                   @@5
            int mid = lo + (hi - lo) / 2;                    @@6
            if (nums[mid] == target) {                       @@7
                first = mid;                                 @@8
                hi = mid - 1;                                @@9
            } else if (nums[mid] < target) {                 @@10
                lo = mid + 1;                                @@11
            } else {
                hi = mid - 1;                                @@12
            }
        }
        System.out.println(first);                           @@13
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), T = t.args.target, n = a.length; let lo = 0, hi = n - 1, mid = null, first = -1;
      const draw = () => t.show('nums', { kind: 'array', values: a, ptrs: { lo, ...(mid !== null ? { mid } : {}), hi }, marks: { ...marks(n, (k) => (k < lo || k > hi ? 'skip' : null)), ...(first >= 0 ? { [first]: 'sel' } : {}), ...(mid !== null ? { [mid]: 'cur' } : {}) }, ranges: lo <= hi ? [{ from: lo, to: hi, label: 'search here' }] : [], note: `first = ${first}` });
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, `${T} appears several times. Plain binary search stops at whichever copy it hits first.`);
      t.set('target', T); t.step(2, `We want the leftmost ${T}.`);
      t.set('lo', lo); t.set('hi', hi); draw(); t.step(3, 'The whole list is the search range.');
      t.set('first', -1); draw(); t.step(4, 'The best answer so far: none yet.');
      for (;;) {
        mid = null; const go = t.cond(`lo <= hi  →  ${lo} <= ${hi}`, lo <= hi); draw(); t.step(5, go ? 'Range not empty.' : 'Range empty: first holds the leftmost match.');
        if (!go) break;
        mid = lo + Math.floor((hi - lo) / 2); t.set('mid', mid); draw(); t.step(6, `mid = ${mid}, nums[mid] = ${a[mid]}.`);
        const eq = t.cond(`nums[mid] == target  →  ${a[mid]} == ${T}`, a[mid] === T); t.step(7, eq ? 'A match, but maybe not the first one.' : 'No match.');
        if (eq) { first = mid; t.set('first', first); draw(); t.step(8, `Remember ${mid} as the best so far.`); hi = mid - 1; t.set('hi', hi); mid = null; draw(); t.step(9, `Keep looking left: hi = ${hi}. Any earlier copy must be there.`); continue; }
        const lt = t.cond(`nums[mid] < target  →  ${a[mid]} < ${T}`, a[mid] < T); t.step(10, lt ? 'Too small: go right.' : 'Too big: go left.');
        if (lt) { lo = mid + 1; t.set('lo', lo); mid = null; draw(); t.step(11, `lo = ${lo}.`); } else { hi = mid - 1; t.set('hi', hi); mid = null; draw(); t.step(12, `hi = ${hi}.`); }
      }
      t.print(String(first)); t.step(13, `The first ${T} is at index ${first}. Same O(log n), one changed line: on a match, keep going instead of stopping. Mirror it (lo = mid + 1) for the last occurrence.`);
    },
  },
  {
    id: 'search_answer', name: 'Binary search on the answer', chapter: '12 · Binary search',
    what: 'Search over possible answers instead of a list: the largest x with x × x ≤ n, the integer square root.',
    complexity: { time: 'O(log n)', space: 'O(1)' },
    legend: { done: 'x² ≤ n: works', skip: 'x² > n: too big', cur: 'mid, tried now' },
    inputs: [{ label: 'n = 20', args: { n: 20 } }, { label: 'n = 9', args: { n: 9 } }],
    expect: ({ n }) => ({ '*': [String(Math.floor(Math.sqrt(n)))] }),
    src: {
      python: `
# Binary search on the answer: the largest x with x * x <= n.
n = {{n}}                            @@1
lo, hi = 0, n                        @@2
ans = 0                              @@3
while lo <= hi:                      @@4
    mid = lo + (hi - lo) // 2        @@5
    if mid * mid <= n:               @@6
        ans = mid                    @@7
        lo = mid + 1                 @@8
    else:
        hi = mid - 1                 @@9
print(ans)                           @@10`,
      cpp: `
// Binary search on the answer: the largest x with x * x <= n.
#include <iostream>

int main() {
    long long n = {{n}};                                 @@1
    long long lo = 0, hi = n;                            @@2
    long long ans = 0;                                   @@3
    while (lo <= hi) {                                   @@4
        long long mid = lo + (hi - lo) / 2;              @@5
        if (mid * mid <= n) {                            @@6
            ans = mid;                                   @@7
            lo = mid + 1;                                @@8
        } else {
            hi = mid - 1;                                @@9
        }
    }
    std::cout << ans << "\\n";                            @@10
    return 0;
}`,
      javascript: `
// Binary search on the answer: the largest x with x * x <= n.
const n = {{n}};                               @@1
let lo = 0, hi = n;                            @@2
let ans = 0;                                   @@3
while (lo <= hi) {                             @@4
  const mid = lo + Math.floor((hi - lo) / 2);  @@5
  if (mid * mid <= n) {                        @@6
    ans = mid;                                 @@7
    lo = mid + 1;                              @@8
  } else {
    hi = mid - 1;                              @@9
  }
}
console.log(ans);                              @@10`,
      java: `
// Binary search on the answer: the largest x with x * x <= n.
public class Main {
    public static void main(String[] args) {
        long n = {{n}};                                      @@1
        long lo = 0, hi = n;                                 @@2
        long ans = 0;                                        @@3
        while (lo <= hi) {                                   @@4
            long mid = lo + (hi - lo) / 2;                   @@5
            if (mid * mid <= n) {                            @@6
                ans = mid;                                   @@7
                lo = mid + 1;                                @@8
            } else {
                hi = mid - 1;                                @@9
            }
        }
        System.out.println(ans);                             @@10
    }
}`,
    },
    run(t) {
      const N = t.args.n, LONG = L('int', 'long long', 'number', 'long'), xs = [...Array(N + 1).keys()]; let lo = 0, hi = N, mid = null, ans = 0;
      const draw = () => t.show('x', { kind: 'array', label: 'possible answers x', values: xs, cw: 32, noindex: true, ptrs: { lo, ...(mid !== null ? { mid } : {}), hi }, marks: { ...marks(N + 1, (k) => (k < lo ? 'done' : k > hi ? 'skip' : null)), ...(mid !== null ? { [mid]: 'cur' } : {}) }, ranges: lo <= hi ? [{ from: lo, to: hi, label: 'undecided' }] : [], note: `ans = ${ans}` });
      t.set('n', N, LONG); t.show('x', { kind: 'array', label: 'possible answers x', values: xs, cw: 32, noindex: true }); t.step(1, `No list to search: the "list" is every possible answer 0, 1, …, ${N}. The test x² ≤ ${N} is true up to some point and false after it: that is all binary search needs.`);
      t.set('lo', lo, LONG); t.set('hi', hi, LONG); draw(); t.step(2, `The answer lies between 0 and ${N}.`);
      t.set('ans', 0, LONG); t.step(3, 'The largest x known to work.');
      for (;;) {
        mid = null; const go = t.cond(`lo <= hi  →  ${lo} <= ${hi}`, lo <= hi); draw(); t.step(4, go ? `${hi - lo + 1} candidates undecided.` : 'All candidates decided.');
        if (!go) break;
        mid = lo + Math.floor((hi - lo) / 2); t.set('mid', mid, LONG); draw(); t.step(5, `Try x = ${mid}.`);
        const ok = t.cond(`mid * mid <= n  →  ${mid * mid} <= ${N}`, mid * mid <= N); t.step(6, ok ? `${mid}² = ${mid * mid} fits, and so does every smaller x.` : `${mid}² = ${mid * mid} is too big, and so is every larger x.`);
        if (ok) { ans = mid; t.set('ans', ans, LONG); draw(); t.step(7, `ans = ${mid}, a candidate.`); lo = mid + 1; t.set('lo', lo, LONG); mid = null; draw(); t.step(8, 'Maybe something larger works too: search right.'); }
        else { hi = mid - 1; t.set('hi', hi, LONG); mid = null; draw(); t.step(9, 'Search left.'); }
      }
      t.print(String(ans)); t.step(10, `⌊√${N}⌋ = ${ans}. The same idea finds the smallest speed, capacity or time that is "enough", whenever "enough" is monotonic. (C++ and Java use long so mid × mid cannot overflow.)`);
    },
  },
  {
    id: 'cyclic_sort', name: 'Cyclic sort', chapter: '13 · Cyclic sort',
    what: 'Values from 1 to n: swap each one into its own slot (value v at index v − 1); the slots left wrong give the missing numbers.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { done: 'in its own slot', swap: 'swapped', cur: 'looked at' },
    inputs: [{ label: '[4, 3, 2, 7, 8, 2, 3, 1]', args: { nums: '4, 3, 2, 7, 8, 2, 3, 1' } }, { label: '[3, 1, 3, 4, 1]', args: { nums: '3, 1, 3, 4, 1' } }],
    expect: ({ nums }) => { const a = parse(nums); return { '*': [[...Array(a.length).keys()].map((k) => k + 1).filter((v) => !a.includes(v)).join(' ')] }; },
    src: {
      python: `
# Cyclic sort: put each value v at index v - 1, then read off the missing numbers.
nums = [{{nums}}]                                @@1
i = 0                                            @@2
while i < len(nums):                             @@3
    j = nums[i] - 1                              @@4
    if nums[i] != nums[j]:                       @@5
        nums[i], nums[j] = nums[j], nums[i]      @@6
    else:
        i += 1                                   @@7
missing = []                                     @@8
for k in range(len(nums)):                       @@9
    if nums[k] != k + 1:                         @@10
        missing.append(k + 1)                    @@11
print(" ".join(map(str, missing)))               @@12`,
      cpp: `
// Cyclic sort: put each value v at index v - 1, then read off the missing numbers.
#include <iostream>
#include <utility>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                    @@1
    size_t i = 0;                                          @@2
    while (i < nums.size()) {                              @@3
        int j = nums[i] - 1;                               @@4
        if (nums[i] != nums[j]) {                          @@5
            std::swap(nums[i], nums[j]);                   @@6
        } else {
            i++;                                           @@7
        }
    }
    std::vector<int> missing;                              @@8
    for (size_t k = 0; k < nums.size(); k++) {             @@9
        if (nums[k] != (int)k + 1) {                       @@10
            missing.push_back(k + 1);                      @@11
        }
    }
    ${JOIN_CPP('missing')}   @@12
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Cyclic sort: put each value v at index v - 1, then read off the missing numbers.
const nums = [{{nums}}];                               @@1
let i = 0;                                             @@2
while (i < nums.length) {                              @@3
  const j = nums[i] - 1;                               @@4
  if (nums[i] !== nums[j]) {                           @@5
    [nums[i], nums[j]] = [nums[j], nums[i]];           @@6
  } else {
    i++;                                               @@7
  }
}
const missing = [];                                    @@8
for (let k = 0; k < nums.length; k++) {                @@9
  if (nums[k] !== k + 1) {                             @@10
    missing.push(k + 1);                               @@11
  }
}
console.log(missing.join(" "));                        @@12`,
      java: `
// Cyclic sort: put each value v at index v - 1, then read off the missing numbers.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                       @@1
        int i = 0;                                                     @@2
        while (i < nums.length) {                                      @@3
            int j = nums[i] - 1;                                       @@4
            if (nums[i] != nums[j]) {                                  @@5
                int tmp = nums[i]; nums[i] = nums[j]; nums[j] = tmp;   @@6
            } else {
                i++;                                                   @@7
            }
        }
        List<Integer> missing = new ArrayList<>();                     @@8
        for (int k = 0; k < nums.length; k++) {                        @@9
            if (nums[k] != k + 1) {                                    @@10
                missing.add(k + 1);                                    @@11
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < missing.size(); k++) sb.append(k > 0 ? " " : "").append(missing.get(k));   @@12
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, miss = []; let i = 0;
      const OUT = L('list', 'std::vector<int>', 'Array', 'List<Integer>');
      const draw = (p = {}, ex = {}) => t.show('nums', { kind: 'array', values: a, index: a.map((_, k) => `#${k + 1}`), ptrs: p, marks: { ...marks(n, (k) => (a[k] === k + 1 ? 'done' : null)), ...ex }, note: 'slot #v is for the value v' });
      t.set('nums', a, LIST); draw(); t.step(1, `Every value is between 1 and ${n}, so each has a home: value v belongs in slot v (index v − 1). Duplicates mean some homes stay empty.`);
      t.set('i', 0); draw({ i: 0 }); t.step(2, 'i walks the list; it only moves on when slot i holds something that cannot be placed better.');
      for (;;) {
        const go = t.cond(`i < len(nums)  →  ${i} < ${n}`, i < n); draw(go ? { i } : {}); t.step(3, go ? `Slot ${i + 1} (index ${i}) holds ${a[i]}.` : 'Every value is home, or is a duplicate whose home is taken.');
        if (!go) break;
        const j = a[i] - 1; t.set('j', j); draw({ i, j }, { [i]: 'cur' }); t.step(4, `${a[i]} belongs at index ${j}.`);
        const diff = t.cond(`nums[i] != nums[j]  →  ${a[i]} != ${a[j]}`, a[i] !== a[j]);
        t.step(5, diff ? `Index ${j} holds ${a[j]}, not ${a[i]}: send ${a[i]} home.` : i === j ? `${a[i]} is already home.` : `Index ${j} already holds a ${a[j]}: this ${a[i]} is a duplicate, leave it.`);
        if (diff) { [a[i], a[j]] = [a[j], a[i]]; t.set('nums', a, LIST); draw({ i, j }, { [i]: 'swap', [j]: 'done' }); t.step(6, `Swap: ${a[j]} is home at index ${j}; ${a[i]} arrives at index ${i} and is looked at next. i stays.`); }
        else { i++; t.set('i', i); draw(i < n ? { i } : {}); t.step(7, `i = ${i}. Each swap homes one value for good, so there are at most n swaps.`); }
      }
      t.set('missing', [], OUT); draw(); t.step(8, 'Now read the slots.');
      for (let k = 0; ; k++) {
        const go = forRange(t, 'k', k, 0, n, 'len(nums)'); draw(go ? { k } : {}); t.step(9, go ? `Slot ${k + 1}.` : 'All slots read.');
        if (!go) break;
        const wrong = t.cond(`nums[k] != k + 1  →  ${a[k]} != ${k + 1}`, a[k] !== k + 1); draw({ k }, wrong ? { [k]: 'bad' } : {}); t.step(10, wrong ? `Slot ${k + 1} holds a duplicate ${a[k]}: nobody's ${k + 1} came home.` : `${k + 1} is home.`);
        if (wrong) { miss.push(k + 1); t.set('missing', miss, OUT); draw({ k }, { [k]: 'bad' }); t.step(11, `${k + 1} is missing.`); }
      }
      t.print(miss.join(' ')); t.step(12, `Missing: ${miss.join(' ')}. Linear time, no extra memory: the list itself served as the table.`);
    },
  },
  {
    id: 'single_number', name: 'Bits: XOR cancels pairs', chapter: '14 · Bits',
    what: 'Every value appears twice but one: x ^ x = 0 and x ^ 0 = x, so XOR-ing them all leaves the single one.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { cur: 'the value being XOR-ed in', found: 'result' },
    inputs: [{ label: '[4, 1, 2, 1, 2]', args: { nums: '4, 1, 2, 1, 2' } }, { label: '[7, 3, 5, 3, 7]', args: { nums: '7, 3, 5, 3, 7' } }],
    expect: ({ nums }) => ({ '*': [String(parse(nums).reduce((x, y) => x ^ y, 0))] }),
    src: {
      python: `
# Every value appears twice except one: XOR them all.
nums = [{{nums}}]          @@1
result = 0                 @@2
for x in nums:             @@3
    result ^= x            @@4
print(result)              @@5`,
      cpp: `
// Every value appears twice except one: XOR them all.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};       @@1
    int result = 0;                          @@2
    for (int x : nums) {                     @@3
        result ^= x;                         @@4
    }
    std::cout << result << "\\n";             @@5
    return 0;
}`,
      javascript: `
// Every value appears twice except one: XOR them all.
const nums = [{{nums}}];        @@1
let result = 0;                 @@2
for (const x of nums) {         @@3
  result ^= x;                  @@4
}
console.log(result);            @@5`,
      java: `
// Every value appears twice except one: XOR them all.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};             @@1
        int result = 0;                      @@2
        for (int x : nums) {                 @@3
            result ^= x;                     @@4
        }
        System.out.println(result);          @@5
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), W = 4; let r = 0;
      const draw = (k) => {
        t.show('nums', { kind: 'array', values: a, ptrs: k === null ? {} : { x: k }, marks: k === null ? {} : { [k]: 'cur', ...marks(k, () => 'done') } });
        const rows = [...(k === null ? [] : [['x', a[k]]]), ['result', r]];
        t.show('bits', { kind: 'grid', label: 'in binary', values: rows.map(([, v]) => bits(v, W)), rows: rows.map(([nm, v]) => `${nm}=${v}`), cols: ['8', '4', '2', '1'], cw: 34, marks: Object.fromEntries(rows.flatMap(([nm, v], i) => bits(v, W).map((b, j) => [`${i},${j}`, b ? (nm === 'x' ? 'cur' : 'found') : null]).filter((e) => e[1]))), beside: true });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'XOR (^) compares bits: 1 where they differ, 0 where they agree. So x ^ x = 0 for any x, and x ^ 0 = x.');
      t.set('result', 0); draw(null); t.step(2, 'Start from 0, which changes nothing.');
      for (let k = 0; ; k++) {
        if (k === a.length) { draw(null); t.step(3, 'Done. Order does not matter: XOR is commutative, so the two copies of a pair cancel even when they are far apart.'); break; }
        t.set('x', a[k]); draw(k); t.step(3, `x = ${a[k]} = ${bits(a[k], W).join('')} in binary.`);
        const old = r; r ^= a[k]; t.set('result', r); draw(k); t.step(4, `${bits(old, W).join('')} ^ ${bits(a[k], W).join('')} = ${bits(r, W).join('')}: every 1 bit of x flips the same bit of result. result = ${r}.`);
      }
      t.print(String(r)); t.step(5, `${r}: everything else came in pairs and flipped its bits twice, back to 0. No hash map needed.`);
    },
  },
  {
    id: 'count_bits', name: 'Bits: n & (n − 1)', chapter: '14 · Bits',
    what: 'Count the 1 bits without looking at every bit: n & (n − 1) clears the lowest 1, so the loop runs once per 1 bit.',
    complexity: { time: 'O(number of 1 bits)', space: 'O(1)' },
    legend: { cur: 'the lowest 1 bit', bad: 'cleared', found: 'still 1' },
    inputs: [{ label: 'n = 44', args: { n: 44 } }, { label: 'n = 96', args: { n: 96 } }],
    expect: ({ n }) => ({ '*': [String(n.toString(2).split('').filter((c) => c === '1').length)] }),
    src: {
      python: `
# Count the 1 bits: n & (n - 1) clears the lowest one.
n = {{n}}                  @@1
count = 0                  @@2
while n != 0:              @@3
    n &= n - 1             @@4
    count += 1             @@5
print(count)               @@6`,
      cpp: `
// Count the 1 bits: n & (n - 1) clears the lowest one.
#include <iostream>

int main() {
    unsigned n = {{n}};               @@1
    int count = 0;                    @@2
    while (n != 0) {                  @@3
        n &= n - 1;                   @@4
        count++;                      @@5
    }
    std::cout << count << "\\n";       @@6
    return 0;
}`,
      javascript: `
// Count the 1 bits: n & (n - 1) clears the lowest one.
let n = {{n}};             @@1
let count = 0;             @@2
while (n !== 0) {          @@3
  n &= n - 1;              @@4
  count++;                 @@5
}
console.log(count);        @@6`,
      java: `
// Count the 1 bits: n & (n - 1) clears the lowest one.
public class Main {
    public static void main(String[] args) {
        int n = {{n}};                     @@1
        int count = 0;                     @@2
        while (n != 0) {                   @@3
            n &= n - 1;                    @@4
            count++;                       @@5
        }
        System.out.println(count);         @@6
    }
}`,
    },
    run(t) {
      let n = t.args.n, c = 0; const W = 8, U = L('int', 'unsigned', 'number', 'int');
      const draw = (before) => {
        const rows = before === undefined ? [['n', n]] : [['n', before], ['n − 1', before - 1], ['n & (n−1)', n]], low = before === undefined ? -1 : W - 1 - Math.log2(before & -before);
        t.show('bits', { kind: 'grid', label: 'bits', values: rows.map(([, v]) => bits(v, W)), rows: rows.map(([nm]) => nm), cols: [128, 64, 32, 16, 8, 4, 2, 1], cw: 34,
          marks: Object.fromEntries(rows.flatMap(([nm, v], i) => bits(v, W).map((b, j) => [`${i},${j}`, i === 2 && j === low ? 'bad' : j === low && i === 0 ? 'cur' : b ? (i === 2 || before === undefined ? 'found' : null) : null]).filter((e) => e[1]))), note: `count = ${c}` });
      };
      t.set('n', n, U); draw(); t.step(1, `${n} = ${bits(n, W).join('')} in binary.`);
      t.set('count', 0); draw(); t.step(2, 'The 1 bits removed so far.');
      for (;;) {
        const go = t.cond(`n != 0  →  ${n} != 0`, n !== 0); draw(); t.step(3, go ? 'Some 1 bits are left.' : 'n is 0: no 1 bits left.');
        if (!go) break;
        const b = n; n &= n - 1; t.set('n', n, U); draw(b);
        t.step(4, `Subtracting 1 flips the lowest 1 to 0 and every 0 below it to 1. AND-ing with the original keeps the higher bits and clears the rest: ${bits(b, W).join('')} → ${bits(n, W).join('')}.`);
        c++; t.set('count', c); draw(); t.step(5, `count = ${c}.`);
      }
      t.print(String(c)); t.step(6, `${c} ones, found in ${c} rounds rather than ${W}. n & (n − 1) == 0 is also the classic test for a power of two.`);
    },
  },
  {
    id: 'spiral', name: 'Matrix: spiral order', chapter: '15 · Matrix',
    what: 'Walk a grid around its edge and inwards: four boundaries close in after each side is read.',
    complexity: { time: 'O(rows × cols)', space: 'O(1) besides the output' },
    legend: { visited: 'read', cur: 'read now', win: 'still to read' },
    inputs: [{ label: '3 × 4 matrix', args: {} }],
    expect: () => ({ '*': ['1 2 3 4 8 12 11 10 9 5 6 7'] }),
    src: {
      python: `
# Read a matrix in spiral order.
m = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]    @@1
top, bottom = 0, len(m) - 1                          @@2
left, right = 0, len(m[0]) - 1                       @@3
out = []                                             @@4
while top <= bottom and left <= right:               @@5
    for c in range(left, right + 1):                 @@6
        out.append(m[top][c])                        @@7
    top += 1                                         @@8
    for r in range(top, bottom + 1):                 @@9
        out.append(m[r][right])                      @@10
    right -= 1                                       @@11
    if top <= bottom:                                @@12
        for c in range(right, left - 1, -1):         @@13
            out.append(m[bottom][c])                 @@14
        bottom -= 1                                  @@15
    if left <= right:                                @@16
        for r in range(bottom, top - 1, -1):         @@17
            out.append(m[r][left])                   @@18
        left += 1                                    @@19
print(" ".join(map(str, out)))                       @@20`,
      cpp: `
// Read a matrix in spiral order.
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> m = {{1, 2, 3, 4}, {5, 6, 7, 8}, {9, 10, 11, 12}};   @@1
    int top = 0, bottom = (int)m.size() - 1;                         @@2
    int left = 0, right = (int)m[0].size() - 1;                      @@3
    std::vector<int> out;                                            @@4
    while (top <= bottom && left <= right) {                         @@5
        for (int c = left; c <= right; c++) {                        @@6
            out.push_back(m[top][c]);                                @@7
        }
        top++;                                                       @@8
        for (int r = top; r <= bottom; r++) {                        @@9
            out.push_back(m[r][right]);                              @@10
        }
        right--;                                                     @@11
        if (top <= bottom) {                                         @@12
            for (int c = right; c >= left; c--) {                    @@13
                out.push_back(m[bottom][c]);                         @@14
            }
            bottom--;                                                @@15
        }
        if (left <= right) {                                         @@16
            for (int r = bottom; r >= top; r--) {                    @@17
                out.push_back(m[r][left]);                           @@18
            }
            left++;                                                  @@19
        }
    }
    ${JOIN_CPP('out')}   @@20
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Read a matrix in spiral order.
const m = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]];    @@1
let top = 0, bottom = m.length - 1;                         @@2
let left = 0, right = m[0].length - 1;                      @@3
const out = [];                                             @@4
while (top <= bottom && left <= right) {                    @@5
  for (let c = left; c <= right; c++) {                     @@6
    out.push(m[top][c]);                                    @@7
  }
  top++;                                                    @@8
  for (let r = top; r <= bottom; r++) {                     @@9
    out.push(m[r][right]);                                  @@10
  }
  right--;                                                  @@11
  if (top <= bottom) {                                      @@12
    for (let c = right; c >= left; c--) {                   @@13
      out.push(m[bottom][c]);                               @@14
    }
    bottom--;                                               @@15
  }
  if (left <= right) {                                      @@16
    for (let r = bottom; r >= top; r--) {                   @@17
      out.push(m[r][left]);                                 @@18
    }
    left++;                                                 @@19
  }
}
console.log(out.join(" "));                                 @@20`,
      java: `
// Read a matrix in spiral order.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[][] m = {{1, 2, 3, 4}, {5, 6, 7, 8}, {9, 10, 11, 12}};       @@1
        int top = 0, bottom = m.length - 1;                              @@2
        int left = 0, right = m[0].length - 1;                           @@3
        List<Integer> out = new ArrayList<>();                           @@4
        while (top <= bottom && left <= right) {                         @@5
            for (int c = left; c <= right; c++) {                        @@6
                out.add(m[top][c]);                                      @@7
            }
            top++;                                                       @@8
            for (int r = top; r <= bottom; r++) {                        @@9
                out.add(m[r][right]);                                    @@10
            }
            right--;                                                     @@11
            if (top <= bottom) {                                         @@12
                for (int c = right; c >= left; c--) {                    @@13
                    out.add(m[bottom][c]);                               @@14
                }
                bottom--;                                                @@15
            }
            if (left <= right) {                                         @@16
                for (int r = bottom; r >= top; r--) {                    @@17
                    out.add(m[r][left]);                                 @@18
                }
                left++;                                                  @@19
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < out.size(); k++) sb.append(k > 0 ? " " : "").append(out.get(k));   @@20
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const M = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]], R = 3, C = 4, seen = new Set(), out = []; let top = 0, bottom = R - 1, left = 0, right = C - 1;
      const OUT = L('list', 'std::vector<int>', 'Array', 'List<Integer>');
      const draw = (at) => { t.show('m', { kind: 'grid', label: 'm', values: M, rows: [0, 1, 2], cols: [0, 1, 2, 3], marks: { ...Object.fromEntries([...seen].map((k) => [k, 'visited'])), ...(at ? { [at.join(',')]: 'cur' } : {}) }, ptrs: at ? { at } : {}, box: [top, left, bottom, right], note: `top ${top} · bottom ${bottom} · left ${left} · right ${right}` });
        t.show('out', { kind: 'array', values: out, cw: 34, noindex: true }); };
      const take = (r, c, line) => { out.push(M[r][c]); seen.add(`${r},${c}`); t.set('out', out, OUT); draw([r, c]); t.step(line, `Read m[${r}][${c}] = ${M[r][c]}.`); };
      const loop = (name, v, ok, line, from, back, what) => { t.setL(name, ok ? { '*': v } : { '*': v, python: back ? v + 1 : v - 1 }); t.cond(back ? `${name} >= ${from}  →  ${v} >= ${from}` : `${name} <= ${from}  →  ${v} <= ${from}`, ok); draw(); t.step(line, ok ? what : 'This side is finished.'); return ok; };
      t.set('m', M, L('list', 'std::vector<std::vector<int>>', 'Array', 'int[][]')); draw(); t.step(1, 'A 3 × 4 grid. The dashed box is the part not yet read.');
      t.set('top', 0); t.set('bottom', 2); draw(); t.step(2, 'The first and last unread rows.');
      t.set('left', 0); t.set('right', 3); draw(); t.step(3, 'The first and last unread columns.');
      t.set('out', [], OUT); draw(); t.step(4, 'The values in reading order.');
      for (;;) {
        const go = t.cond(`top <= bottom and left <= right  →  ${top <= bottom} and ${left <= right}`, top <= bottom && left <= right); draw(); t.step(5, go ? 'Something is left inside the box: another lap.' : 'The box is empty: every cell was read.');
        if (!go) break;
        for (let c = left; loop('c', c, c <= right, 6, 'right', false, 'Along the top row, left to right.'); c++) take(top, c, 7);
        top++; t.set('top', top); draw(); t.step(8, 'The top row is used up: the box loses it.');
        for (let r = top; loop('r', r, r <= bottom, 9, 'bottom', false, 'Down the right column.'); r++) take(r, right, 10);
        right--; t.set('right', right); draw(); t.step(11, 'The right column is used up.');
        const hasRow = t.cond(`top <= bottom  →  ${top} <= ${bottom}`, top <= bottom); t.step(12, hasRow ? 'A bottom row is still unread.' : 'No row left: skip the bottom side, or it would be read twice.');
        if (hasRow) { for (let c = right; loop('c', c, c >= left, 13, 'left', true, 'Along the bottom row, right to left.'); c--) take(bottom, c, 14); bottom--; t.set('bottom', bottom); draw(); t.step(15, 'The bottom row is used up.'); }
        const hasCol = t.cond(`left <= right  →  ${left} <= ${right}`, left <= right); t.step(16, hasCol ? 'A left column is still unread.' : 'No column left: skip the left side.');
        if (hasCol) { for (let r = bottom; loop('r', r, r >= top, 17, 'top', true, 'Up the left column.'); r--) take(r, left, 18); left++; t.set('left', left); draw(); t.step(19, 'The left column is used up: one lap done, the box is one ring smaller.'); }
      }
      t.print(out.join(' ')); t.step(20, 'Each cell was read once. The checks on lines 12 and 16 matter when the box shrinks to a single row or column.');
    },
  },
];
