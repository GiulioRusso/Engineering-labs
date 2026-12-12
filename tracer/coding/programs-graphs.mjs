// Coding programs, part 7: graphs (flood fill on a grid, breadth-first distances, topological order,
// union–find, Dijkstra).
import { L, forRange, JOIN_CPP, JOIN_JAVA } from './tracer.mjs';

const LIST = L('list', 'std::vector<int>', 'Array', 'int[]');
const GRID = L('list', 'std::vector<std::vector<int>>', 'Array', 'int[][]');
const NULLISH = (v) => v === -1;

export default [
  {
    id: 'grid_islands', name: 'Graphs on a grid: count the islands', chapter: '22 · Graphs',
    what: 'A grid is a graph whose neighbours are up, down, left and right; each unvisited land cell starts a flood fill that sinks its whole island.',
    complexity: { time: 'O(rows · cols)', space: 'O(rows · cols) for the call stack' },
    legend: { cur: 'this call', visited: 'land already sunk', found: 'island start' },
    inputs: [{ label: 'a 4 × 4 map', args: {} }],
    expect: () => ({ '*': ['3'] }),
    src: {
      python: `
# Count the islands: groups of 1s joined up, down, left or right.
grid = [[1, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 1], [1, 0, 0, 1]]   @@1
rows, cols = len(grid), len(grid[0])                            @@2

def sink(r, c):                                                 @@3
    if r < 0 or r >= rows or c < 0 or c >= cols or grid[r][c] == 0:   @@4
        return                                                  @@5
    grid[r][c] = 0                                              @@6
    sink(r + 1, c)                                              @@7
    sink(r - 1, c)                                              @@8
    sink(r, c + 1)                                              @@9
    sink(r, c - 1)                                              @@10

islands = 0                                                     @@11
for r in range(rows):                                           @@12
    for c in range(cols):                                       @@13
        if grid[r][c] == 1:                                     @@14
            islands += 1                                        @@15
            sink(r, c)                                          @@16
print(islands)                                                  @@17`,
      cpp: `
// Count the islands: groups of 1s joined up, down, left or right.
#include <iostream>
#include <vector>

std::vector<std::vector<int>> grid = {{1, 1, 0, 0}, {1, 0, 0, 1}, {0, 0, 1, 1}, {1, 0, 0, 1}};   @@1
int rows = grid.size(), cols = grid[0].size();                                                @@2

void sink(int r, int c) {                                                          @@3
    if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] == 0) {            @@4
        return;                                                                    @@5
    }
    grid[r][c] = 0;                                                                @@6
    sink(r + 1, c);                                                                @@7
    sink(r - 1, c);                                                                @@8
    sink(r, c + 1);                                                                @@9
    sink(r, c - 1);                                                                @@10
}

int main() {
    int islands = 0;                                       @@11
    for (int r = 0; r < rows; r++) {                       @@12
        for (int c = 0; c < cols; c++) {                   @@13
            if (grid[r][c] == 1) {                         @@14
                islands++;                                 @@15
                sink(r, c);                                @@16
            }
        }
    }
    std::cout << islands << "\\n";                          @@17
    return 0;
}`,
      javascript: `
// Count the islands: groups of 1s joined up, down, left or right.
const grid = [[1, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 1], [1, 0, 0, 1]];   @@1
const rows = grid.length, cols = grid[0].length;                       @@2

function sink(r, c) {                                                  @@3
  if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] === 0) { @@4
    return;                                                            @@5
  }
  grid[r][c] = 0;                                                      @@6
  sink(r + 1, c);                                                      @@7
  sink(r - 1, c);                                                      @@8
  sink(r, c + 1);                                                      @@9
  sink(r, c - 1);                                                      @@10
}

let islands = 0;                                   @@11
for (let r = 0; r < rows; r++) {                   @@12
  for (let c = 0; c < cols; c++) {                 @@13
    if (grid[r][c] === 1) {                        @@14
      islands++;                                   @@15
      sink(r, c);                                  @@16
    }
  }
}
console.log(islands);                              @@17`,
      java: `
// Count the islands: groups of 1s joined up, down, left or right.
public class Main {
    static int[][] grid = {{1, 1, 0, 0}, {1, 0, 0, 1}, {0, 0, 1, 1}, {1, 0, 0, 1}};   @@1
    static int rows = grid.length, cols = grid[0].length;                           @@2

    static void sink(int r, int c) {                                                @@3
        if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] == 0) {         @@4
            return;                                                                 @@5
        }
        grid[r][c] = 0;                                                             @@6
        sink(r + 1, c);                                                             @@7
        sink(r - 1, c);                                                             @@8
        sink(r, c + 1);                                                             @@9
        sink(r, c - 1);                                                             @@10
    }

    public static void main(String[] args) {
        int islands = 0;                                   @@11
        for (int r = 0; r < rows; r++) {                   @@12
            for (int c = 0; c < cols; c++) {               @@13
                if (grid[r][c] == 1) {                     @@14
                    islands++;                             @@15
                    sink(r, c);                            @@16
                }
            }
        }
        System.out.println(islands);                       @@17
    }
}`,
    },
    run(t) {
      const G = [[1, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 1], [1, 0, 0, 1]], R = 4, C = 4, sunk = new Set(), starts = new Set(); let islands = 0;
      const draw = (at, scan) => t.show('grid', { kind: 'grid', label: 'grid: 1 = land, 0 = water', values: G, rows: [0, 1, 2, 3], cols: [0, 1, 2, 3],
        marks: { ...Object.fromEntries([...sunk].map((k) => [k, 'visited'])), ...Object.fromEntries([...starts].map((k) => [k, 'found'])), ...(at && at[0] >= 0 && at[0] < R && at[1] >= 0 && at[1] < C ? { [at.join(',')]: 'cur' } : {}) },
        ptrs: { ...(scan ? { 'r,c': scan } : {}), ...(at && at[0] >= 0 && at[0] < R && at[1] >= 0 && at[1] < C ? { 'sink': at } : {}) }, note: `islands ${islands}` });
      const sync = () => t.global('grid', G, GRID);
      const sink = (r, c, line, scan) => {
        t.call(`sink(r = ${r}, c = ${c})`); t.set('r', r); t.set('c', c);
        const out = r < 0 || r >= R || c < 0 || c >= C, stop = out || G[r][c] === 0;
        t.cond(out ? `(${r}, ${c}) is off the grid  →  True` : `grid[${r}][${c}] == 0  →  ${G[r][c] === 0}`, stop); draw([r, c], scan);
        t.step(4, out ? `(${r}, ${c}) is off the grid.` : stop ? `(${r}, ${c}) is water${sunk.has(`${r},${c}`) ? ', or land already sunk' : ''}.` : `(${r}, ${c}) is unvisited land.`);
        if (stop) { t.step(5, 'Return at once: this is what stops the flood.'); t.ret(); return; }
        G[r][c] = 0; sunk.add(`${r},${c}`); sync(); draw([r, c], scan); t.step(6, `Sink it: set it to 0, so no later call or scan counts it again.`);
        [[r + 1, c, 7, 'down'], [r - 1, c, 8, 'up'], [r, c + 1, 9, 'right'], [r, c - 1, 10, 'left']].forEach(([a, b, ln, dir]) => {
          t.step(ln, `Spread ${dir}, to (${a}, ${b}).`); sink(a, b, ln, scan); draw([r, c], scan);
        });
        t.ret(); void line;
      };
      sync(); draw(); t.step(1, 'A map: 1 is land, 0 is water. A grid is a graph: each cell is a node joined to the cells above, below, left and right.');
      t.set('rows', R); t.set('cols', C); t.step(2, '4 rows, 4 columns.');
      t.set('islands', 0); t.step(11, 'No island counted yet.');
      for (let r = 0; ; r++) {
        const goR = forRange(t, 'r', r, 0, R, 'rows'); draw(); t.step(12, goR ? `Row ${r}.` : 'Every cell was scanned.');
        if (!goR) break;
        for (let c = 0; ; c++) {
          const go = forRange(t, 'c', c, 0, C, 'cols'); draw(null, go ? [r, c] : null); if (!go) { t.step(13, `Row ${r} done.`); break; }
          const land = t.cond(`grid[${r}][${c}] == 1  →  ${G[r][c] === 1}`, G[r][c] === 1); t.step(14, land ? `(${r}, ${c}) is land nobody has sunk: a new island.` : sunk.has(`${r},${c}`) ? `(${r}, ${c}) was land, but it was sunk with an earlier island.` : `(${r}, ${c}) is water.`);
          if (!land) continue;
          islands++; starts.add(`${r},${c}`); t.set('islands', islands); draw(null, [r, c]); t.step(15, `islands = ${islands}.`);
          t.step(16, 'Sink the whole island, so none of its cells is counted again.'); sink(r, c, 16, [r, c]); t.set('r', r); t.set('c', c); draw(null, [r, c]); t.step(16, `Island ${islands} is gone from the map.`);
        }
      }
      t.print(String(islands)); t.step(17, 'Every cell is looked at by the scan once and by at most four calls: O(rows · cols).');
    },
  },
  {
    id: 'bfs_shortest', name: 'Graphs: fewest steps with BFS', chapter: '22 · Graphs',
    what: 'Breadth-first search from a start node reaches nodes in order of distance, so the first time a node is reached is along a shortest path.',
    complexity: { time: 'O(V + E)', space: 'O(V)' },
    legend: { cur: 'taken from the queue', sel: 'waiting in the queue', done: 'finished', found: 'edge of a shortest path' },
    inputs: [{ label: '6 nodes, start at 0', args: {} }],
    expect: () => ({ '*': ['0 1 1 2 2 3'] }),
    src: {
      python: `
# Fewest edges from node 0 to every node, by breadth-first search.
from collections import deque

adj = [[1, 2], [0, 3], [0, 4], [1, 5], [2, 5], [3, 4]]   @@1
dist = [-1] * len(adj)                                   @@2
dist[0] = 0                                              @@3
queue = deque([0])                                       @@4
while queue:                                             @@5
    u = queue.popleft()                                  @@6
    for v in adj[u]:                                     @@7
        if dist[v] == -1:                                @@8
            dist[v] = dist[u] + 1                        @@9
            queue.append(v)                              @@10
print(*dist)                                             @@11`,
      cpp: `
// Fewest edges from node 0 to every node, by breadth-first search.
#include <iostream>
#include <queue>
#include <vector>

int main() {
    std::vector<std::vector<int>> adj = {{1, 2}, {0, 3}, {0, 4}, {1, 5}, {2, 5}, {3, 4}};   @@1
    std::vector<int> dist(adj.size(), -1);                  @@2
    dist[0] = 0;                                            @@3
    std::queue<int> queue;
    queue.push(0);                                          @@4
    while (!queue.empty()) {                                @@5
        int u = queue.front(); queue.pop();                 @@6
        for (int v : adj[u]) {                              @@7
            if (dist[v] == -1) {                            @@8
                dist[v] = dist[u] + 1;                      @@9
                queue.push(v);                              @@10
            }
        }
    }
    ${JOIN_CPP('dist')} std::cout << "\\n";   @@11
    return 0;
}`,
      javascript: `
// Fewest edges from node 0 to every node, by breadth-first search.
const adj = [[1, 2], [0, 3], [0, 4], [1, 5], [2, 5], [3, 4]];   @@1
const dist = new Array(adj.length).fill(-1);                    @@2
dist[0] = 0;                                                    @@3
const queue = [0];                                              @@4
while (queue.length) {                                          @@5
  const u = queue.shift();                                      @@6
  for (const v of adj[u]) {                                     @@7
    if (dist[v] === -1) {                                       @@8
      dist[v] = dist[u] + 1;                                    @@9
      queue.push(v);                                            @@10
    }
  }
}
console.log(dist.join(" "));                                    @@11`,
      java: `
// Fewest edges from node 0 to every node, by breadth-first search.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[][] adj = {{1, 2}, {0, 3}, {0, 4}, {1, 5}, {2, 5}, {3, 4}};   @@1
        int[] dist = new int[adj.length];
        Arrays.fill(dist, -1);                                     @@2
        dist[0] = 0;                                               @@3
        Deque<Integer> queue = new ArrayDeque<>(List.of(0));       @@4
        while (!queue.isEmpty()) {                                 @@5
            int u = queue.pollFirst();                             @@6
            for (int v : adj[u]) {                                 @@7
                if (dist[v] == -1) {                               @@8
                    dist[v] = dist[u] + 1;                         @@9
                    queue.offerLast(v);                            @@10
                }
            }
        }
        ${JOIN_JAVA('dist')}
        System.out.println(sb);                                    @@11
    }
}`,
    },
    run(t) {
      const ADJ = [[1, 2], [0, 3], [0, 4], [1, 5], [2, 5], [3, 4]], N = 6, dist = Array(N).fill(-1), Q = [], done = new Set(), tree = {};
      const POS = [{ x: 0, y: 30 }, { x: 30, y: 0 }, { x: 30, y: 60 }, { x: 62, y: 0 }, { x: 62, y: 60 }, { x: 94, y: 30 }];
      const EDGES = [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5]];
      const draw = (u = null, v = null) => {
        t.show('g', { kind: 'graph', label: 'the graph (distance from 0 under each node)', nodes: POS.map((p, i) => ({ id: i, ...p })), edges: EDGES.map(([a, b]) => ({ a, b })),
          marks: { ...Object.fromEntries([...done].map((i) => [i, 'done'])), ...Object.fromEntries(Q.map((i) => [i, 'sel'])), ...(u !== null ? { [u]: 'cur' } : {}) },
          emarks: { ...tree, ...(u !== null && v !== null ? { [`${u}-${v}`]: 'cur' } : {}) }, side: Object.fromEntries(dist.map((d, i) => [i, d < 0 ? '?' : `d ${d}`])) });
        t.show('queue', { kind: 'array', label: 'queue: front on the left', values: Q, noindex: true, cw: 40, ptrs: Q.length ? { front: 0 } : {} });
        t.show('dist', { kind: 'array', label: 'dist', values: dist, beside: true, marks: v !== null ? { [v]: 'cur' } : {} });
      };
      const syncD = () => t.set('dist', dist, LIST), syncQ = () => t.set('queue', Q, L('deque', 'std::queue<int>', 'Array', 'Deque<Integer>'));
      t.set('adj', ADJ, GRID); draw(); t.step(1, 'An adjacency list: adj[u] holds the neighbours of u. Every edge appears twice, once from each end.');
      syncD(); draw(); t.step(2, '-1 marks a node not reached yet.');
      dist[0] = 0; syncD(); draw(); t.step(3, 'The start is 0 steps from itself.');
      Q.push(0); syncQ(); draw(); t.step(4, 'The queue starts with node 0.');
      for (;;) {
        const go = t.cond(`queue not empty  →  ${Q.length > 0}`, Q.length > 0); draw(); t.step(5, go ? `The queue holds nodes at distance ${dist[Q[0]]}${dist[Q[Q.length - 1]] !== dist[Q[0]] ? ` and ${dist[Q[Q.length - 1]]}` : ''}: never more than two distances at once.` : 'The queue is empty: every reachable node has its distance.');
        if (!go) break;
        const u = Q.shift(); syncQ(); t.set('u', u); draw(u); t.step(6, `Take ${u} (distance ${dist[u]}) from the front.`);
        for (const v of ADJ[u]) {
          t.set('v', v); draw(u, v); t.step(7, `Neighbour ${v}.`);
          const fresh = t.cond(`dist[${v}] == -1  →  ${dist[v] === -1}`, NULLISH(dist[v])); t.step(8, fresh ? `${v} has not been reached yet.` : `${v} already has distance ${dist[v]}: a shorter or equal route got there first. Skip it.`);
          if (!fresh) continue;
          dist[v] = dist[u] + 1; tree[`${u}-${v}`] = 'found'; syncD(); draw(u, v); t.step(9, `dist[${v}] = ${dist[u]} + 1 = ${dist[v]}: final. Every node at a smaller distance left the queue earlier.`);
          Q.push(v); syncQ(); draw(u, v); t.step(10, `${v} joins the back of the queue.`);
        }
        done.add(u); draw(); t.step(7, `All neighbours of ${u} handled.`);
      }
      t.print(dist.join(' ')); t.step(11, 'The green edges form the BFS tree: following them back from any node gives a shortest path. Each node and each edge is handled once: O(V + E).');
    },
  },
  {
    id: 'topo_sort', name: 'Graphs: topological order', chapter: '22 · Graphs',
    what: 'Order tasks so every task comes after the ones it depends on: repeatedly take a task with no remaining prerequisites (Kahn\'s algorithm).',
    complexity: { time: 'O(V + E)', space: 'O(V + E)' },
    legend: { cur: 'taken now', sel: 'ready (no prerequisites left)', done: 'placed in the order', found: 'edge just used' },
    inputs: [{ label: '5 tasks, 5 dependencies', args: {} }],
    expect: () => ({ '*': ['0 3 4 1 2'] }),
    src: {
      python: `
# Order tasks so that each comes after its prerequisites (Kahn's algorithm).
from collections import deque

n = 5                                                    @@1
edges = [[0, 1], [0, 4], [3, 1], [4, 2], [1, 2]]         @@2
adj = [[] for _ in range(n)]                             @@3
indeg = [0] * n                                          @@4
for a, b in edges:                                       @@5
    adj[a].append(b)                                     @@6
    indeg[b] += 1                                        @@7
queue = deque(i for i in range(n) if indeg[i] == 0)      @@8
order = []                                               @@9
while queue:                                             @@10
    u = queue.popleft()                                  @@11
    order.append(u)                                      @@12
    for v in adj[u]:                                     @@13
        indeg[v] -= 1                                    @@14
        if indeg[v] == 0:                                @@15
            queue.append(v)                              @@16
if len(order) == n:                                      @@17
    print(*order)                                        @@18
else:
    print("cycle")                                       @@19`,
      cpp: `
// Order tasks so that each comes after its prerequisites (Kahn's algorithm).
#include <iostream>
#include <queue>
#include <vector>

int main() {
    int n = 5;                                                           @@1
    std::vector<std::vector<int>> edges = {{0, 1}, {0, 4}, {3, 1}, {4, 2}, {1, 2}};   @@2
    std::vector<std::vector<int>> adj(n);                                @@3
    std::vector<int> indeg(n, 0);                                        @@4
    for (auto& e : edges) {                                              @@5
        adj[e[0]].push_back(e[1]);                                       @@6
        indeg[e[1]]++;                                                   @@7
    }
    std::queue<int> queue;
    for (int i = 0; i < n; i++) if (indeg[i] == 0) queue.push(i);        @@8
    std::vector<int> order;                                              @@9
    while (!queue.empty()) {                                             @@10
        int u = queue.front(); queue.pop();                              @@11
        order.push_back(u);                                              @@12
        for (int v : adj[u]) {                                           @@13
            indeg[v]--;                                                  @@14
            if (indeg[v] == 0) {                                         @@15
                queue.push(v);                                           @@16
            }
        }
    }
    if ((int)order.size() == n) {                                        @@17
        ${JOIN_CPP('order')} std::cout << "\\n";   @@18
    } else {
        std::cout << "cycle\\n";                                          @@19
    }
    return 0;
}`,
      javascript: `
// Order tasks so that each comes after its prerequisites (Kahn's algorithm).
const n = 5;                                                     @@1
const edges = [[0, 1], [0, 4], [3, 1], [4, 2], [1, 2]];          @@2
const adj = Array.from({ length: n }, () => []);                 @@3
const indeg = new Array(n).fill(0);                              @@4
for (const [a, b] of edges) {                                    @@5
  adj[a].push(b);                                                @@6
  indeg[b]++;                                                    @@7
}
const queue = [...indeg.keys()].filter((i) => indeg[i] === 0);   @@8
const order = [];                                                @@9
while (queue.length) {                                           @@10
  const u = queue.shift();                                       @@11
  order.push(u);                                                 @@12
  for (const v of adj[u]) {                                      @@13
    indeg[v]--;                                                  @@14
    if (indeg[v] === 0) {                                        @@15
      queue.push(v);                                             @@16
    }
  }
}
if (order.length === n) {                                        @@17
  console.log(order.join(" "));                                  @@18
} else {
  console.log("cycle");                                          @@19
}`,
      java: `
// Order tasks so that each comes after its prerequisites (Kahn's algorithm).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int n = 5;                                                       @@1
        int[][] edges = {{0, 1}, {0, 4}, {3, 1}, {4, 2}, {1, 2}};        @@2
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());          @@3
        int[] indeg = new int[n];                                        @@4
        for (int[] e : edges) {                                          @@5
            adj.get(e[0]).add(e[1]);                                     @@6
            indeg[e[1]]++;                                               @@7
        }
        Deque<Integer> queue = new ArrayDeque<>();
        for (int i = 0; i < n; i++) if (indeg[i] == 0) queue.offerLast(i);   @@8
        List<Integer> order = new ArrayList<>();                         @@9
        while (!queue.isEmpty()) {                                       @@10
            int u = queue.pollFirst();                                   @@11
            order.add(u);                                                @@12
            for (int v : adj.get(u)) {                                   @@13
                indeg[v]--;                                              @@14
                if (indeg[v] == 0) {                                     @@15
                    queue.offerLast(v);                                  @@16
                }
            }
        }
        if (order.size() == n) {                                         @@17
            ${JOIN_JAVA('order', (x) => `order.get(${x})`, 'order.size()')}
            System.out.println(sb);                                      @@18
        } else {
            System.out.println("cycle");                                 @@19
        }
    }
}`,
    },
    run(t) {
      const N = 5, E = [[0, 1], [0, 4], [3, 1], [4, 2], [1, 2]], adj = [[], [], [], [], []], indeg = Array(N).fill(0), Q = [], order = [], used = {};
      const POS = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 80, y: 20 }, { x: 0, y: 40 }, { x: 40, y: 40 }];
      let shown = [];
      const draw = (u = null, v = null) => {
        t.show('g', { kind: 'graph', label: 'tasks: an arrow a → b means a must come before b (indegree under each)', nodes: POS.map((p, i) => ({ id: i, ...p })), edges: shown.map(([a, b]) => ({ a, b })), directed: true,
          marks: { ...Object.fromEntries(order.map((i) => [i, 'done'])), ...Object.fromEntries(Q.map((i) => [i, 'sel'])), ...(u !== null ? { [u]: 'cur' } : {}) },
          emarks: { ...used, ...(u !== null && v !== null ? { [`${u}-${v}`]: 'found' } : {}) }, side: Object.fromEntries(indeg.map((d, i) => [i, `in ${d}`])) });
        t.show('indeg', { kind: 'array', label: 'indeg: prerequisites not yet placed', values: indeg, marks: v !== null ? { [v]: 'cur' } : {} });
        t.show('queue', { kind: 'array', label: 'queue (ready)', values: Q, noindex: true, cw: 40, beside: true });
        t.show('order', { kind: 'array', label: 'order', values: order, noindex: true, cw: 40, beside: true });
      };
      const IND = L('list', 'std::vector<int>', 'Array', 'int[]');
      t.set('n', N); t.step(1, 'Five tasks, numbered 0 to 4.');
      t.set('edges', E, GRID); t.step(2, 'Each pair [a, b] says: a must be done before b. A graph with arrows and no cycle (a DAG).');
      t.set('adj', adj, GRID); t.step(3, 'Empty adjacency lists.');
      t.set('indeg', indeg, IND); draw(); t.step(4, 'indeg[v] counts the arrows into v: how many tasks v still waits for.');
      for (let k = 0; ; k++) {
        if (k === E.length) { draw(); t.step(5, 'Every dependency recorded.'); break; }
        const [a, b] = E[k]; t.set('a', a); t.set('b', b); draw(); t.step(5, `Dependency ${a} → ${b}.`);
        adj[a].push(b); shown.push([a, b]); t.set('adj', adj, GRID); draw(); t.step(6, `${b} is one of the tasks ${a} unlocks.`);
        indeg[b]++; t.set('indeg', indeg, IND); draw(null, b); t.step(7, `${b} now waits for ${indeg[b]} task${indeg[b] > 1 ? 's' : ''}.`);
      }
      indeg.forEach((d, i) => d === 0 && Q.push(i)); t.set('queue', Q, L('deque', 'std::queue<int>', 'Array', 'Deque<Integer>')); draw(); t.step(8, `Tasks with indegree 0 wait for nothing: ${Q.join(' and ')} can start.`);
      t.set('order', order, L('list', 'std::vector<int>', 'Array', 'List<Integer>')); t.step(9, 'The order, built front to back.');
      const syncQ = () => t.set('queue', Q, L('deque', 'std::queue<int>', 'Array', 'Deque<Integer>'));
      for (;;) {
        const go = t.cond(`queue not empty  →  ${Q.length > 0}`, Q.length > 0); draw(); t.step(10, go ? `${Q.length} task${Q.length > 1 ? 's are' : ' is'} ready.` : 'Nothing is ready any more.');
        if (!go) break;
        const u = Q.shift(); syncQ(); t.set('u', u); draw(u); t.step(11, `Take ${u}: all its prerequisites are already in the order.`);
        order.push(u); t.set('order', order, L('list', 'std::vector<int>', 'Array', 'List<Integer>')); draw(u); t.step(12, `${u} goes next in the order.`);
        for (const v of adj[u]) {
          t.set('v', v); draw(u, v); t.step(13, `${u} unlocks ${v}.`);
          indeg[v]--; used[`${u}-${v}`] = 'done'; t.set('indeg', indeg, IND); draw(u, v); t.step(14, `One fewer prerequisite for ${v}: ${indeg[v]} left.`);
          const ready = t.cond(`indeg[${v}] == 0  →  ${indeg[v] === 0}`, indeg[v] === 0); t.step(15, ready ? `${v} waits for nothing any more.` : `${v} still waits.`);
          if (ready) { Q.push(v); syncQ(); draw(u, v); t.step(16, `${v} joins the ready queue.`); }
        }
      }
      const ok = t.cond(`len(order) == n  →  ${order.length} == ${N}`, order.length === N); t.step(17, ok ? 'Every task was placed.' : 'Some tasks never became ready: they wait on each other in a cycle.');
      t.print(order.join(' ')); t.step(18, 'A valid order (often not the only one). If a cycle existed, its tasks would never reach indegree 0 and the order would come up short.');
    },
  },
  {
    id: 'union_find', name: 'Union–find: who is connected?', chapter: '22 · Graphs',
    what: 'Each group is a tree of parent links whose root names the group; find follows parents up to the root, union hangs one root under the other.',
    complexity: { time: 'almost O(1) per operation with path compression and union by size', space: 'O(n)' },
    legend: { cur: 'find is here', sel: 'path followed', found: 'root (names the group)', swap: 'parent just changed' },
    inputs: [{ label: '6 people, 6 unions', args: {} }],
    expect: () => ({ '*': ['5 1 already connected', 'groups: 1'] }),
    src: {
      python: `
# Union-find: groups of connected items, each named by the root of its tree.
parent = [0, 1, 2, 3, 4, 5]                         @@1

def find(x):                                        @@2
    if parent[x] != x:                              @@3
        parent[x] = find(parent[x])                 @@4
    return parent[x]                                @@5

def union(a, b):                                    @@6
    ra, rb = find(a), find(b)                       @@7
    if ra == rb:                                    @@8
        return False                                @@9
    parent[rb] = ra                                 @@10
    return True                                     @@11

groups = 6                                          @@12
for a, b in [[0, 1], [2, 3], [1, 3], [4, 5], [3, 4], [5, 1]]:   @@13
    if union(a, b):                                 @@14
        groups -= 1                                 @@15
    else:
        print(a, b, "already connected")            @@16
print("groups:", groups)                            @@17`,
      cpp: `
// Union-find: groups of connected items, each named by the root of its tree.
#include <iostream>
#include <vector>

std::vector<int> parent = {0, 1, 2, 3, 4, 5};      @@1

int find(int x) {                                   @@2
    if (parent[x] != x) {                           @@3
        parent[x] = find(parent[x]);                @@4
    }
    return parent[x];                               @@5
}

bool unite(int a, int b) {                          @@6
    int ra = find(a), rb = find(b);                 @@7
    if (ra == rb) {                                 @@8
        return false;                               @@9
    }
    parent[rb] = ra;                                @@10
    return true;                                    @@11
}

int main() {
    int groups = 6;                                                     @@12
    std::vector<std::vector<int>> pairs = {{0, 1}, {2, 3}, {1, 3}, {4, 5}, {3, 4}, {5, 1}};
    for (auto& p : pairs) {                                             @@13
        if (unite(p[0], p[1])) {                                        @@14
            groups--;                                                   @@15
        } else {
            std::cout << p[0] << " " << p[1] << " already connected\\n";  @@16
        }
    }
    std::cout << "groups: " << groups << "\\n";                           @@17
    return 0;
}`,
      javascript: `
// Union-find: groups of connected items, each named by the root of its tree.
const parent = [0, 1, 2, 3, 4, 5];                  @@1

function find(x) {                                  @@2
  if (parent[x] !== x) {                            @@3
    parent[x] = find(parent[x]);                    @@4
  }
  return parent[x];                                 @@5
}

function union(a, b) {                              @@6
  const ra = find(a), rb = find(b);                 @@7
  if (ra === rb) {                                  @@8
    return false;                                   @@9
  }
  parent[rb] = ra;                                  @@10
  return true;                                      @@11
}

let groups = 6;                                     @@12
for (const [a, b] of [[0, 1], [2, 3], [1, 3], [4, 5], [3, 4], [5, 1]]) {   @@13
  if (union(a, b)) {                                @@14
    groups--;                                       @@15
  } else {
    console.log(a, b, "already connected");         @@16
  }
}
console.log("groups:", groups);                     @@17`,
      java: `
// Union-find: groups of connected items, each named by the root of its tree.
public class Main {
    static int[] parent = {0, 1, 2, 3, 4, 5};          @@1

    static int find(int x) {                           @@2
        if (parent[x] != x) {                          @@3
            parent[x] = find(parent[x]);               @@4
        }
        return parent[x];                              @@5
    }

    static boolean union(int a, int b) {               @@6
        int ra = find(a), rb = find(b);                @@7
        if (ra == rb) {                                @@8
            return false;                              @@9
        }
        parent[rb] = ra;                               @@10
        return true;                                   @@11
    }

    public static void main(String[] args) {
        int groups = 6;                                                              @@12
        for (int[] p : new int[][]{{0, 1}, {2, 3}, {1, 3}, {4, 5}, {3, 4}, {5, 1}}) {   @@13
            if (union(p[0], p[1])) {                                                 @@14
                groups--;                                                            @@15
            } else {
                System.out.println(p[0] + " " + p[1] + " already connected");        @@16
            }
        }
        System.out.println("groups: " + groups);                                     @@17
    }
}`,
    },
    run(t) {
      const P = [0, 1, 2, 3, 4, 5], PAIRS = [[0, 1], [2, 3], [1, 3], [4, 5], [3, 4], [5, 1]]; let groups = 6;
      const depth = (x) => (P[x] === x ? 0 : 1 + depth(P[x]));
      const draw = (ex = {}) => {
        t.show('forest', { kind: 'graph', label: 'the forest: each arrow points to the parent; a root has none', scale: 3,
          nodes: P.map((_, i) => ({ id: i, x: i * 18, y: depth(i) * 22 })), edges: P.map((p, i) => ({ a: i, b: p })).filter((e) => e.a !== e.b), directed: true,
          marks: { ...Object.fromEntries(P.map((p, i) => [i, p === i ? 'found' : null]).filter((e) => e[1])), ...ex } });
        t.show('parent', { kind: 'array', label: 'parent', values: P, marks: ex });
      };
      const sync = () => t.global('parent', P, L('list', 'std::vector<int>', 'Array', 'int[]'));
      const find = (x, path) => {
        t.call(`find(x = ${x})`); t.set('x', x); draw({ ...Object.fromEntries(path.map((p) => [p, 'sel'])), [x]: 'cur' }); t.step(2, `Which group is ${x} in?`);
        const up = t.cond(`parent[${x}] != ${x}  →  ${P[x] !== x}`, P[x] !== x); t.step(3, up ? `${x} has a parent, ${P[x]}: not a root, keep climbing.` : `${x} is its own parent: a root.`);
        if (up) {
          t.step(4, `Find the root of ${P[x]}.`); const r = find(P[x], [...path, x]); const was = P[x]; P[x] = r; sync();
          draw({ ...Object.fromEntries(path.map((p) => [p, 'sel'])), [x]: was !== r ? 'swap' : 'cur' }); t.step(4, was !== r ? `Path compression: point ${x} straight at the root ${r} (it pointed at ${was}). The next find from ${x} takes one hop.` : `${x} already points at the root ${r}.`);
        }
        t.step(5, `return ${P[x]}.`); t.ret(); return P[x];
      };
      const union = (a, b) => {
        t.call(L(`union(a = ${a}, b = ${b})`, `unite(a = ${a}, b = ${b})`, `union(a = ${a}, b = ${b})`, `union(a = ${a}, b = ${b})`)); t.set('a', a); t.set('b', b); draw(); t.step(6, `Join the groups of ${a} and ${b}.`);
        const ra = find(a, []); t.set('ra', ra); draw(); t.step(7, `${a} is in the group of ${ra}.`);
        const rb = find(b, []); t.set('rb', rb); draw({ [ra]: 'found', [rb]: 'found' }); t.step(7, `${b} is in the group of ${rb}.`);
        const same = t.cond(`ra == rb  →  ${ra} == ${rb}`, ra === rb); t.step(8, same ? 'Same root: already one group.' : 'Different roots: two groups.');
        if (same) { t.step(9, 'return False: nothing to join.'); t.ret(); return false; }
        P[rb] = ra; sync(); draw({ [rb]: 'swap' }); t.step(10, `Hang root ${rb} under root ${ra}: every member of ${rb}'s group now reaches ${ra}.`);
        t.step(11, 'return True.'); t.ret(); return true;
      };
      sync(); draw(); t.step(1, 'Six people, each alone: everyone is their own parent, so everyone is a root.');
      t.set('groups', 6); t.step(12, 'Six groups.');
      for (const [a, b] of PAIRS) {
        t.set('a', a); t.set('b', b); draw(); t.step(13, `Pair ${a}–${b}: they are connected.`);
        t.step(14, L(`union(${a}, ${b})`, `unite(${a}, ${b})`, `union(${a}, ${b})`, `union(${a}, ${b})`)); const ok = union(a, b); t.set('a', a); t.set('b', b);
        t.cond(`union(${a}, ${b})  →  ${ok}`, ok); draw(); t.step(14, ok ? 'Two groups became one.' : 'They were already in the same group.');
        if (ok) { groups--; t.set('groups', groups); t.step(15, `groups = ${groups}.`); }
        else { t.print(`${a} ${b} already connected`); t.step(16, `${a} and ${b} were already connected through other links: in a graph, this edge would close a cycle.`); }
      }
      t.print(`groups: ${groups}`); t.step(17, 'One group. Without path compression and union by size a chain could grow n long; with both, operations are practically constant time.');
    },
  },
  {
    id: 'dijkstra_paths', name: 'Dijkstra: shortest weighted paths', chapter: '22 · Graphs',
    what: 'Repeatedly fix the unfinished node with the smallest distance, then relax its edges: try to reach each neighbour more cheaply through it.',
    complexity: { time: 'O(V²) as written, O((V + E) log V) with a heap', space: 'O(V)' },
    legend: { cur: 'picked: closest unfinished', done: 'distance final', found: 'edge on a shortest path', sel: 'edge being relaxed' },
    inputs: [{ label: '5 nodes, from 0', args: {} }],
    expect: () => ({ '*': ['0 3 1 4 7'] }),
    src: {
      python: `
# Dijkstra: the cheapest path from node 0 to every node (non-negative weights).
w = [[0, 4, 1, 0, 0],                                    @@1
     [4, 0, 2, 1, 0],
     [1, 2, 0, 5, 0],
     [0, 1, 5, 0, 3],
     [0, 0, 0, 3, 0]]
n = len(w)                                               @@2
INF = 10 ** 9                                            @@3
dist = [INF] * n                                         @@4
dist[0] = 0                                              @@5
done = [False] * n                                       @@6
for k in range(n):                                       @@7
    u = -1                                               @@8
    for i in range(n):                                   @@9
        if not done[i] and (u == -1 or dist[i] < dist[u]):   @@10
            u = i                                        @@11
    done[u] = True                                       @@12
    for v in range(n):                                   @@13
        if w[u][v] and dist[u] + w[u][v] < dist[v]:      @@14
            dist[v] = dist[u] + w[u][v]                  @@15
print(*dist)                                             @@16`,
      cpp: `
// Dijkstra: the cheapest path from node 0 to every node (non-negative weights).
#include <iostream>
#include <vector>

int main() {
    std::vector<std::vector<int>> w = {{0, 4, 1, 0, 0},       @@1
                                       {4, 0, 2, 1, 0},
                                       {1, 2, 0, 5, 0},
                                       {0, 1, 5, 0, 3},
                                       {0, 0, 0, 3, 0}};
    int n = w.size();                                         @@2
    const int INF = 1000000000;                               @@3
    std::vector<int> dist(n, INF);                            @@4
    dist[0] = 0;                                              @@5
    std::vector<bool> done(n, false);                         @@6
    for (int k = 0; k < n; k++) {                             @@7
        int u = -1;                                           @@8
        for (int i = 0; i < n; i++) {                         @@9
            if (!done[i] && (u == -1 || dist[i] < dist[u])) { @@10
                u = i;                                        @@11
            }
        }
        done[u] = true;                                       @@12
        for (int v = 0; v < n; v++) {                         @@13
            if (w[u][v] && dist[u] + w[u][v] < dist[v]) {     @@14
                dist[v] = dist[u] + w[u][v];                  @@15
            }
        }
    }
    ${JOIN_CPP('dist')} std::cout << "\\n";   @@16
    return 0;
}`,
      javascript: `
// Dijkstra: the cheapest path from node 0 to every node (non-negative weights).
const w = [[0, 4, 1, 0, 0],                                    @@1
           [4, 0, 2, 1, 0],
           [1, 2, 0, 5, 0],
           [0, 1, 5, 0, 3],
           [0, 0, 0, 3, 0]];
const n = w.length;                                            @@2
const INF = 1e9;                                               @@3
const dist = new Array(n).fill(INF);                           @@4
dist[0] = 0;                                                   @@5
const done = new Array(n).fill(false);                         @@6
for (let k = 0; k < n; k++) {                                  @@7
  let u = -1;                                                  @@8
  for (let i = 0; i < n; i++) {                                @@9
    if (!done[i] && (u === -1 || dist[i] < dist[u])) {         @@10
      u = i;                                                   @@11
    }
  }
  done[u] = true;                                              @@12
  for (let v = 0; v < n; v++) {                                @@13
    if (w[u][v] && dist[u] + w[u][v] < dist[v]) {              @@14
      dist[v] = dist[u] + w[u][v];                             @@15
    }
  }
}
console.log(dist.join(" "));                                   @@16`,
      java: `
// Dijkstra: the cheapest path from node 0 to every node (non-negative weights).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[][] w = {{0, 4, 1, 0, 0},                                @@1
                     {4, 0, 2, 1, 0},
                     {1, 2, 0, 5, 0},
                     {0, 1, 5, 0, 3},
                     {0, 0, 0, 3, 0}};
        int n = w.length;                                            @@2
        final int INF = 1000000000;                                  @@3
        int[] dist = new int[n];
        Arrays.fill(dist, INF);                                      @@4
        dist[0] = 0;                                                 @@5
        boolean[] done = new boolean[n];                             @@6
        for (int k = 0; k < n; k++) {                                @@7
            int u = -1;                                              @@8
            for (int i = 0; i < n; i++) {                            @@9
                if (!done[i] && (u == -1 || dist[i] < dist[u])) {    @@10
                    u = i;                                           @@11
                }
            }
            done[u] = true;                                          @@12
            for (int v = 0; v < n; v++) {                            @@13
                if (w[u][v] != 0 && dist[u] + w[u][v] < dist[v]) {   @@14
                    dist[v] = dist[u] + w[u][v];                     @@15
                }
            }
        }
        ${JOIN_JAVA('dist')}
        System.out.println(sb);                                      @@16
    }
}`,
    },
    run(t) {
      const W = [[0, 4, 1, 0, 0], [4, 0, 2, 1, 0], [1, 2, 0, 5, 0], [0, 1, 5, 0, 3], [0, 0, 0, 3, 0]], N = 5, INF = 1e9;
      const dist = Array(N).fill(INF), done = Array(N).fill(false), via = Array(N).fill(-1);
      const POS = [{ x: 0, y: 30 }, { x: 35, y: 0 }, { x: 35, y: 60 }, { x: 70, y: 30 }, { x: 102, y: 30 }];
      const EDGES = []; for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (W[a][b]) EDGES.push({ a, b, w: W[a][b] });
      const D = () => dist.map((d) => (d >= INF ? '∞' : d));
      const draw = (u = null, v = null, i = null) => {
        t.show('g', { kind: 'graph', label: 'weighted graph (best known distance under each node)', nodes: POS.map((p, k) => ({ id: k, ...p })), edges: EDGES,
          marks: { ...Object.fromEntries(done.map((d, k) => [k, d ? 'done' : null]).filter((e) => e[1])), ...(u !== null ? { [u]: 'cur' } : {}) },
          emarks: { ...Object.fromEntries(via.map((p, k) => [`${p}-${k}`, p >= 0 ? 'found' : null]).filter((e) => e[1])), ...(u !== null && v !== null && W[u][v] ? { [`${u}-${v}`]: 'sel' } : {}) },
          side: Object.fromEntries(D().map((d, k) => [k, `d ${d}`])) });
        t.show('dist', { kind: 'array', label: 'dist', values: D(), marks: { ...Object.fromEntries(done.map((d, k) => [k, d ? 'done' : null]).filter((e) => e[1])), ...(u !== null ? { [u]: 'cur' } : {}), ...(v !== null ? { [v]: 'sel' } : {}) }, ptrs: { ...(i !== null ? { i } : {}), ...(v !== null ? { v } : {}) } });
      };
      const sync = () => t.set('dist', dist, LIST), BOOL = L('list', 'std::vector<bool>', 'Array', 'boolean[]');
      t.set('w', W, GRID); draw(); t.step(1, 'w[u][v] is the weight (length, cost, time) of the edge u–v; 0 means no edge.');
      t.set('n', N); t.step(2, 'Five nodes.');
      t.set('INF', INF); t.step(3, 'A stand-in for infinity: "not reached yet".');
      sync(); draw(); t.step(4, 'Every distance unknown.');
      dist[0] = 0; sync(); draw(); t.step(5, 'The start costs nothing to reach.');
      t.set('done', done, BOOL); t.step(6, 'done[u] becomes True once dist[u] is final.');
      for (let k = 0; ; k++) {
        const go = forRange(t, 'k', k, 0, N, 'n'); draw(); t.step(7, go ? `Round ${k + 1} of ${N}: fix one more node.` : 'Every node is final.');
        if (!go) break;
        let u = -1; t.set('u', -1); t.step(8, 'Look for the unfinished node with the smallest distance.');
        for (let i = 0; ; i++) {
          const g = forRange(t, 'i', i, 0, N, 'n'); draw(u >= 0 ? u : null, null, g ? i : null); if (!g) { t.step(9, `Scan over: the closest unfinished node is ${u}.`); break; }
          const better = !done[i] && (u === -1 || dist[i] < dist[u]);
          t.cond(done[i] ? `done[${i}]  →  skip` : u === -1 ? `first unfinished  →  True` : `dist[${i}] < dist[${u}]  →  ${D()[i]} < ${D()[u]}`, better); t.step(10, done[i] ? `${i} is already final.` : better ? `${i} is the closest so far.` : `${i} is not closer.`);
          if (better) { u = i; t.set('u', u); draw(u, null, i); t.step(11, `u = ${i}.`); }
        }
        done[u] = true; t.set('done', done, BOOL); draw(u); t.step(12, `dist[${u}] = ${D()[u]} is final: any other route to ${u} would leave the finished nodes through some node already at least this far, and weights are never negative.`);
        for (let v = 0; ; v++) {
          const g = forRange(t, 'v', v, 0, N, 'n'); draw(u, g ? v : null); if (!g) { t.step(13, `Every edge out of ${u} was relaxed.`); break; }
          const edge = W[u][v] > 0, cand = dist[u] + W[u][v], better = edge && cand < dist[v];
          t.cond(edge ? `${dist[u]} + ${W[u][v]} < ${D()[v]}  →  ${better}` : `w[${u}][${v}] == 0: no edge`, better); t.step(14, !edge ? `No edge ${u}–${v}.` : better ? `Through ${u}, ${v} costs ${dist[u]} + ${W[u][v]} = ${cand}: cheaper than ${D()[v]}.` : `Through ${u}, ${v} would cost ${cand}: no better than ${D()[v]}.`);
          if (better) { dist[v] = cand; via[v] = u; sync(); draw(u, v); t.step(15, `Relax: dist[${v}] = ${cand}. The green edge records how ${v} is best reached.`); }
        }
      }
      t.print(dist.join(' ')); t.step(16, 'The green edges form the shortest-path tree. With a heap instead of the scan the pick costs O(log V): O((V + E) log V).');
    },
  },
];
