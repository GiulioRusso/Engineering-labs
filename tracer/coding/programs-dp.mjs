// Coding programs, part 8: dynamic programming (1D and 2D tables) and number theory.
import { L, forRange, nums as parse } from './tracer.mjs';

const LIST = L('list', 'std::vector<int>', 'Array', 'int[]');
const GRID = L('list', 'std::vector<std::vector<int>>', 'Array', 'int[][]');
const STR = L('str', 'std::string', 'string', 'String');

export default [
  {
    id: 'climb_stairs', name: 'Dynamic programming: climbing stairs', chapter: '23 · Dynamic programming',
    what: 'Ways to climb n steps taking 1 or 2 at a time: each answer is built from the two before it, stored in a table instead of recomputed.',
    complexity: { time: 'O(n)', space: 'O(n), or O(1) keeping two numbers' },
    legend: { cur: 'being filled', sel: 'read from the table', done: 'filled' },
    inputs: [{ label: 'n = 5', args: { n: 5 } }, { label: 'n = 8', args: { n: 8 } }],
    expect: ({ n }) => { const f = [1, 1]; for (let i = 2; i <= n; i++) f[i] = f[i - 1] + f[i - 2]; return { '*': [String(f[n])] }; },
    src: {
      python: `
# In how many ways can you climb n steps, 1 or 2 at a time?
n = {{n}}                                  @@1
dp = [0] * (n + 1)                         @@2
dp[0], dp[1] = 1, 1                        @@3
for i in range(2, n + 1):                  @@4
    dp[i] = dp[i - 1] + dp[i - 2]          @@5
print(dp[n])                               @@6`,
      cpp: `
// In how many ways can you climb n steps, 1 or 2 at a time?
#include <iostream>
#include <vector>

int main() {
    int n = {{n}};                             @@1
    std::vector<long long> dp(n + 1, 0);       @@2
    dp[0] = 1; dp[1] = 1;                      @@3
    for (int i = 2; i <= n; i++) {             @@4
        dp[i] = dp[i - 1] + dp[i - 2];         @@5
    }
    std::cout << dp[n] << "\\n";                @@6
    return 0;
}`,
      javascript: `
// In how many ways can you climb n steps, 1 or 2 at a time?
const n = {{n}};                             @@1
const dp = new Array(n + 1).fill(0);         @@2
dp[0] = 1; dp[1] = 1;                        @@3
for (let i = 2; i <= n; i++) {               @@4
  dp[i] = dp[i - 1] + dp[i - 2];             @@5
}
console.log(dp[n]);                          @@6`,
      java: `
// In how many ways can you climb n steps, 1 or 2 at a time?
public class Main {
    public static void main(String[] args) {
        int n = {{n}};                             @@1
        long[] dp = new long[n + 1];               @@2
        dp[0] = 1; dp[1] = 1;                      @@3
        for (int i = 2; i <= n; i++) {             @@4
            dp[i] = dp[i - 1] + dp[i - 2];         @@5
        }
        System.out.println(dp[n]);                 @@6
    }
}`,
    },
    run(t) {
      const n = t.args.n, dp = Array(n + 1).fill(0), DT = L('list', 'std::vector<long long>', 'Array', 'long[]');
      const draw = (i = null, filled = -1) => t.show('dp', { kind: 'array', label: 'dp[i]: ways to reach step i', values: dp,
        marks: { ...Object.fromEntries(dp.map((_, k) => [k, k <= filled ? 'done' : null]).filter((e) => e[1])), ...(i !== null && i <= n ? { [i - 1]: 'sel', [i - 2]: 'sel', [i]: 'cur' } : {}) },
        ptrs: i !== null && i <= n ? { i, 'i-1': i - 1, 'i-2': i - 2 } : {} });
      t.set('n', n); t.show('dp', { kind: 'array', label: 'dp[i]: ways to reach step i', values: [] }); t.step(1, `${n} steps. Plain recursion, ways(n) = ways(n − 1) + ways(n − 2), recomputes the same values again and again: about 1.6ⁿ calls.`);
      t.set('dp', dp, DT); draw(); t.step(2, 'A table with one slot per step: each subproblem is solved once and remembered.');
      dp[0] = 1; dp[1] = 1; t.set('dp', dp, DT); draw(null, 1); t.step(3, 'Base cases: one way to stand at the bottom (do nothing), one way to reach step 1.');
      for (let i = 2; ; i++) {
        const go = forRange(t, 'i', i, 2, n + 1, 'n + 1'); draw(go ? i : null, i - 1); t.step(4, go ? `Step ${i}: the last move was either 1 step (from ${i - 1}) or 2 steps (from ${i - 2}).` : 'The table is full.');
        if (!go) break;
        dp[i] = dp[i - 1] + dp[i - 2]; t.set('dp', dp, DT); draw(i, i); t.step(5, `dp[${i}] = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}: both answers are already in the table.`);
      }
      t.print(String(dp[n])); t.step(6, `${dp[n]} ways, in O(n) time instead of exponential. These are the Fibonacci numbers.`);
    },
  },
  {
    id: 'coin_change', name: 'Dynamic programming: fewest coins', chapter: '23 · Dynamic programming',
    what: 'The fewest coins that add up to an amount: the best for every smaller amount is computed first, then each coin is tried as the last one.',
    complexity: { time: 'O(amount · coins)', space: 'O(amount)' },
    legend: { cur: 'amount being solved', sel: 'smaller amount read', found: 'last coin tried' },
    inputs: [{ label: 'coins 1, 3, 4 · amount 6', args: { coins: '1, 3, 4', amount: 6 } }],
    expect: () => ({ '*': ['2'] }),
    src: {
      python: `
# The fewest coins that make up an amount (each coin usable many times).
coins = [{{coins}}]                                  @@1
amount = {{amount}}                                  @@2
INF = amount + 1                                     @@3
dp = [INF] * (amount + 1)                            @@4
dp[0] = 0                                            @@5
for a in range(1, amount + 1):                       @@6
    for c in coins:                                  @@7
        if c <= a and dp[a - c] + 1 < dp[a]:         @@8
            dp[a] = dp[a - c] + 1                    @@9
print(dp[amount] if dp[amount] <= amount else -1)    @@10`,
      cpp: `
// The fewest coins that make up an amount (each coin usable many times).
#include <iostream>
#include <vector>

int main() {
    std::vector<int> coins = {{{coins}}};                       @@1
    int amount = {{amount}};                                    @@2
    int INF = amount + 1;                                       @@3
    std::vector<int> dp(amount + 1, INF);                       @@4
    dp[0] = 0;                                                  @@5
    for (int a = 1; a <= amount; a++) {                         @@6
        for (int c : coins) {                                   @@7
            if (c <= a && dp[a - c] + 1 < dp[a]) {              @@8
                dp[a] = dp[a - c] + 1;                          @@9
            }
        }
    }
    std::cout << (dp[amount] <= amount ? dp[amount] : -1) << "\\n";   @@10
    return 0;
}`,
      javascript: `
// The fewest coins that make up an amount (each coin usable many times).
const coins = [{{coins}}];                                @@1
const amount = {{amount}};                                @@2
const INF = amount + 1;                                   @@3
const dp = new Array(amount + 1).fill(INF);               @@4
dp[0] = 0;                                                @@5
for (let a = 1; a <= amount; a++) {                       @@6
  for (const c of coins) {                                @@7
    if (c <= a && dp[a - c] + 1 < dp[a]) {                @@8
      dp[a] = dp[a - c] + 1;                              @@9
    }
  }
}
console.log(dp[amount] <= amount ? dp[amount] : -1);      @@10`,
      java: `
// The fewest coins that make up an amount (each coin usable many times).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] coins = {{{coins}}};                                  @@1
        int amount = {{amount}};                                    @@2
        int INF = amount + 1;                                       @@3
        int[] dp = new int[amount + 1];
        Arrays.fill(dp, INF);                                       @@4
        dp[0] = 0;                                                  @@5
        for (int a = 1; a <= amount; a++) {                         @@6
            for (int c : coins) {                                   @@7
                if (c <= a && dp[a - c] + 1 < dp[a]) {              @@8
                    dp[a] = dp[a - c] + 1;                          @@9
                }
            }
        }
        System.out.println(dp[amount] <= amount ? dp[amount] : -1); @@10
    }
}`,
    },
    run(t) {
      const coins = parse(t.args.coins), A = t.args.amount, INF = A + 1, dp = Array(A + 1).fill(INF);
      const D = () => dp.map((d) => (d === INF ? '∞' : d));
      const draw = (a = null, c = null) => {
        const from = a !== null && c !== null && c <= a ? a - c : null;
        t.show('dp', { kind: 'array', label: 'dp[a]: fewest coins for amount a', values: D(), marks: { ...Object.fromEntries(dp.map((_, k) => [k, a !== null && k < a ? 'done' : null]).filter((e) => e[1])), ...(from !== null ? { [from]: 'sel' } : {}), ...(a !== null ? { [a]: 'cur' } : {}) },
          ptrs: { ...(a !== null ? { a } : {}), ...(from !== null ? { 'a-c': from } : {}) }, ranges: from !== null ? [{ from, to: a, state: 'win', label: `+ coin ${c}` }] : [] });
        t.show('coins', { kind: 'array', label: 'coins', values: coins, noindex: true, marks: c !== null ? { [coins.indexOf(c)]: 'found' } : {}, beside: true });
      };
      t.set('coins', coins, LIST); draw(); t.step(1, `Greedy (largest coin first) gives 4 + 1 + 1 = 3 coins for 6, but 3 + 3 uses 2. Only trying every option is safe; the table makes that cheap.`);
      t.set('amount', A); t.step(2, `Target ${A}.`);
      t.set('INF', INF); t.step(3, `${INF} coins is more than ever needed: it stands for "impossible".`);
      t.set('dp', D(), LIST); draw(); t.step(4, 'Every amount impossible so far.');
      dp[0] = 0; t.set('dp', D(), LIST); draw(); t.step(5, 'Amount 0 needs no coins.');
      for (let a = 1; ; a++) {
        const go = forRange(t, 'a', a, 1, A + 1, 'amount + 1'); draw(go ? a : null); t.step(6, go ? `Amount ${a}: every smaller amount is already solved.` : 'Every amount is solved.');
        if (!go) break;
        for (const c of coins) {
          t.set('c', c); draw(a, c); t.step(7, `Suppose the last coin is ${c}.`);
          const fits = c <= a, better = fits && dp[a - c] + 1 < dp[a];
          t.cond(fits ? `dp[${a - c}] + 1 < dp[${a}]  →  ${D()[a - c] === '∞' ? '∞' : dp[a - c] + 1} < ${D()[a]}` : `c <= a  →  ${c} <= ${a}`, better);
          t.step(8, !fits ? `${c} is larger than ${a}.` : better ? `${a - c} takes ${dp[a - c]} coin${dp[a - c] === 1 ? '' : 's'}; one more coin beats ${D()[a]}.` : `${dp[a - c] >= INF ? `${a - c} is impossible` : `${dp[a - c]} + 1 = ${dp[a - c] + 1}`}: no better than ${D()[a]}.`);
          if (better) { dp[a] = dp[a - c] + 1; t.set('dp', D(), LIST); draw(a, c); t.step(9, `dp[${a}] = ${dp[a]}.`); }
        }
      }
      t.print(String(dp[A] <= A ? dp[A] : -1)); t.step(10, `${dp[A]} coins: 6 = 3 + 3, found from dp[3] = 1. Time O(amount · coins).`);
    },
  },
  {
    id: 'knapsack01', name: 'Dynamic programming: 0/1 knapsack', chapter: '23 · Dynamic programming',
    what: 'Pick items of given weight and value to fit a capacity: row i of the table is the best using the first i items, for every capacity.',
    complexity: { time: 'O(n · W)', space: 'O(n · W)' },
    legend: { cur: 'being filled', sel: 'read: skip the item', found: 'read: take the item' },
    inputs: [{ label: '3 items, capacity 4', args: {} }],
    expect: () => ({ '*': ['35'] }),
    src: {
      python: `
# 0/1 knapsack: the most value that fits in capacity W, each item taken at most once.
w = [1, 3, 4]                                         @@1
v = [15, 20, 30]                                      @@2
W = 4                                                 @@3
n = len(w)                                            @@4
dp = [[0] * (W + 1) for _ in range(n + 1)]            @@5
for i in range(1, n + 1):                             @@6
    for c in range(W + 1):                            @@7
        dp[i][c] = dp[i - 1][c]                       @@8
        if w[i - 1] <= c:                             @@9
            dp[i][c] = max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1])   @@10
print(dp[n][W])                                       @@11`,
      cpp: `
// 0/1 knapsack: the most value that fits in capacity W, each item taken at most once.
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> w = {1, 3, 4};                                   @@1
    std::vector<int> v = {15, 20, 30};                                @@2
    int W = 4;                                                        @@3
    int n = w.size();                                                 @@4
    std::vector<std::vector<int>> dp(n + 1, std::vector<int>(W + 1, 0));   @@5
    for (int i = 1; i <= n; i++) {                                    @@6
        for (int c = 0; c <= W; c++) {                                @@7
            dp[i][c] = dp[i - 1][c];                                  @@8
            if (w[i - 1] <= c) {                                      @@9
                dp[i][c] = std::max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1]);   @@10
            }
        }
    }
    std::cout << dp[n][W] << "\\n";                                    @@11
    return 0;
}`,
      javascript: `
// 0/1 knapsack: the most value that fits in capacity W, each item taken at most once.
const w = [1, 3, 4];                                                  @@1
const v = [15, 20, 30];                                               @@2
const W = 4;                                                          @@3
const n = w.length;                                                   @@4
const dp = Array.from({ length: n + 1 }, () => new Array(W + 1).fill(0));   @@5
for (let i = 1; i <= n; i++) {                                        @@6
  for (let c = 0; c <= W; c++) {                                      @@7
    dp[i][c] = dp[i - 1][c];                                          @@8
    if (w[i - 1] <= c) {                                              @@9
      dp[i][c] = Math.max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1]);   @@10
    }
  }
}
console.log(dp[n][W]);                                                @@11`,
      java: `
// 0/1 knapsack: the most value that fits in capacity W, each item taken at most once.
public class Main {
    public static void main(String[] args) {
        int[] w = {1, 3, 4};                                              @@1
        int[] v = {15, 20, 30};                                           @@2
        int W = 4;                                                        @@3
        int n = w.length;                                                 @@4
        int[][] dp = new int[n + 1][W + 1];                               @@5
        for (int i = 1; i <= n; i++) {                                    @@6
            for (int c = 0; c <= W; c++) {                                @@7
                dp[i][c] = dp[i - 1][c];                                  @@8
                if (w[i - 1] <= c) {                                      @@9
                    dp[i][c] = Math.max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1]);   @@10
                }
            }
        }
        System.out.println(dp[n][W]);                                     @@11
    }
}`,
    },
    run(t) {
      const w = [1, 3, 4], v = [15, 20, 30], W = 4, n = 3, dp = Array.from({ length: n + 1 }, () => Array(W + 1).fill(0));
      const ROWS = ['no items', ...w.map((x, k) => `+ item ${k + 1} (w ${x}, v ${v[k]})`)];
      const draw = (i = null, c = null, take = false) => {
        const mk = {};
        for (let r = 0; r <= n; r++) for (let k = 0; k <= W; k++) if (i !== null && (r < i || (r === i && k < c))) mk[`${r},${k}`] = 'done';
        if (i !== null && c !== null) { mk[`${i - 1},${c}`] = 'sel'; if (take) mk[`${i - 1},${c - w[i - 1]}`] = 'found'; mk[`${i},${c}`] = 'cur'; }
        t.show('dp', { kind: 'grid', label: 'dp[i][c]: best value using the first i items with capacity c', values: dp, rows: ROWS, cols: [0, 1, 2, 3, 4].map((k) => `c ${k}`), cw: 46, marks: mk, ptrs: i !== null && c !== null ? { 'i,c': [i, c] } : {} });
      };
      t.set('w', w, LIST); t.step(1, 'Item weights.');
      t.set('v', v, LIST); t.step(2, 'Item values.');
      t.set('W', W); t.step(3, 'Capacity 4. Taking the most valuable item first (30, weight 4) leaves no room: 30. Items 1 and 2 give 35.');
      t.set('n', n); t.step(4, 'Three items: 2³ subsets to try by brute force; the table needs (n + 1) · (W + 1) cells.');
      t.set('dp', dp, GRID); draw(); t.step(5, 'Row 0 (no items) is all 0: nothing to take.');
      for (let i = 1; ; i++) {
        const go = forRange(t, 'i', i, 1, n + 1, 'n + 1'); draw(go ? i : null, go ? 0 : null); t.step(6, go ? `Row ${i}: may item ${i} (weight ${w[i - 1]}, value ${v[i - 1]}) be added?` : 'The table is full.');
        if (!go) break;
        for (let c = 0; ; c++) {
          const g = forRange(t, 'c', c, 0, W + 1, 'W + 1'); if (!g) { draw(i, W); t.step(7, `Row ${i} done.`); break; }
          draw(i, c); t.step(7, `Capacity ${c}.`);
          dp[i][c] = dp[i - 1][c]; t.set('dp', dp, GRID); draw(i, c); t.step(8, `Skip item ${i}: as good as the row above, ${dp[i][c]}.`);
          const fits = t.cond(`w[${i - 1}] <= c  →  ${w[i - 1]} <= ${c}`, w[i - 1] <= c); t.step(9, fits ? `Item ${i} fits.` : `Item ${i} (weight ${w[i - 1]}) does not fit in ${c}.`);
          if (fits) {
            const keep = dp[i][c], take = dp[i - 1][c - w[i - 1]] + v[i - 1]; dp[i][c] = Math.max(keep, take); t.set('dp', dp, GRID); draw(i, c, true);
            t.step(10, `Take it: ${v[i - 1]} plus the best of the first ${i - 1} items in the remaining ${c - w[i - 1]}: ${dp[i - 1][c - w[i - 1]]} + ${v[i - 1]} = ${take}. max(${keep}, ${take}) = ${dp[i][c]}.`);
          }
        }
      }
      t.print(String(dp[n][W])); t.step(11, `${dp[n][W]}: the bottom-right cell. Reading the table back up shows which items were taken (items 1 and 2).`);
    },
  },
  {
    id: 'lis_dp', name: 'Dynamic programming: longest increasing subsequence', chapter: '23 · Dynamic programming',
    what: 'dp[i] is the longest increasing run of values (not necessarily adjacent) that ends at i: extend the best one ending at a smaller value before it.',
    complexity: { time: 'O(n²), O(n log n) with binary search', space: 'O(n)' },
    legend: { cur: 'i: being solved', sel: 'j: smaller value before i', done: 'solved' },
    inputs: [{ label: '[2, 5, 1, 8, 3, 6, 9]', args: { nums: '2, 5, 1, 8, 3, 6, 9' } }],
    expect: ({ nums }) => { const a = parse(nums), d = a.map(() => 1); a.forEach((x, i) => { for (let j = 0; j < i; j++) if (a[j] < x) d[i] = Math.max(d[i], d[j] + 1); }); return { '*': [String(Math.max(...d))] }; },
    src: {
      python: `
# The length of the longest strictly increasing subsequence.
nums = [{{nums}}]                                      @@1
n = len(nums)                                          @@2
dp = [1] * n                                           @@3
for i in range(n):                                     @@4
    for j in range(i):                                 @@5
        if nums[j] < nums[i] and dp[j] + 1 > dp[i]:    @@6
            dp[i] = dp[j] + 1                          @@7
print(max(dp))                                         @@8`,
      cpp: `
// The length of the longest strictly increasing subsequence.
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                       @@1
    int n = nums.size();                                      @@2
    std::vector<int> dp(n, 1);                                @@3
    for (int i = 0; i < n; i++) {                             @@4
        for (int j = 0; j < i; j++) {                         @@5
            if (nums[j] < nums[i] && dp[j] + 1 > dp[i]) {     @@6
                dp[i] = dp[j] + 1;                            @@7
            }
        }
    }
    std::cout << *std::max_element(dp.begin(), dp.end()) << "\\n";   @@8
    return 0;
}`,
      javascript: `
// The length of the longest strictly increasing subsequence.
const nums = [{{nums}}];                                  @@1
const n = nums.length;                                    @@2
const dp = new Array(n).fill(1);                          @@3
for (let i = 0; i < n; i++) {                             @@4
  for (let j = 0; j < i; j++) {                           @@5
    if (nums[j] < nums[i] && dp[j] + 1 > dp[i]) {         @@6
      dp[i] = dp[j] + 1;                                  @@7
    }
  }
}
console.log(Math.max(...dp));                             @@8`,
      java: `
// The length of the longest strictly increasing subsequence.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                  @@1
        int n = nums.length;                                      @@2
        int[] dp = new int[n];
        Arrays.fill(dp, 1);                                       @@3
        for (int i = 0; i < n; i++) {                             @@4
            for (int j = 0; j < i; j++) {                         @@5
                if (nums[j] < nums[i] && dp[j] + 1 > dp[i]) {     @@6
                    dp[i] = dp[j] + 1;                            @@7
                }
            }
        }
        System.out.println(Arrays.stream(dp).max().getAsInt());   @@8
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, dp = Array(n).fill(1), best = Array(n).fill(-1);
      const draw = (i = null, j = null) => {
        const mk = { ...Object.fromEntries(a.map((_, k) => [k, i !== null && k < i ? 'done' : null]).filter((e) => e[1])), ...(j !== null ? { [j]: 'sel' } : {}), ...(i !== null && i < n ? { [i]: 'cur' } : {}) };
        t.show('nums', { kind: 'array', label: 'nums', values: a, marks: mk, ptrs: { ...(i !== null && i < n ? { i } : {}), ...(j !== null ? { j } : {}) } });
        t.show('dp', { kind: 'array', label: 'dp[i]: longest increasing run ending at i', values: dp, marks: mk });
      };
      t.set('nums', a, LIST); draw(); t.step(1, 'A subsequence keeps some values in their order, skipping others: 2 5 8 9 is one, increasing, of length 4.');
      t.set('n', n); t.step(2, `${n} values: 2ⁿ subsequences by brute force.`);
      t.set('dp', dp, LIST); draw(); t.step(3, 'Each value alone is an increasing run of length 1.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'n'); draw(go ? i : n); t.step(4, go ? `Best run ending at ${a[i]} (index ${i})?` : 'Every dp[i] is known.');
        if (!go) break;
        for (let j = 0; ; j++) {
          const g = forRange(t, 'j', j, 0, i, 'i'); if (!g) { draw(i); t.step(5, `dp[${i}] = ${dp[i]}.`); break; }
          draw(i, j); t.step(5, `Could ${a[i]} come after ${a[j]}?`);
          const ok = a[j] < a[i] && dp[j] + 1 > dp[i]; t.cond(`${a[j]} < ${a[i]} and ${dp[j]} + 1 > ${dp[i]}  →  ${ok}`, ok);
          t.step(6, a[j] >= a[i] ? `${a[j]} ≥ ${a[i]}: not increasing.` : ok ? `Yes: the run of ${dp[j]} ending at ${a[j]}, then ${a[i]}.` : `Yes, but ${dp[j]} + 1 does not beat ${dp[i]}.`);
          if (ok) { dp[i] = dp[j] + 1; best[i] = j; t.set('dp', dp, LIST); draw(i, j); t.step(7, `dp[${i}] = ${dp[i]}.`); }
        }
      }
      const m = Math.max(...dp); let k = dp.indexOf(m); const run = []; while (k >= 0) { run.unshift(a[k]); k = best[k]; }
      t.print(String(m)); t.step(8, `${m}: the largest dp value, for example ${run.join(' ')}. The run can end anywhere, so the answer is the max, not dp[n − 1].`);
    },
  },
  {
    id: 'lcs_dp', name: 'Dynamic programming: longest common subsequence', chapter: '23 · Dynamic programming',
    what: 'dp[i][j] is the longest common subsequence of the first i letters of a and the first j of b: a match extends the diagonal, otherwise drop a letter.',
    complexity: { time: 'O(n · m)', space: 'O(n · m)' },
    legend: { cur: 'being filled', found: 'match: diagonal + 1', sel: 'no match: best neighbour' },
    inputs: [{ label: 'ABCDE vs ACE', args: {} }],
    expect: () => ({ '*': ['3'] }),
    src: {
      python: `
# The longest common subsequence of two strings.
a, b = "ABCDE", "ACE"                                         @@1
dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]          @@2
for i in range(1, len(a) + 1):                                @@3
    for j in range(1, len(b) + 1):                            @@4
        if a[i - 1] == b[j - 1]:                              @@5
            dp[i][j] = dp[i - 1][j - 1] + 1                   @@6
        else:
            dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])        @@7
print(dp[len(a)][len(b)])                                     @@8`,
      cpp: `
// The longest common subsequence of two strings.
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::string a = "ABCDE", b = "ACE";                                       @@1
    std::vector<std::vector<int>> dp(a.size() + 1, std::vector<int>(b.size() + 1, 0));   @@2
    for (size_t i = 1; i <= a.size(); i++) {                                  @@3
        for (size_t j = 1; j <= b.size(); j++) {                              @@4
            if (a[i - 1] == b[j - 1]) {                                       @@5
                dp[i][j] = dp[i - 1][j - 1] + 1;                              @@6
            } else {
                dp[i][j] = std::max(dp[i - 1][j], dp[i][j - 1]);              @@7
            }
        }
    }
    std::cout << dp[a.size()][b.size()] << "\\n";                              @@8
    return 0;
}`,
      javascript: `
// The longest common subsequence of two strings.
const a = "ABCDE", b = "ACE";                                                     @@1
const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));   @@2
for (let i = 1; i <= a.length; i++) {                                             @@3
  for (let j = 1; j <= b.length; j++) {                                           @@4
    if (a[i - 1] === b[j - 1]) {                                                  @@5
      dp[i][j] = dp[i - 1][j - 1] + 1;                                            @@6
    } else {
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);                            @@7
    }
  }
}
console.log(dp[a.length][b.length]);                                              @@8`,
      java: `
// The longest common subsequence of two strings.
public class Main {
    public static void main(String[] args) {
        String a = "ABCDE", b = "ACE";                                        @@1
        int[][] dp = new int[a.length() + 1][b.length() + 1];                 @@2
        for (int i = 1; i <= a.length(); i++) {                               @@3
            for (int j = 1; j <= b.length(); j++) {                           @@4
                if (a.charAt(i - 1) == b.charAt(j - 1)) {                     @@5
                    dp[i][j] = dp[i - 1][j - 1] + 1;                          @@6
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);          @@7
                }
            }
        }
        System.out.println(dp[a.length()][b.length()]);                       @@8
    }
}`,
    },
    run(t) {
      const A = 'ABCDE', B = 'ACE', n = A.length, m = B.length, dp = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
      const draw = (i = null, j = null, how = null) => {
        const mk = {};
        for (let r = 0; r <= n; r++) for (let k = 0; k <= m; k++) if (i !== null && (r < i || (r === i && k < j))) mk[`${r},${k}`] = 'done';
        if (i !== null && j !== null && j <= m) {
          if (how === 'diag') mk[`${i - 1},${j - 1}`] = 'found';
          if (how === 'max') { mk[`${i - 1},${j}`] = 'sel'; mk[`${i},${j - 1}`] = 'sel'; }
          mk[`${i},${j}`] = 'cur';
        }
        t.show('dp', { kind: 'grid', label: 'dp[i][j]: LCS of a[:i] and b[:j]', values: dp, rows: ['""', ...A.split('').map((c, k) => `${k + 1}: ${c}`)], cols: ['""', ...B.split('')], cw: 40, marks: mk, ptrs: i !== null && j !== null && j <= m ? { 'i,j': [i, j] } : {} });
        t.show('a', { kind: 'array', label: 'a', values: A.split(''), marks: i !== null && i <= n ? { [i - 1]: 'cur' } : {}, cw: 34, beside: true });
        t.show('b', { kind: 'array', label: 'b', values: B.split(''), marks: j !== null && j <= m ? { [j - 1]: 'cur' } : {}, cw: 34, beside: true });
      };
      t.set('a', A, STR); t.set('b', B, STR); draw(); t.step(1, 'A common subsequence appears in both strings in the same order, gaps allowed: "ACE" is one.');
      t.set('dp', dp, GRID); draw(); t.step(2, 'Row 0 and column 0 compare with an empty string: 0.');
      for (let i = 1; ; i++) {
        const go = forRange(t, 'i', i, 1, n + 1, 'len(a) + 1'); draw(go ? i : null, go ? 1 : null); t.step(3, go ? `Row ${i}: letters of a up to '${A[i - 1]}'.` : 'The table is full.');
        if (!go) break;
        for (let j = 1; ; j++) {
          const g = forRange(t, 'j', j, 1, m + 1, 'len(b) + 1'); if (!g) { t.step(4, `Row ${i} done.`); break; }
          draw(i, j); t.step(4, `Compare a[:${i}] = "${A.slice(0, i)}" with b[:${j}] = "${B.slice(0, j)}".`);
          const eq = t.cond(`a[${i - 1}] == b[${j - 1}]  →  '${A[i - 1]}' == '${B[j - 1]}'`, A[i - 1] === B[j - 1]); t.step(5, eq ? `Both end in '${A[i - 1]}': it can close a common subsequence.` : `'${A[i - 1]}' ≠ '${B[j - 1]}': one of the two last letters is not used.`);
          if (eq) { dp[i][j] = dp[i - 1][j - 1] + 1; t.set('dp', dp, GRID); draw(i, j, 'diag'); t.step(6, `The diagonal (both strings without that letter) plus 1: ${dp[i][j]}.`); }
          else { dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]); t.set('dp', dp, GRID); draw(i, j, 'max'); t.step(7, `Drop the last letter of a (above, ${dp[i - 1][j]}) or of b (left, ${dp[i][j - 1]}): ${dp[i][j]}.`); }
        }
      }
      t.print(String(dp[n][m])); t.step(8, `${dp[n][m]}: "ACE". Walking back from the bottom-right cell along the matches spells it out. The same table underlies diff tools and edit distance.`);
    },
  },
  {
    id: 'gcd_euclid', name: 'Math: greatest common divisor', chapter: '24 · Math',
    what: 'Euclid: gcd(a, b) = gcd(b, a mod b), and gcd(a, 0) = a. The remainders shrink fast, so it takes O(log min(a, b)) rounds.',
    complexity: { time: 'O(log min(a, b))', space: 'O(1)' },
    legend: { cur: 'this round', found: 'the gcd' },
    inputs: [{ label: 'a = 48, b = 18', args: { a: 48, b: 18 } }, { label: 'a = 17, b = 5', args: { a: 17, b: 5 } }],
    expect: ({ a, b }) => { while (b) [a, b] = [b, a % b]; return { '*': [String(a)] }; },
    src: {
      python: `
# The greatest common divisor by Euclid's algorithm.
a, b = {{a}}, {{b}}                 @@1
while b != 0:                       @@2
    a, b = b, a % b                 @@3
print(a)                            @@4`,
      cpp: `
// The greatest common divisor by Euclid's algorithm.
#include <iostream>

int main() {
    int a = {{a}}, b = {{b}};                      @@1
    while (b != 0) {                               @@2
        int r = a % b; a = b; b = r;               @@3
    }
    std::cout << a << "\\n";                        @@4
    return 0;
}`,
      javascript: `
// The greatest common divisor by Euclid's algorithm.
let a = {{a}}, b = {{b}};                 @@1
while (b !== 0) {                         @@2
  [a, b] = [b, a % b];                    @@3
}
console.log(a);                           @@4`,
      java: `
// The greatest common divisor by Euclid's algorithm.
public class Main {
    public static void main(String[] args) {
        int a = {{a}}, b = {{b}};                  @@1
        while (b != 0) {                           @@2
            int r = a % b; a = b; b = r;           @@3
        }
        System.out.println(a);                     @@4
    }
}`,
    },
    run(t) {
      let a = t.args.a, b = t.args.b; const rows = [];
      const draw = (done = false) => t.show('rounds', { kind: 'grid', label: 'one row per round', values: rows.length ? rows : [['', '', '']], rows: rows.length ? rows.map((_, k) => (done && k === rows.length - 1 ? 'end' : `round ${k + 1}`)) : [''], cols: ['a', 'b', 'a mod b'], cw: 64,
        marks: rows.length ? (done ? { [`${rows.length - 1},0`]: 'found' } : { [`${rows.length - 1},0`]: 'cur', [`${rows.length - 1},1`]: 'cur', [`${rows.length - 1},2`]: 'cur' }) : {} });
      t.set('a', a); t.set('b', b); t.show('rounds', { kind: 'grid', label: 'one row per round', values: [[a, b, '']], rows: ['start'], cols: ['a', 'b', 'a mod b'], cw: 64 }); t.step(1, `Any number dividing both ${a} and ${b} also divides ${a} − ${b}, and so ${a} mod ${b}: the pair can shrink without changing the answer.`);
      for (;;) {
        const go = t.cond(`b != 0  →  ${b} != 0`, b !== 0); if (!go) rows.push([a, b, '']); if (rows.length) draw(!go); t.step(2, go ? `b = ${b}: keep going.` : `b = 0: everything divides 0, so the answer is a = ${a}.`);
        if (!go) break;
        rows.push([a, b, a % b]); [a, b] = [b, a % b]; t.set('a', a); t.set('b', b); draw(); t.step(3, `${rows[rows.length - 1][0]} = ${Math.floor(rows[rows.length - 1][0] / rows[rows.length - 1][1])} · ${rows[rows.length - 1][1]} + ${b}: the pair becomes (${a}, ${b}).`);
      }
      t.print(String(a)); t.step(4, a === 1 ? `1: ${t.args.a} and ${t.args.b} share no factor (they are coprime).` : `gcd = ${a}. Then lcm(a, b) = a · b / gcd = ${t.args.a * t.args.b / a}.`);
    },
  },
  {
    id: 'sieve', name: 'Math: sieve of Eratosthenes', chapter: '24 · Math',
    what: 'Every number up to n starts as a candidate prime; each prime p crosses out its multiples from p² on, and what survives is prime.',
    complexity: { time: 'O(n log log n)', space: 'O(n)' },
    legend: { cur: 'p: the prime crossing out', skip: 'crossed out (has a smaller factor)', found: 'prime', bad: 'just crossed out' },
    inputs: [{ label: 'n = 29', args: {} }],
    expect: () => ({ '*': ['2 3 5 7 11 13 17 19 23 29'] }),
    src: {
      python: `
# Every prime up to n by the sieve of Eratosthenes.
n = 29                                          @@1
prime = [True] * (n + 1)                        @@2
prime[0] = prime[1] = False                     @@3
p = 2                                           @@4
while p * p <= n:                               @@5
    if prime[p]:                                @@6
        for m in range(p * p, n + 1, p):        @@7
            prime[m] = False                    @@8
    p += 1                                      @@9
print(*[i for i in range(n + 1) if prime[i]])   @@10`,
      cpp: `
// Every prime up to n by the sieve of Eratosthenes.
#include <iostream>
#include <vector>

int main() {
    int n = 29;                                        @@1
    std::vector<bool> prime(n + 1, true);              @@2
    prime[0] = prime[1] = false;                       @@3
    int p = 2;                                         @@4
    while (p * p <= n) {                               @@5
        if (prime[p]) {                                @@6
            for (int m = p * p; m <= n; m += p) {      @@7
                prime[m] = false;                      @@8
            }
        }
        p++;                                           @@9
    }
    for (int i = 0, first = 1; i <= n; i++) if (prime[i]) { std::cout << (first ? "" : " ") << i; first = 0; }   @@10
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Every prime up to n by the sieve of Eratosthenes.
const n = 29;                                          @@1
const prime = new Array(n + 1).fill(true);             @@2
prime[0] = prime[1] = false;                           @@3
let p = 2;                                             @@4
while (p * p <= n) {                                   @@5
  if (prime[p]) {                                      @@6
    for (let m = p * p; m <= n; m += p) {              @@7
      prime[m] = false;                                @@8
    }
  }
  p++;                                                 @@9
}
console.log([...prime.keys()].filter((i) => prime[i]).join(" "));   @@10`,
      java: `
// Every prime up to n by the sieve of Eratosthenes.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int n = 29;                                        @@1
        boolean[] prime = new boolean[n + 1];
        Arrays.fill(prime, true);                          @@2
        prime[0] = prime[1] = false;                       @@3
        int p = 2;                                         @@4
        while (p * p <= n) {                               @@5
            if (prime[p]) {                                @@6
                for (int m = p * p; m <= n; m += p) {      @@7
                    prime[m] = false;                      @@8
                }
            }
            p++;                                           @@9
        }
        StringJoiner sj = new StringJoiner(" ");
        for (int i = 0; i <= n; i++) if (prime[i]) sj.add(String.valueOf(i));
        System.out.println(sj);                            @@10
    }
}`,
    },
    run(t) {
      const N = 29, prime = Array(N + 1).fill(true), BT = L('list', 'std::vector<bool>', 'Array', 'boolean[]');
      const draw = (p = null, m = null, fin = false) => t.show('sieve', { kind: 'grid', label: 'the numbers 0 to 29, ten per row', values: [0, 1, 2].map((r) => [...Array(10).keys()].map((c) => r * 10 + c)), rows: ['0–9', '10–19', '20–29'], cw: 40,
        marks: { ...Object.fromEntries(prime.map((ok, k) => [`${Math.floor(k / 10)},${k % 10}`, !ok ? 'skip' : fin || (p !== null && k < p) || (p !== null && k < p * p && k >= 2) ? 'found' : null]).filter((e) => e[1])), ...(p !== null && p <= N ? { [`${Math.floor(p / 10)},${p % 10}`]: 'cur' } : {}), ...(m !== null ? { [`${Math.floor(m / 10)},${m % 10}`]: 'bad' } : {}) },
        ptrs: { ...(p !== null && p <= N ? { p: [Math.floor(p / 10), p % 10] } : {}), ...(m !== null ? { m: [Math.floor(m / 10), m % 10] } : {}) } });
      t.set('n', N); draw(); t.step(1, 'Testing each number for divisors separately costs O(n√n). The sieve crosses out composites instead.');
      t.set('prime', prime, BT); draw(); t.step(2, 'Every number starts as a candidate.');
      prime[0] = prime[1] = false; t.set('prime', prime, BT); draw(); t.step(3, '0 and 1 are not prime by definition.');
      let p = 2; t.set('p', p); draw(p); t.step(4, 'Start with the smallest prime.');
      for (;;) {
        const go = t.cond(`p * p <= n  →  ${p * p} <= ${N}`, p * p <= N); draw(p); t.step(5, go ? `${p}² = ${p * p} ≤ ${N}.` : `${p}² = ${p * p} > ${N}: every composite up to ${N} has a factor ≤ √${N}, so all are crossed out already.`);
        if (!go) break;
        const isP = t.cond(`prime[${p}]  →  ${prime[p]}`, prime[p]); t.step(6, isP ? `${p} survived every smaller prime: it is prime.` : `${p} was crossed out: its multiples are already gone too.`);
        if (isP) {
          for (let m = p * p; ; m += p) {
            const g = m <= N; t.setL('m', g ? { '*': m } : { '*': m, python: m - p }); t.cond(g ? `m <= n  →  ${m} <= ${N}` : L('range finished', `m <= n  →  ${m} <= ${N}`, `m <= n  →  ${m} <= ${N}`, `m <= n  →  ${m} <= ${N}`), g);
            draw(p, g ? m : null); t.step(7, g ? `${m}${m === p * p ? ` = ${p}²: smaller multiples of ${p} have a smaller factor and were crossed out already` : ` = ${p} · ${m / p}`}.` : `Multiples of ${p} done.`);
            if (!g) break;
            prime[m] = false; t.set('prime', prime, BT); draw(p, m); t.step(8, `Cross out ${m}.`);
          }
        }
        p++; t.set('p', p); draw(p); t.step(9, `p = ${p}.`);
      }
      const out = prime.map((ok, i) => (ok ? i : null)).filter((x) => x !== null); draw(null, null, true);
      t.print(out.join(' ')); t.step(10, `${out.length} primes. Each number is crossed out once per prime factor: about n log log n work in total.`);
    },
  },
];
