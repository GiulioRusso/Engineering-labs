// Coding programs, part 3: the array patterns of interview problems (complexity, hashing, two pointers,
// sliding window). Each run() mirrors its four sources line for line and draws the data on the board
// (t.show): pointers under the cells, the window boxed, every cell coloured by its role.
import { L, forRange, nums as parse } from './tracer.mjs';

const LIST = L('list', 'std::vector<int>', 'Array', 'int[]'), STR = L('str', 'std::string', 'string', 'String'), CHAR = L('str', 'char', 'string', 'char');
const DICT = L('dict', 'std::unordered_map<int, int>', 'Map', 'Map<Integer, Integer>');
const marks = (n, f) => Object.fromEntries([...Array(n).keys()].map((k) => [k, f(k)]).filter((e) => e[1]));

export default [
  {
    id: 'big_o', name: 'Big-O: counting the work', chapter: '6 · Complexity',
    what: 'Count the steps of one loop and of a loop inside a loop: n against n², the growth that decides what is fast.',
    complexity: { time: 'O(n²)', space: 'O(1)' },
    legend: { visited: 'one step counted' },
    inputs: [{ label: 'n = 3', args: { n: 3 } }, { label: 'n = 5', args: { n: 5 } }],
    expect: ({ n }) => ({ '*': [`linear ${n}`, `quadratic ${n * n}`] }),
    src: {
      python: `
# Count the basic steps of one loop and of a loop inside a loop.
n = {{n}}                          @@1
linear = 0                         @@2
for i in range(n):                 @@3
    linear += 1                    @@4
quadratic = 0                      @@5
for i in range(n):                 @@6
    for j in range(n):             @@7
        quadratic += 1             @@8
print("linear", linear)            @@9
print("quadratic", quadratic)      @@10`,
      cpp: `
// Count the basic steps of one loop and of a loop inside a loop.
#include <iostream>

int main() {
    int n = {{n}};                                        @@1
    int linear = 0;                                       @@2
    for (int i = 0; i < n; i++) {                         @@3
        linear++;                                         @@4
    }
    int quadratic = 0;                                    @@5
    for (int i = 0; i < n; i++) {                         @@6
        for (int j = 0; j < n; j++) {                     @@7
            quadratic++;                                  @@8
        }
    }
    std::cout << "linear " << linear << "\\n";             @@9
    std::cout << "quadratic " << quadratic << "\\n";       @@10
    return 0;
}`,
      javascript: `
// Count the basic steps of one loop and of a loop inside a loop.
const n = {{n}};                          @@1
let linear = 0;                           @@2
for (let i = 0; i < n; i++) {             @@3
  linear++;                               @@4
}
let quadratic = 0;                        @@5
for (let i = 0; i < n; i++) {             @@6
  for (let j = 0; j < n; j++) {           @@7
    quadratic++;                          @@8
  }
}
console.log("linear", linear);            @@9
console.log("quadratic", quadratic);      @@10`,
      java: `
// Count the basic steps of one loop and of a loop inside a loop.
public class Main {
    public static void main(String[] args) {
        int n = {{n}};                                         @@1
        int linear = 0;                                        @@2
        for (int i = 0; i < n; i++) {                          @@3
            linear++;                                          @@4
        }
        int quadratic = 0;                                     @@5
        for (int i = 0; i < n; i++) {                          @@6
            for (int j = 0; j < n; j++) {                      @@7
                quadratic++;                                   @@8
            }
        }
        System.out.println("linear " + linear);                @@9
        System.out.println("quadratic " + quadratic);          @@10
    }
}`,
    },
    run(t) {
      const n = t.args.n; let lin = 0, quad = 0;
      const grid = () => [...Array(n)].map((_, i) => [...Array(n)].map((_, j) => (i * n + j < quad ? i * n + j + 1 : '')));
      const one = (i) => t.show('one', { kind: 'array', label: 'one loop: n steps', values: [...Array(n)].map((_, k) => (k < lin ? k + 1 : '')), ptrs: i === null ? {} : { i }, marks: marks(n, (k) => (k < lin ? 'visited' : null)), note: `${lin} step${lin === 1 ? '' : 's'}` });
      const two = (i, j) => t.show('two', { kind: 'grid', label: 'loop inside a loop: n × n steps', values: grid(), rows: [...Array(n).keys()].map((k) => `i=${k}`), cols: [...Array(n).keys()].map((k) => `j=${k}`), marks: Object.fromEntries([...Array(quad).keys()].map((k) => [`${Math.floor(k / n)},${k % n}`, 'visited'])), ptrs: i === null ? {} : { 'i,j': [i, j] }, note: `${quad} step${quad === 1 ? '' : 's'}` });
      t.set('n', n); t.step(1, `The size of the input: n = ${n}. Big-O asks how the work grows when n grows, not how many seconds it takes.`);
      t.set('linear', 0); one(null); t.step(2, 'A counter for the single loop: every pass of the body is one unit of work.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'n'); one(go ? i : null);
        t.step(3, go ? `Pass ${i + 1} of the single loop.` : `The single loop is over after exactly n = ${n} passes.`);
        if (!go) break;
        lin++; t.set('linear', lin); one(i); t.step(4, `One more step: linear = ${lin}.`);
      }
      t.set('quadratic', 0); two(null); t.step(5, 'Now a loop inside a loop: for every i, j runs through all n values.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'n'); two(go ? i : null);
        t.step(6, go ? `Outer pass i = ${i}: the inner loop will run n = ${n} times.` : `Outer loop over: ${n} outer passes × ${n} inner passes.`);
        if (!go) break;
        for (let j = 0; ; j++) {
          const g2 = forRange(t, 'j', j, 0, n, 'n'); two(i, g2 ? j : n - 1);
          t.step(7, g2 ? `Cell (i, j) = (${i}, ${j}).` : `Row i = ${i} is complete: ${n} steps for one outer pass.`);
          if (!g2) break;
          quad++; t.set('quadratic', quad); two(i, j); t.step(8, `quadratic = ${quad}.`);
        }
      }
      t.print(`linear ${lin}`); t.step(9, `The single loop did ${lin} steps: O(n), linear. Double n and it doubles.`);
      t.print(`quadratic ${quad}`); t.step(10, `The nested loops did ${quad} = n² steps: O(n²), quadratic. Double n and it quadruples; at n = 100 000 that is 10¹⁰ steps, far too slow.`);
    },
  },
  {
    id: 'two_sum_hash', name: 'Hashing: two sum', chapter: '7 · Arrays and hashing',
    what: 'Remember every value seen in a hash map, so the partner each number needs is found in one look-up: O(n) instead of O(n²).',
    complexity: { time: 'O(n)', space: 'O(n)' },
    legend: { done: 'stored in seen', found: 'the pair' },
    inputs: [{ label: '[2, 7, 11, 15], target 9', args: { nums: '2, 7, 11, 15', target: 9 } }, { label: '[1, 5, 3, 8, 4], target 12', args: { nums: '1, 5, 3, 8, 4', target: 12 } }],
    expect: ({ nums, target }) => { const a = parse(nums); for (let j = 0; j < a.length; j++) for (let i = 0; i < j; i++) if (a[i] + a[j] === target) return { '*': [`${i} ${j}`] }; return { '*': [] }; },
    src: {
      python: `
# Two Sum: the indices of two values that add up to target.
nums = [{{nums}}]                  @@1
target = {{target}}                @@2
seen = {}                          @@3
for i in range(len(nums)):         @@4
    need = target - nums[i]        @@5
    if need in seen:               @@6
        print(seen[need], i)       @@7
        break                      @@8
    seen[nums[i]] = i              @@9`,
      cpp: `
// Two Sum: the indices of two values that add up to target.
#include <iostream>
#include <unordered_map>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                     @@1
    int target = {{target}};                                @@2
    std::unordered_map<int, int> seen;                      @@3
    for (int i = 0; i < (int)nums.size(); i++) {            @@4
        int need = target - nums[i];                        @@5
        if (seen.count(need)) {                             @@6
            std::cout << seen[need] << " " << i << "\\n";    @@7
            break;                                          @@8
        }
        seen[nums[i]] = i;                                  @@9
    }
    return 0;
}`,
      javascript: `
// Two Sum: the indices of two values that add up to target.
const nums = [{{nums}}];                       @@1
const target = {{target}};                     @@2
const seen = new Map();                        @@3
for (let i = 0; i < nums.length; i++) {        @@4
  const need = target - nums[i];               @@5
  if (seen.has(need)) {                        @@6
    console.log(seen.get(need), i);            @@7
    break;                                     @@8
  }
  seen.set(nums[i], i);                        @@9
}`,
      java: `
// Two Sum: the indices of two values that add up to target.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                  @@1
        int target = {{target}};                                  @@2
        Map<Integer, Integer> seen = new HashMap<>();             @@3
        for (int i = 0; i < nums.length; i++) {                   @@4
            int need = target - nums[i];                          @@5
            if (seen.containsKey(need)) {                         @@6
                System.out.println(seen.get(need) + " " + i);     @@7
                break;                                            @@8
            }
            seen.put(nums[i], i);                                 @@9
        }
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), T = t.args.target, n = a.length, seen = [];
      const draw = (i, hit) => {
        t.show('nums', { kind: 'array', values: a, ptrs: i === null ? {} : { i }, marks: { ...marks(n, (k) => (i !== null && k < i ? 'done' : null)), ...(i !== null && i < n ? { [i]: hit !== undefined ? 'found' : 'cur' } : {}), ...(hit !== undefined ? { [hit]: 'found' } : {}) } });
        t.show('seen', { kind: 'map', label: 'seen: value → index', k: 'value', v: 'index', entries: seen, marks: hit !== undefined ? { [a[hit]]: 'found' } : {}, beside: true });
      };
      t.set('nums', a, LIST); draw(null); t.step(1, 'The numbers. The brute force tries every pair, n(n − 1)/2 of them; a hash map does it in one pass.');
      t.set('target', T); t.step(2, `We want nums[a] + nums[b] = ${T}.`);
      t.set('seen', { map: [] }, DICT); t.step(3, 'seen maps each value already passed to its index. Looking a key up in a hash map takes constant time on average.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'len(nums)'); draw(go ? i : null);
        t.step(4, go ? `Index ${i}, value ${a[i]}.` : 'No pair found.');
        if (!go) break;
        const need = T - a[i]; t.set('need', need); t.step(5, `${a[i]} needs a partner equal to ${T} − ${a[i]} = ${need}.`);
        const k = seen.findIndex(([v]) => v === need), hit = k >= 0;
        t.cond(L(`need in seen  →  ${need} in seen`, `seen.count(${need})  →  ${+hit}`, `seen.has(${need})`, `seen.containsKey(${need})`), hit);
        t.step(6, hit ? `${need} was seen before, at index ${seen[k][1]}: the pair is complete.` : `${need} has not been seen (yet). Instead of searching the list again, remember ${a[i]} for later.`);
        if (hit) { draw(i, seen[k][1]); t.print(`${seen[k][1]} ${i}`); t.step(7, `${a[seen[k][1]]} + ${a[i]} = ${T}: indices ${seen[k][1]} and ${i}.`); t.step(8, 'break: the answer is found, no need to look further.'); return; }
        if (!seen.some(([v]) => v === a[i])) seen.push([a[i], i]); else seen.find((e) => e[0] === a[i])[1] = i;
        t.set('seen', { map: seen.map((e) => [...e]) }, DICT); draw(i); t.focus('seen', a[i]); t.step(9, `Store ${a[i]} → ${i}. Each value is stored only after it is checked, so a number cannot pair with itself.`);
      }
    },
  },
  {
    id: 'majority_vote', name: 'Majority vote (Boyer–Moore)', chapter: '7 · Arrays and hashing',
    what: 'The value filling more than half the list survives when every vote for it cancels one vote against it: one pass, two variables.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { sel: 'vote for the candidate', skip: 'cancelled' },
    inputs: [{ label: '[2, 2, 1, 1, 1, 2, 2]', args: { nums: '2, 2, 1, 1, 1, 2, 2' } }, { label: '[3, 1, 3, 2, 3]', args: { nums: '3, 1, 3, 2, 3' } }],
    expect: ({ nums }) => { const a = parse(nums); return { '*': [String(a.find((x) => a.filter((y) => y === x).length * 2 > a.length))] }; },
    src: {
      python: `
# Boyer-Moore vote: the value that fills more than half of the list.
nums = [{{nums}}]            @@1
candidate = 0                @@2
count = 0                    @@3
for x in nums:               @@4
    if count == 0:           @@5
        candidate = x        @@6
    if x == candidate:       @@7
        count += 1           @@8
    else:
        count -= 1           @@9
print(candidate)             @@10`,
      cpp: `
// Boyer-Moore vote: the value that fills more than half of the list.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};      @@1
    int candidate = 0;                      @@2
    int count = 0;                          @@3
    for (int x : nums) {                    @@4
        if (count == 0) {                   @@5
            candidate = x;                  @@6
        }
        if (x == candidate) {               @@7
            count++;                        @@8
        } else {
            count--;                        @@9
        }
    }
    std::cout << candidate << "\\n";         @@10
    return 0;
}`,
      javascript: `
// Boyer-Moore vote: the value that fills more than half of the list.
const nums = [{{nums}}];        @@1
let candidate = 0;              @@2
let count = 0;                  @@3
for (const x of nums) {         @@4
  if (count === 0) {            @@5
    candidate = x;              @@6
  }
  if (x === candidate) {        @@7
    count++;                    @@8
  } else {
    count--;                    @@9
  }
}
console.log(candidate);         @@10`,
      java: `
// Boyer-Moore vote: the value that fills more than half of the list.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                @@1
        int candidate = 0;                      @@2
        int count = 0;                          @@3
        for (int x : nums) {                    @@4
            if (count == 0) {                   @@5
                candidate = x;                  @@6
            }
            if (x == candidate) {               @@7
                count++;                        @@8
            } else {
                count--;                        @@9
            }
        }
        System.out.println(candidate);          @@10
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, role = {}; let cand = 0, count = 0; const votes = [];
      const draw = (k, st) => {
        t.show('nums', { kind: 'array', values: a, ptrs: k === null ? {} : { x: k }, marks: { ...role, ...(k !== null && st ? { [k]: st } : {}) } });
        t.show('votes', { kind: 'stack', label: 'votes', values: votes.map((v) => a[v]), marks: {}, min: 4, beside: true });
      };
      t.set('nums', a, LIST); draw(null); t.step(1, 'If one value fills more than half the list, pairing each of its copies with a different value still leaves some of it over.');
      t.set('candidate', 0); t.step(2, 'The value currently in the lead.');
      t.set('count', 0); t.step(3, 'Its votes not yet cancelled: shown as the pile on the right.');
      for (let k = 0; ; k++) {
        if (k === n) { draw(null); t.step(4, `Every value has voted. The candidate left standing is ${cand}.`); break; }
        t.set('x', a[k]); draw(k, 'cur'); t.step(4, `Next value: ${a[k]}.`);
        const empty = t.cond(`count == 0  →  ${count} == 0`, count === 0); t.step(5, empty ? 'No votes left: the lead is open.' : `${cand} still has ${count} vote${count > 1 ? 's' : ''}.`);
        if (empty) { cand = a[k]; t.set('candidate', cand); t.step(6, `${a[k]} becomes the candidate.`); }
        const same = t.cond(`x == candidate  →  ${a[k]} == ${cand}`, a[k] === cand); t.step(7, same ? `${a[k]} votes for the candidate.` : `${a[k]} votes against ${cand}.`);
        if (same) { count++; votes.push(k); role[k] = 'sel'; t.set('count', count); draw(k, 'sel'); t.step(8, `count = ${count}: one more vote on the pile.`); }
        else { count--; const v = votes.pop(); role[v] = 'skip'; role[k] = 'skip'; t.set('count', count); draw(k, 'skip'); t.step(9, `count = ${count}: ${a[k]} and one ${a[v]} cancel each other out (both greyed).`); }
      }
      draw(null); t.print(String(cand)); t.step(10, `${cand} is the majority. (If a majority might not exist, a second pass must count it to check.)`);
    },
  },
  {
    id: 'pair_sum_sorted', name: 'Two pointers: converging', chapter: '8 · Two pointers',
    what: 'In a sorted list, a pointer at each end walks inwards: a sum too small moves the left one, too big the right one.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { skip: 'ruled out' },
    inputs: [{ label: '[1, 3, 4, 6, 8, 11], target 10', args: { nums: '1, 3, 4, 6, 8, 11', target: 10 } }, { label: '[2, 5, 9, 14], target 12', args: { nums: '2, 5, 9, 14', target: 12 } }],
    expect: ({ nums, target }) => { const a = parse(nums); let l = 0, r = a.length - 1; while (l < r) { const s = a[l] + a[r]; if (s === target) break; if (s < target) l++; else r--; } return { '*': [l < r ? `${l} ${r}` : 'none'] }; },
    src: {
      python: `
# Sorted list: the indices of two values that add up to target.
nums = [{{nums}}]                    @@1
target = {{target}}                  @@2
left, right = 0, len(nums) - 1       @@3
while left < right:                  @@4
    s = nums[left] + nums[right]     @@5
    if s == target:                  @@6
        break                        @@7
    elif s < target:                 @@8
        left += 1                    @@9
    else:
        right -= 1                   @@10
if left < right:                     @@11
    print(left, right)               @@12
else:
    print("none")                    @@13`,
      cpp: `
// Sorted list: the indices of two values that add up to target.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                    @@1
    int target = {{target}};                               @@2
    int left = 0, right = (int)nums.size() - 1;            @@3
    while (left < right) {                                 @@4
        int s = nums[left] + nums[right];                  @@5
        if (s == target) {                                 @@6
            break;                                         @@7
        } else if (s < target) {                           @@8
            left++;                                        @@9
        } else {
            right--;                                       @@10
        }
    }
    if (left < right) {                                    @@11
        std::cout << left << " " << right << "\\n";         @@12
    } else {
        std::cout << "none\\n";                             @@13
    }
    return 0;
}`,
      javascript: `
// Sorted list: the indices of two values that add up to target.
const nums = [{{nums}}];                         @@1
const target = {{target}};                       @@2
let left = 0, right = nums.length - 1;           @@3
while (left < right) {                           @@4
  const s = nums[left] + nums[right];            @@5
  if (s === target) {                            @@6
    break;                                       @@7
  } else if (s < target) {                       @@8
    left++;                                      @@9
  } else {
    right--;                                     @@10
  }
}
if (left < right) {                              @@11
  console.log(left, right);                      @@12
} else {
  console.log("none");                           @@13
}`,
      java: `
// Sorted list: the indices of two values that add up to target.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                               @@1
        int target = {{target}};                               @@2
        int left = 0, right = nums.length - 1;                 @@3
        while (left < right) {                                 @@4
            int s = nums[left] + nums[right];                  @@5
            if (s == target) {                                 @@6
                break;                                         @@7
            } else if (s < target) {                           @@8
                left++;                                        @@9
            } else {
                right--;                                       @@10
            }
        }
        if (left < right) {                                    @@11
            System.out.println(left + " " + right);            @@12
        } else {
            System.out.println("none");                        @@13
        }
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), T = t.args.target, n = a.length; let l = 0, r = n - 1, found = false;
      const draw = (hit) => t.show('nums', { kind: 'array', values: a, ptrs: { left: l, right: r }, marks: { ...marks(n, (k) => (k < l || k > r ? 'skip' : null)), ...(hit ? { [l]: 'found', [r]: 'found' } : l < r ? { [l]: 'cur', [r]: 'cur' } : {}) }, ranges: l < r ? [{ from: l, to: r, label: 'still possible' }] : [] });
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'The list is sorted: that is what makes the pointers work. Moving right makes a value bigger, moving left smaller.');
      t.set('target', T); t.step(2, `Looking for two values that add up to ${T}.`);
      t.set('left', l); t.set('right', r); draw(); t.step(3, 'One pointer at each end: the smallest and the largest value.');
      while (true) {
        const go = t.cond(`left < right  →  ${l} < ${r}`, l < r); draw(); t.step(4, go ? 'The pointers have not met: pairs are still possible.' : 'The pointers met: every pair has been ruled out.');
        if (!go) break;
        const s = a[l] + a[r]; t.set('s', s); t.step(5, `${a[l]} + ${a[r]} = ${s}.`);
        const eq = t.cond(`s == target  →  ${s} == ${T}`, s === T); t.step(6, eq ? 'Exactly the target.' : `${s} is not ${T}.`);
        if (eq) { found = true; draw(true); t.step(7, 'break: the pair is found.'); break; }
        const lo = t.cond(`s < target  →  ${s} < ${T}`, s < T); t.step(8, lo ? `Too small. ${a[l]} with the largest value left is still too small, so ${a[l]} pairs with nothing: drop it.` : `Too big. ${a[r]} with the smallest value left is already too big, so ${a[r]} pairs with nothing: drop it.`);
        if (lo) { l++; t.set('left', l); draw(); t.step(9, `left moves right to index ${l}: one value ruled out with one comparison.`); }
        else { r--; t.set('right', r); draw(); t.step(10, `right moves left to index ${r}: one value ruled out with one comparison.`); }
      }
      const ok = t.cond(`left < right  →  ${l} < ${r}`, l < r); t.step(11, ok ? 'The loop stopped on a match.' : 'The loop stopped because the pointers met.');
      if (ok) { t.print(`${l} ${r}`); t.step(12, `Indices ${l} and ${r}: ${a[l]} + ${a[r]} = ${T}. Each step discarded one value, so at most n − 1 steps.`); }
      else { t.print('none'); t.step(13, `No two values add up to ${T}; found out in ${n - 1} steps instead of ${n * (n - 1) / 2} pair checks.`); }
      void found;
    },
  },
  {
    id: 'remove_duplicates', name: 'Two pointers: read and write', chapter: '8 · Two pointers',
    what: 'Both pointers move forward: read scans every value, write marks where the next value to keep goes (in place, no second list).',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { done: 'kept (the answer)', cur: 'read', sel: 'just written' },
    inputs: [{ label: '[1, 1, 2, 2, 2, 3, 4, 4]', args: { nums: '1, 1, 2, 2, 2, 3, 4, 4' } }, { label: '[0, 0, 1, 1, 1, 2, 3, 3]', args: { nums: '0, 0, 1, 1, 1, 2, 3, 3' } }],
    expect: ({ nums }) => ({ '*': [String(new Set(parse(nums)).size)] }),
    src: {
      python: `
# Remove duplicates from a sorted list in place; keep the first k values.
nums = [{{nums}}]                          @@1
write = 1                                  @@2
for read in range(1, len(nums)):           @@3
    if nums[read] != nums[write - 1]:      @@4
        nums[write] = nums[read]           @@5
        write += 1                         @@6
print(write)                               @@7`,
      cpp: `
// Remove duplicates from a sorted list in place; keep the first k values.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                         @@1
    int write = 1;                                              @@2
    for (int read = 1; read < (int)nums.size(); read++) {       @@3
        if (nums[read] != nums[write - 1]) {                    @@4
            nums[write] = nums[read];                           @@5
            write++;                                            @@6
        }
    }
    std::cout << write << "\\n";                                 @@7
    return 0;
}`,
      javascript: `
// Remove duplicates from a sorted list in place; keep the first k values.
const nums = [{{nums}}];                               @@1
let write = 1;                                         @@2
for (let read = 1; read < nums.length; read++) {       @@3
  if (nums[read] !== nums[write - 1]) {                @@4
    nums[write] = nums[read];                          @@5
    write++;                                           @@6
  }
}
console.log(write);                                    @@7`,
      java: `
// Remove duplicates from a sorted list in place; keep the first k values.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                    @@1
        int write = 1;                                              @@2
        for (int read = 1; read < nums.length; read++) {            @@3
            if (nums[read] != nums[write - 1]) {                    @@4
                nums[write] = nums[read];                           @@5
                write++;                                            @@6
            }
        }
        System.out.println(write);                                  @@7
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length; let w = 1;
      const draw = (r, extra = {}) => t.show('nums', { kind: 'array', values: a, ptrs: { write: w, ...(r !== null && r < n ? { read: r } : {}) }, marks: { ...marks(n, (k) => (k < w ? 'done' : null)), ...(r !== null && r < n ? { [r]: 'cur' } : {}), ...extra }, ranges: [{ from: 0, to: w - 1, state: 'done', label: `kept: ${w}` }] });
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'Sorted, so equal values sit next to each other. The aim: the distinct values at the front, without a second list.');
      t.set('write', 1); draw(null); t.step(2, 'The first value is always kept. write = 1 is where the next kept value will go.');
      for (let r = 1; ; r++) {
        const go = forRange(t, 'read', r, 1, n, 'len(nums)'); draw(go ? r : null); t.step(3, go ? `read looks at index ${r}.` : 'read has scanned everything.');
        if (!go) break;
        const nw = t.cond(`nums[read] != nums[write - 1]  →  ${a[r]} != ${a[w - 1]}`, a[r] !== a[w - 1]); t.step(4, nw ? `${a[r]} differs from the last kept value ${a[w - 1]}: keep it.` : `${a[r]} repeats the last kept value: skip it, write stays.`);
        if (nw) { a[w] = a[r]; t.set('nums', a, LIST); t.focus('nums', w); draw(r, { [w]: 'sel' }); t.step(5, `Copy ${a[r]} to index ${w}.`); w++; t.set('write', w); draw(r); t.step(6, `write = ${w}.`); }
      }
      t.print(String(w)); t.step(7, `${w} distinct values, now in nums[0..${w - 1}]. What lies after them no longer matters. One pass, no extra memory.`);
    },
  },
  {
    id: 'merge_sorted', name: 'Two pointers: two lists', chapter: '8 · Two pointers',
    what: 'One pointer in each sorted list; the smaller value goes out first and its pointer moves on: a merge in one pass.',
    complexity: { time: 'O(n + m)', space: 'O(n + m)' },
    legend: { done: 'already merged', cur: 'compared' },
    inputs: [{ label: '[1, 4, 7, 10] and [2, 3, 8]', args: { a: '1, 4, 7, 10', b: '2, 3, 8' } }],
    expect: ({ a, b }) => ({ '*': [[...parse(a), ...parse(b)].sort((x, y) => x - y).join(' ')] }),
    src: {
      python: `
# Merge two sorted lists into one sorted list.
a = [{{a}}]                              @@1
b = [{{b}}]                              @@2
out = []                                 @@3
i, j = 0, 0                              @@4
while i < len(a) and j < len(b):         @@5
    if a[i] <= b[j]:                     @@6
        out.append(a[i])                 @@7
        i += 1                           @@8
    else:
        out.append(b[j])                 @@9
        j += 1                           @@10
while i < len(a):                        @@11
    out.append(a[i])                     @@12
    i += 1                               @@13
while j < len(b):                        @@14
    out.append(b[j])                     @@15
    j += 1                               @@16
print(" ".join(map(str, out)))           @@17`,
      cpp: `
// Merge two sorted lists into one sorted list.
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a = {{{a}}};                                  @@1
    std::vector<int> b = {{{b}}};                                  @@2
    std::vector<int> out;                                          @@3
    size_t i = 0, j = 0;                                           @@4
    while (i < a.size() && j < b.size()) {                         @@5
        if (a[i] <= b[j]) {                                        @@6
            out.push_back(a[i]);                                   @@7
            i++;                                                   @@8
        } else {
            out.push_back(b[j]);                                   @@9
            j++;                                                   @@10
        }
    }
    while (i < a.size()) {                                         @@11
        out.push_back(a[i]);                                       @@12
        i++;                                                       @@13
    }
    while (j < b.size()) {                                         @@14
        out.push_back(b[j]);                                       @@15
        j++;                                                       @@16
    }
    for (size_t k = 0; k < out.size(); k++) std::cout << (k ? " " : "") << out[k];   @@17
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Merge two sorted lists into one sorted list.
const a = [{{a}}];                              @@1
const b = [{{b}}];                              @@2
const out = [];                                 @@3
let i = 0, j = 0;                               @@4
while (i < a.length && j < b.length) {          @@5
  if (a[i] <= b[j]) {                           @@6
    out.push(a[i]);                             @@7
    i++;                                        @@8
  } else {
    out.push(b[j]);                             @@9
    j++;                                        @@10
  }
}
while (i < a.length) {                          @@11
  out.push(a[i]);                               @@12
  i++;                                          @@13
}
while (j < b.length) {                          @@14
  out.push(b[j]);                               @@15
  j++;                                          @@16
}
console.log(out.join(" "));                     @@17`,
      java: `
// Merge two sorted lists into one sorted list.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] a = {{{a}}};                                         @@1
        int[] b = {{{b}}};                                         @@2
        List<Integer> out = new ArrayList<>();                     @@3
        int i = 0, j = 0;                                          @@4
        while (i < a.length && j < b.length) {                     @@5
            if (a[i] <= b[j]) {                                    @@6
                out.add(a[i]);                                     @@7
                i++;                                               @@8
            } else {
                out.add(b[j]);                                     @@9
                j++;                                               @@10
            }
        }
        while (i < a.length) {                                     @@11
            out.add(a[i]);                                         @@12
            i++;                                                   @@13
        }
        while (j < b.length) {                                     @@14
            out.add(b[j]);                                         @@15
            j++;                                                   @@16
        }
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < out.size(); k++) sb.append(k > 0 ? " " : "").append(out.get(k));   @@17
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const A = parse(t.args.a), B = parse(t.args.b), out = []; let i = 0, j = 0;
      const OUT = L('list', 'std::vector<int>', 'Array', 'List<Integer>');
      const draw = (cmp, took) => {
        t.show('a', { kind: 'array', values: A, ptrs: { i }, marks: { ...marks(A.length, (k) => (k < i ? 'done' : null)), ...(cmp && i < A.length ? { [i]: 'cur' } : {}) } });
        t.show('b', { kind: 'array', values: B, ptrs: { j }, marks: { ...marks(B.length, (k) => (k < j ? 'done' : null)), ...(cmp && j < B.length ? { [j]: 'cur' } : {}) }, beside: true });
        t.show('out', { kind: 'array', values: out, marks: took ? { [out.length - 1]: 'found' } : {} });
      };
      t.set('a', A, LIST); t.step(1, 'Two lists, each already sorted.');
      t.set('b', B, LIST); t.step(2, 'The smallest value of all is the first of a or the first of b: nothing else can come first.');
      t.set('out', [], OUT); draw(); t.step(3, 'The merged list starts empty.');
      t.set('i', 0); t.set('j', 0); draw(); t.step(4, 'i points into a, j into b: the smallest value not yet merged in each list.');
      const sync = () => t.set('out', out, OUT);
      while (true) {
        const go = t.cond(`i < len(a) and j < len(b)  →  ${i < A.length} and ${j < B.length}`, i < A.length && j < B.length); draw(go); t.step(5, go ? 'Both lists still have values: compare the two fronts.' : `${i < A.length ? 'b' : 'a'} is used up; what is left of the other list is already sorted and larger.`);
        if (!go) break;
        const le = t.cond(`a[i] <= b[j]  →  ${A[i]} <= ${B[j]}`, A[i] <= B[j]); t.step(6, le ? `${A[i]} is the smaller front.` : `${B[j]} is the smaller front.`);
        if (le) { out.push(A[i]); sync(); draw(false, true); t.step(7, `${A[i]} goes out.`); i++; t.set('i', i); draw(); t.step(8, 'i moves on.'); }
        else { out.push(B[j]); sync(); draw(false, true); t.step(9, `${B[j]} goes out.`); j++; t.set('j', j); draw(); t.step(10, 'j moves on.'); }
      }
      for (;;) { const go = t.cond(`i < len(a)  →  ${i} < ${A.length}`, i < A.length); t.step(11, go ? 'Copy the rest of a.' : 'Nothing left in a.'); if (!go) break; out.push(A[i]); sync(); draw(false, true); t.step(12, `${A[i]} goes out.`); i++; t.set('i', i); draw(); t.step(13, 'i moves on.'); }
      for (;;) { const go = t.cond(`j < len(b)  →  ${j} < ${B.length}`, j < B.length); t.step(14, go ? 'Copy the rest of b.' : 'Nothing left in b.'); if (!go) break; out.push(B[j]); sync(); draw(false, true); t.step(15, `${B[j]} goes out.`); j++; t.set('j', j); draw(); t.step(16, 'j moves on.'); }
      draw(); t.print(out.join(' ')); t.step(17, `Every value was looked at once: ${A.length} + ${B.length} steps. This merge is the heart of merge sort.`);
    },
  },
  {
    id: 'window_fixed', name: 'Sliding window: fixed size', chapter: '9 · Sliding window',
    what: 'The best sum of k neighbours: slide the window one place, add the value that enters, subtract the one that leaves.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { sel: 'enters the window', skip: 'leaves the window' },
    inputs: [{ label: '[2, 1, 5, 1, 3, 2], k = 3', args: { nums: '2, 1, 5, 1, 3, 2', k: 3 } }, { label: '[4, -1, 2, 7, -3, 5, 1, -2], k = 2', args: { nums: '4, -1, 2, 7, -3, 5, 1, -2', k: 2 } }],
    expect: ({ nums, k }) => { const a = parse(nums); let b = -Infinity; for (let i = 0; i + k <= a.length; i++) b = Math.max(b, a.slice(i, i + k).reduce((s, x) => s + x, 0)); return { '*': [String(b)] }; },
    src: {
      python: `
# The largest sum of k values in a row (a window of fixed size).
nums = [{{nums}}]                                   @@1
k = {{k}}                                           @@2
total = sum(nums[:k])                               @@3
best = total                                        @@4
for right in range(k, len(nums)):                   @@5
    total += nums[right] - nums[right - k]          @@6
    best = max(best, total)                         @@7
print(best)                                         @@8`,
      cpp: `
// The largest sum of k values in a row (a window of fixed size).
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                               @@1
    int k = {{k}};                                                    @@2
    int total = std::accumulate(nums.begin(), nums.begin() + k, 0);   @@3
    int best = total;                                                 @@4
    for (int right = k; right < (int)nums.size(); right++) {          @@5
        total += nums[right] - nums[right - k];                       @@6
        best = std::max(best, total);                                 @@7
    }
    std::cout << best << "\\n";                                        @@8
    return 0;
}`,
      javascript: `
// The largest sum of k values in a row (a window of fixed size).
const nums = [{{nums}}];                                       @@1
const k = {{k}};                                               @@2
let total = nums.slice(0, k).reduce((s, x) => s + x, 0);       @@3
let best = total;                                              @@4
for (let right = k; right < nums.length; right++) {            @@5
  total += nums[right] - nums[right - k];                      @@6
  best = Math.max(best, total);                                @@7
}
console.log(best);                                             @@8`,
      java: `
// The largest sum of k values in a row (a window of fixed size).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                     @@1
        int k = {{k}};                                               @@2
        int total = Arrays.stream(nums, 0, k).sum();                 @@3
        int best = total;                                            @@4
        for (int right = k; right < nums.length; right++) {          @@5
            total += nums[right] - nums[right - k];                  @@6
            best = Math.max(best, total);                            @@7
        }
        System.out.println(best);                                    @@8
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), k = t.args.k, n = a.length; let total = a.slice(0, k).reduce((s, x) => s + x, 0), best = total, bestAt = 0;
      const draw = (r, moving) => {
        const lo = r - k + 1, rg = [{ from: lo, to: r, label: `window: sum ${total}` }];
        if (bestAt !== lo) rg.unshift({ from: bestAt, to: bestAt + k - 1, state: 'done', label: `best ${best}` });
        t.show('nums', { kind: 'array', values: a, ptrs: r < n ? { left: lo, right: r } : {}, marks: moving ? { [r]: 'sel', [lo - 1]: 'skip' } : {}, ranges: rg });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, `Recomputing every window from scratch costs k additions each: about n × k. Sliding reuses the previous sum.`);
      t.set('k', k); t.step(2, `Windows of ${k} values in a row.`);
      t.set('total', total); draw(k - 1); t.step(3, `The first window, indices 0 to ${k - 1}: sum ${total}. The only full sum we ever compute.`);
      t.set('best', best); t.step(4, 'The best window so far is the only one seen.');
      for (let r = k; ; r++) {
        const go = forRange(t, 'right', r, k, n, 'len(nums)'); t.step(5, go ? `Slide: index ${r} enters, index ${r - k} leaves.` : `All ${n - k + 1} windows were checked.`);
        if (!go) break;
        total += a[r] - a[r - k]; t.set('total', total); draw(r, true); t.step(6, `total + ${a[r]} − ${a[r - k]} = ${total}: two operations, whatever k is.`);
        if (total > best) { best = total; bestAt = r - k + 1; }
        t.set('best', best); draw(r); t.step(7, best === total && bestAt === r - k + 1 ? `${total} is the new best.` : `${total} does not beat ${best}.`);
      }
      t.print(String(best)); t.step(8, `The best ${k} in a row add up to ${best}, found in one pass: O(n) instead of O(n·k).`);
    },
  },
  {
    id: 'window_longest', name: 'Sliding window: longest', chapter: '9 · Sliding window',
    what: 'The longest stretch of a word with no repeated letter: grow the window on the right, jump its left edge past a repeat.',
    complexity: { time: 'O(n)', space: 'O(alphabet)' },
    legend: { bad: 'a repeat', sel: 'enters' },
    inputs: [{ label: '"abcabcbb"', args: { s: 'abcabcbb' } }, { label: '"pwwkew"', args: { s: 'pwwkew' } }],
    expect: ({ s }) => { let b = 0; for (let i = 0; i < s.length; i++) for (let j = i; j < s.length; j++) if (new Set(s.slice(i, j + 1)).size === j - i + 1) b = Math.max(b, j - i + 1); return { '*': [String(b)] }; },
    src: {
      python: `
# The longest stretch of a word with no repeated letter (a window that grows and shrinks).
s = "{{s}}"                                     @@1
last = {}                                       @@2
left = 0                                        @@3
best = 0                                        @@4
for right in range(len(s)):                     @@5
    ch = s[right]                               @@6
    if ch in last and last[ch] >= left:         @@7
        left = last[ch] + 1                     @@8
    last[ch] = right                            @@9
    best = max(best, right - left + 1)          @@10
print(best)                                     @@11`,
      cpp: `
// The longest stretch of a word with no repeated letter (a window that grows and shrinks).
#include <algorithm>
#include <iostream>
#include <string>
#include <unordered_map>

int main() {
    std::string s = "{{s}}";                                    @@1
    std::unordered_map<char, int> last;                         @@2
    int left = 0;                                               @@3
    int best = 0;                                               @@4
    for (int right = 0; right < (int)s.size(); right++) {       @@5
        char ch = s[right];                                     @@6
        if (last.count(ch) && last[ch] >= left) {               @@7
            left = last[ch] + 1;                                @@8
        }
        last[ch] = right;                                       @@9
        best = std::max(best, right - left + 1);                @@10
    }
    std::cout << best << "\\n";                                  @@11
    return 0;
}`,
      javascript: `
// The longest stretch of a word with no repeated letter (a window that grows and shrinks).
const s = "{{s}}";                                       @@1
const last = new Map();                                  @@2
let left = 0;                                            @@3
let best = 0;                                            @@4
for (let right = 0; right < s.length; right++) {         @@5
  const ch = s[right];                                   @@6
  if (last.has(ch) && last.get(ch) >= left) {            @@7
    left = last.get(ch) + 1;                             @@8
  }
  last.set(ch, right);                                   @@9
  best = Math.max(best, right - left + 1);               @@10
}
console.log(best);                                       @@11`,
      java: `
// The longest stretch of a word with no repeated letter (a window that grows and shrinks).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        String s = "{{s}}";                                             @@1
        Map<Character, Integer> last = new HashMap<>();                 @@2
        int left = 0;                                                   @@3
        int best = 0;                                                   @@4
        for (int right = 0; right < s.length(); right++) {              @@5
            char ch = s.charAt(right);                                  @@6
            if (last.containsKey(ch) && last.get(ch) >= left) {         @@7
                left = last.get(ch) + 1;                                @@8
            }
            last.put(ch, right);                                        @@9
            best = Math.max(best, right - left + 1);                    @@10
        }
        System.out.println(best);                                       @@11
    }
}`,
    },
    run(t) {
      const s = t.args.s, n = s.length, last = []; let left = 0, best = 0, bestAt = [0, -1];
      const MAP = L('dict', 'std::unordered_map<char, int>', 'Map', 'Map<Character, Integer>');
      const draw = (r, { mapMark, ...ex } = {}) => {
        const rg = r === null ? [] : [{ from: left, to: r, label: `window ${r - left + 1}` }];
        if (bestAt[1] >= 0 && (bestAt[0] !== left || bestAt[1] !== r)) rg.unshift({ from: bestAt[0], to: bestAt[1], state: 'done', label: `best ${best}` });
        t.show('s', { kind: 'array', label: 's', values: [...s], ptrs: r === null ? {} : { left, right: r }, marks: { ...marks(n, (k) => (r !== null && k < left ? 'skip' : null)), ...ex }, ranges: rg });
        t.show('last', { kind: 'map', label: 'last: letter → index', k: 'letter', v: 'index', entries: last.map((e) => [...e]), marks: mapMark || {}, beside: true });
      };
      t.set('s', s, STR); t.step(1, `A word of ${n} letters.`);
      t.set('last', { map: [] }, MAP); draw(null); t.step(2, 'last remembers where each letter was seen most recently.');
      t.set('left', 0); t.step(3, 'The window is s[left..right]: it never contains the same letter twice.');
      t.set('best', 0); t.step(4, 'The longest window so far.');
      for (let r = 0; ; r++) {
        const go = forRange(t, 'right', r, 0, n, 'len(s)'); draw(go ? r : null); t.step(5, go ? `The window grows to the right: index ${r}.` : 'right has reached the end.');
        if (!go) break;
        const ch = s[r]; t.set('ch', ch, CHAR); t.focus('s', r); draw(r, { [r]: 'sel' }); t.step(6, `The new letter is '${ch}'.`);
        const e = last.find((x) => x[0] === ch), rep = !!e && e[1] >= left;
        t.cond(`'${ch}' seen inside the window  →  ${rep}`, rep); draw(r, rep ? { [e[1]]: 'bad', [r]: 'bad', mapMark: { [ch]: 'bad' } } : { [r]: 'sel' }); t.step(7, rep ? `'${ch}' is already in the window, at index ${e[1]}: two copies are not allowed.` : e ? `'${ch}' was seen at index ${e[1]}, but that is left of the window: no clash.` : `'${ch}' has not been seen: no clash.`);
        if (rep) { left = e[1] + 1; t.set('left', left); draw(r, { [r]: 'sel' }); t.step(8, `Jump left straight past the old '${ch}', to ${left}. No need to move it one step at a time.`); }
        if (e) e[1] = r; else last.push([ch, r]);
        t.set('last', { map: last.map((x) => [...x]) }, MAP); draw(r, { mapMark: { [ch]: 'cur' } }); t.step(9, `Remember: '${ch}' was last seen at ${r}.`);
        if (r - left + 1 > best) { best = r - left + 1; bestAt = [left, r]; }
        t.set('best', best); draw(r); t.step(10, `The window has ${r - left + 1} letters; best = ${best}.`);
      }
      t.print(String(best)); t.step(11, `${best}. Each index enters the window once and left only moves forward, so the whole scan is O(n).`);
    },
  },
  {
    id: 'window_shortest', name: 'Sliding window: shortest', chapter: '9 · Sliding window',
    what: 'The shortest run whose sum reaches a target: grow until it is enough, then shrink from the left while it still is.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { sel: 'enters', skip: 'left behind' },
    inputs: [{ label: '[2, 3, 1, 2, 4, 3], target 7', args: { nums: '2, 3, 1, 2, 4, 3', target: 7 } }, { label: '[1, 4, 4], target 4', args: { nums: '1, 4, 4', target: 4 } }],
    expect: ({ nums, target }) => { const a = parse(nums); let b = 0; for (let i = 0; i < a.length; i++) { let s = 0; for (let j = i; j < a.length; j++) { s += a[j]; if (s >= target) { if (!b || j - i + 1 < b) b = j - i + 1; break; } } } return { '*': [String(b)] }; },
    src: {
      python: `
# The shortest run of values whose sum reaches target.
nums = [{{nums}}]                              @@1
target = {{target}}                            @@2
left = 0                                       @@3
total = 0                                      @@4
best = len(nums) + 1                           @@5
for right in range(len(nums)):                 @@6
    total += nums[right]                       @@7
    while total >= target:                     @@8
        best = min(best, right - left + 1)     @@9
        total -= nums[left]                    @@10
        left += 1                              @@11
print(best if best <= len(nums) else 0)        @@12`,
      cpp: `
// The shortest run of values whose sum reaches target.
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                                  @@1
    int target = {{target}};                                             @@2
    int left = 0;                                                        @@3
    int total = 0;                                                       @@4
    int best = (int)nums.size() + 1;                                     @@5
    for (int right = 0; right < (int)nums.size(); right++) {             @@6
        total += nums[right];                                            @@7
        while (total >= target) {                                        @@8
            best = std::min(best, right - left + 1);                     @@9
            total -= nums[left];                                         @@10
            left++;                                                      @@11
        }
    }
    std::cout << (best <= (int)nums.size() ? best : 0) << "\\n";          @@12
    return 0;
}`,
      javascript: `
// The shortest run of values whose sum reaches target.
const nums = [{{nums}}];                                     @@1
const target = {{target}};                                   @@2
let left = 0;                                                @@3
let total = 0;                                               @@4
let best = nums.length + 1;                                  @@5
for (let right = 0; right < nums.length; right++) {          @@6
  total += nums[right];                                      @@7
  while (total >= target) {                                  @@8
    best = Math.min(best, right - left + 1);                 @@9
    total -= nums[left];                                     @@10
    left++;                                                  @@11
  }
}
console.log(best <= nums.length ? best : 0);                 @@12`,
      java: `
// The shortest run of values whose sum reaches target.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                       @@1
        int target = {{target}};                                       @@2
        int left = 0;                                                  @@3
        int total = 0;                                                 @@4
        int best = nums.length + 1;                                    @@5
        for (int right = 0; right < nums.length; right++) {            @@6
            total += nums[right];                                      @@7
            while (total >= target) {                                  @@8
                best = Math.min(best, right - left + 1);               @@9
                total -= nums[left];                                   @@10
                left++;                                                @@11
            }
        }
        System.out.println(best <= nums.length ? best : 0);            @@12
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), T = t.args.target, n = a.length; let left = 0, total = 0, best = n + 1, bestAt = null;
      const draw = (r, ex = {}) => {
        const rg = r !== null && left <= r ? [{ from: left, to: r, state: total >= T ? 'found' : 'win', label: `sum ${total}` }] : [];
        if (bestAt && (bestAt[0] !== left || bestAt[1] !== r)) rg.unshift({ from: bestAt[0], to: bestAt[1], state: 'done', label: `best ${best}` });
        t.show('nums', { kind: 'array', values: a, ptrs: r === null ? {} : { left, right: r }, marks: { ...marks(n, (k) => (r !== null && k < left ? 'skip' : null)), ...ex }, ranges: rg, note: `target ${T}` });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'All values are positive: adding one makes the sum bigger, removing one smaller. That is what lets the window shrink safely.');
      t.set('target', T); t.step(2, `The sum must reach ${T}.`);
      t.set('left', 0); t.step(3, 'The left edge of the window.');
      t.set('total', 0); t.step(4, 'The sum of the window.');
      t.set('best', n + 1); draw(null); t.step(5, `${n + 1} stands for "not found yet": no window can be that long.`);
      for (let r = 0; ; r++) {
        const go = forRange(t, 'right', r, 0, n, 'len(nums)'); draw(go ? r : null); t.step(6, go ? `Grow: index ${r} enters.` : 'right has reached the end.');
        if (!go) break;
        total += a[r]; t.set('total', total); draw(r, { [r]: 'sel' }); t.step(7, `total = ${total}.`);
        for (;;) {
          const enough = t.cond(`total >= target  →  ${total} >= ${T}`, total >= T); draw(r); t.step(8, enough ? 'Enough: record it, then try a shorter window.' : 'Not enough yet: keep growing.');
          if (!enough) break;
          if (r - left + 1 < best) { best = r - left + 1; bestAt = [left, r]; }
          t.set('best', best); draw(r); t.step(9, `This window has ${r - left + 1} values; best = ${best}.`);
          total -= a[left]; t.set('total', total); draw(r, { [left]: 'skip' }); t.step(10, `Shrink: ${a[left]} leaves, total = ${total}.`);
          left++; t.set('left', left); draw(r); t.step(11, `left = ${left}.`);
        }
      }
      const ans = best <= n ? best : 0; t.print(String(ans)); t.step(12, ans ? `The shortest run has ${ans} value${ans > 1 ? 's' : ''}. Both edges only move forward: at most 2n moves.` : 'No run reaches the target: print 0.');
    },
  },
];
