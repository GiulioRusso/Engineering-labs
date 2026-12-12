// Coding programs, part 6: trees (depth-first orders, level order, binary search tree, trie), heaps,
// intervals and greedy choices.
import { L, forRange, nums as parse, JOIN_CPP, JOIN_JAVA } from './tracer.mjs';

const LIST = L('list', 'std::vector<int>', 'Array', 'int[]'), TN = L('TreeNode', 'TreeNode*', 'TreeNode', 'TreeNode');
const marks = (n, f) => Object.fromEntries([...Array(n).keys()].map((k) => [k, f(k)]).filter((e) => e[1]));
const TREE_SRC = {
  python: `class TreeNode:\n    def __init__(self, val):\n        self.val = val\n        self.left = None\n        self.right = None`,
  cpp: `struct TreeNode {\n    int val;\n    TreeNode* left = nullptr;\n    TreeNode* right = nullptr;\n    TreeNode(int v) : val(v) {}\n};`,
  javascript: `class TreeNode {\n  constructor(val) {\n    this.val = val;\n    this.left = null;\n    this.right = null;\n  }\n}`,
  java: `    static class TreeNode {\n        int val;\n        TreeNode left, right;\n        TreeNode(int val) { this.val = val; }\n    }`,
};
// a tree given level by level, slot i having its children at 2i + 1 and 2i + 2 (not traced)
const BUILD_SRC = {
  python: `def build(vals):  # level by level, children of slot i at 2i + 1 and 2i + 2; None = no node (not traced)
    nodes = [TreeNode(v) if v is not None else None for v in vals]
    for i, node in enumerate(nodes):
        if node and 2 * i + 1 < len(nodes): node.left = nodes[2 * i + 1]
        if node and 2 * i + 2 < len(nodes): node.right = nodes[2 * i + 2]
    return nodes[0]`,
  cpp: `TreeNode* build(const std::vector<int>& vals) {  // level by level; -1 = no node (not traced)
    std::vector<TreeNode*> nodes;
    for (int v : vals) nodes.push_back(v == -1 ? nullptr : new TreeNode(v));
    for (size_t i = 0; i < nodes.size(); i++) if (nodes[i]) {
        if (2 * i + 1 < nodes.size()) nodes[i]->left = nodes[2 * i + 1];
        if (2 * i + 2 < nodes.size()) nodes[i]->right = nodes[2 * i + 2];
    }
    return nodes[0];
}`,
  javascript: `function build(vals) {  // level by level; null = no node (not traced)
  const nodes = vals.map((v) => (v === null ? null : new TreeNode(v)));
  nodes.forEach((node, i) => { if (node) { node.left = nodes[2 * i + 1] || null; node.right = nodes[2 * i + 2] || null; } });
  return nodes[0];
}`,
  java: `    static TreeNode build(Integer[] vals) {  // level by level; null = no node (not traced)
        TreeNode[] nodes = new TreeNode[vals.length];
        for (int i = 0; i < vals.length; i++) if (vals[i] != null) nodes[i] = new TreeNode(vals[i]);
        for (int i = 0; i < vals.length; i++) if (nodes[i] != null) {
            if (2 * i + 1 < vals.length) nodes[i].left = nodes[2 * i + 1];
            if (2 * i + 2 < vals.length) nodes[i].right = nodes[2 * i + 2];
        }
        return nodes[0];
    }`,
};
const VALS = [1, 2, 3, 4, 5, null, 6];
const LITERAL = { python: '[1, 2, 3, 4, 5, None, 6]', cpp: '{1, 2, 3, 4, 5, -1, 6}', javascript: '[1, 2, 3, 4, 5, null, 6]', java: 'new Integer[]{1, 2, 3, 4, 5, null, 6}' };
// slot i → tree piece nodes
const slots = (vals) => Object.fromEntries(vals.map((v, i) => [i, v]).filter(([, v]) => v !== null).map(([i, v]) => [i, { v, kids: [2 * i + 1, 2 * i + 2].map((c) => (c < vals.length && vals[c] !== null ? c : null)) }]));

export default [
  {
    id: 'dfs_orders', name: 'Binary tree: depth-first orders', chapter: '19 · Trees',
    what: 'One recursive walk visits every node three times: before its left subtree (preorder), between (inorder), after (postorder).',
    complexity: { time: 'O(n)', space: 'O(height)' },
    legend: { cur: 'the call running now', sel: 'on the call stack', done: 'finished' },
    inputs: [{ label: 'a tree of 6 nodes', args: {} }],
    expect: () => ({ '*': ['pre 1 2 4 5 3 6', 'in 4 2 5 1 3 6', 'post 4 5 2 6 3 1'] }),
    src: {
      python: `
# Visit a binary tree depth first: before, between and after the two subtrees.
${TREE_SRC.python}

${BUILD_SRC.python}

def dfs(node, pre, ino, post):            @@1
    if node is None:                      @@2
        return                            @@3
    pre.append(node.val)                  @@4
    dfs(node.left, pre, ino, post)        @@5
    ino.append(node.val)                  @@6
    dfs(node.right, pre, ino, post)       @@7
    post.append(node.val)                 @@8

root = build(${LITERAL.python})           @@9
pre, ino, post = [], [], []               @@10
dfs(root, pre, ino, post)                 @@11
print("pre", *pre)                        @@12
print("in", *ino)                         @@13
print("post", *post)                      @@14`,
      cpp: `
// Visit a binary tree depth first: before, between and after the two subtrees.
#include <iostream>
#include <string>
#include <vector>

${TREE_SRC.cpp}

${BUILD_SRC.cpp}

void dfs(TreeNode* node, std::vector<int>& pre, std::vector<int>& ino, std::vector<int>& post) {   @@1
    if (node == nullptr) {                       @@2
        return;                                  @@3
    }
    pre.push_back(node->val);                    @@4
    dfs(node->left, pre, ino, post);             @@5
    ino.push_back(node->val);                    @@6
    dfs(node->right, pre, ino, post);            @@7
    post.push_back(node->val);                   @@8
}

void show(const std::string& name, const std::vector<int>& v) {
    std::cout << name;
    for (int x : v) std::cout << " " << x;
    std::cout << "\\n";
}

int main() {
    TreeNode* root = build(${LITERAL.cpp});      @@9
    std::vector<int> pre, ino, post;             @@10
    dfs(root, pre, ino, post);                   @@11
    show("pre", pre);                            @@12
    show("in", ino);                             @@13
    show("post", post);                          @@14
    return 0;
}`,
      javascript: `
// Visit a binary tree depth first: before, between and after the two subtrees.
${TREE_SRC.javascript}

${BUILD_SRC.javascript}

function dfs(node, pre, ino, post) {           @@1
  if (node === null) {                         @@2
    return;                                    @@3
  }
  pre.push(node.val);                          @@4
  dfs(node.left, pre, ino, post);              @@5
  ino.push(node.val);                          @@6
  dfs(node.right, pre, ino, post);             @@7
  post.push(node.val);                         @@8
}

const root = build(${LITERAL.javascript});    @@9
const pre = [], ino = [], post = [];           @@10
dfs(root, pre, ino, post);                     @@11
console.log("pre", ...pre);                    @@12
console.log("in", ...ino);                     @@13
console.log("post", ...post);                  @@14`,
      java: `
// Visit a binary tree depth first: before, between and after the two subtrees.
import java.util.*;

public class Main {
${TREE_SRC.java}

${BUILD_SRC.java}

    static void dfs(TreeNode node, List<Integer> pre, List<Integer> ino, List<Integer> post) {   @@1
        if (node == null) {                         @@2
            return;                                 @@3
        }
        pre.add(node.val);                          @@4
        dfs(node.left, pre, ino, post);             @@5
        ino.add(node.val);                          @@6
        dfs(node.right, pre, ino, post);            @@7
        post.add(node.val);                         @@8
    }

    static void show(String name, List<Integer> v) {
        StringBuilder sb = new StringBuilder(name);
        for (int x : v) sb.append(" ").append(x);
        System.out.println(sb);
    }

    public static void main(String[] args) {
        TreeNode root = build(${LITERAL.java});                                   @@9
        List<Integer> pre = new ArrayList<>(), ino = new ArrayList<>(), post = new ArrayList<>();   @@10
        dfs(root, pre, ino, post);                                                @@11
        show("pre", pre);                                                         @@12
        show("in", ino);                                                          @@13
        show("post", post);                                                       @@14
    }
}`,
    },
    run(t) {
      const nodes = slots(VALS), state = {}, pre = [], ino = [], post = [], OUT = L('list', 'std::vector<int>&', 'Array', 'List<Integer>');
      const ref = (i) => (i === null ? null : { ref: `n${VALS[i]}` });
      const draw = (cur, null_ = null) => {
        t.show('tree', { kind: 'tree', label: 'the tree', nodes, root: 0, binary: true, dx: 52, marks: { ...state, ...(cur !== null ? { [cur]: 'cur' } : {}) }, ptrs: cur !== null ? { node: cur } : null_ !== null ? { 'node (None)': null_ } : {} });
        t.show('pre', { kind: 'array', label: 'pre: on arrival', values: pre, noindex: true, cw: 34 });
        t.show('ino', { kind: 'array', label: 'in: between the subtrees', values: ino, noindex: true, cw: 34, beside: true });
        t.show('post', { kind: 'array', label: 'post: on leaving', values: post, noindex: true, cw: 34, beside: true });
      };
      t.obj('l1', 'list', pre); t.obj('l2', 'list', ino); t.obj('l3', 'list', post);
      const sync = () => { t.obj('l1', 'list', pre); t.obj('l2', 'list', ino); t.obj('l3', 'list', post); };
      const dfs = (i, parent) => {
        const v = i === null ? null : VALS[i];
        t.call(L(`dfs(node = ${v ?? 'None'})`, `dfs(node = ${v ?? 'nullptr'})`, `dfs(node = ${v ?? 'null'})`, `dfs(node = ${v ?? 'null'})`)); t.set('node', ref(i), TN);
        ['pre', 'ino', 'post'].forEach((k, q) => t.set(k, { ref: `l${q + 1}` }, OUT)); if (i !== null) state[i] = 'sel'; draw(i, i === null ? parent : null);
        t.step(1, i === null ? 'A call on a missing child.' : `Arrive at node ${v}.`);
        const none = t.cond(L(`node is None  →  ${i === null}`, `node == nullptr  →  ${i === null}`, `node === null  →  ${i === null}`, `node == null  →  ${i === null}`), i === null); t.step(2, none ? 'Nothing here: the base case.' : 'A real node.');
        if (none) { t.step(3, 'return at once.'); t.ret(); return; }
        pre.push(v); sync(); draw(i); t.step(4, `Preorder: record ${v} before anything below it.`);
        t.step(5, `Go down the left subtree of ${v}.`); dfs(nodes[i].kids[0], i); draw(i); t.step(5, `Back at ${v}: its left subtree is done.`);
        ino.push(v); sync(); draw(i); t.step(6, `Inorder: record ${v} between its two subtrees.`);
        t.step(7, `Go down the right subtree of ${v}.`); dfs(nodes[i].kids[1], i); draw(i); t.step(7, `Back at ${v}: both subtrees are done.`);
        post.push(v); sync(); state[i] = 'done'; draw(i); t.step(8, `Postorder: record ${v} last, after everything below it. Return to the parent.`);
        t.ret();
      };
      t.set('root', ref(0), TN); draw(null); t.step(9, 'A binary tree: every node has at most two children, left and right. Only root is known; everything else is reached by following children.');
      ['pre', 'ino', 'post'].forEach((k, q) => t.set(k, { ref: `l${q + 1}` }, OUT)); t.step(10, 'Three lists, one per visiting order.');
      t.step(11, 'Start at the root.'); dfs(0, null); draw(null); t.step(11, 'Every node was entered once and left once: O(n).');
      t.print(`pre ${pre.join(' ')}`); t.step(12, 'Preorder: a parent before its children (copying a tree, printing a folder tree).');
      t.print(`in ${ino.join(' ')}`); t.step(13, 'Inorder: left, node, right (in a binary search tree this is sorted order).');
      t.print(`post ${post.join(' ')}`); t.step(14, 'Postorder: children before their parent (deleting a tree, computing sizes and heights).');
    },
  },
  {
    id: 'level_order', name: 'Binary tree: level order (BFS)', chapter: '19 · Trees',
    what: 'A queue visits the tree level by level: take the nodes of one level from the front, put their children at the back.',
    complexity: { time: 'O(n)', space: 'O(width)' },
    legend: { cur: 'taken from the queue', sel: 'waiting in the queue', done: 'visited' },
    inputs: [{ label: 'a tree of 6 nodes', args: {} }],
    expect: () => ({ '*': ['1', '2 3', '4 5 6'] }),
    src: {
      python: `
# Visit a binary tree level by level with a queue.
from collections import deque

${TREE_SRC.python}

${BUILD_SRC.python}

root = build(${LITERAL.python})            @@1
queue = deque([root])                      @@2
while queue:                               @@3
    level = []                             @@4
    for _ in range(len(queue)):            @@5
        node = queue.popleft()             @@6
        level.append(node.val)             @@7
        if node.left:                      @@8
            queue.append(node.left)        @@9
        if node.right:                     @@10
            queue.append(node.right)       @@11
    print(" ".join(map(str, level)))       @@12`,
      cpp: `
// Visit a binary tree level by level with a queue.
#include <iostream>
#include <queue>
#include <vector>

${TREE_SRC.cpp}

${BUILD_SRC.cpp}

int main() {
    TreeNode* root = build(${LITERAL.cpp});               @@1
    std::queue<TreeNode*> queue;
    queue.push(root);                                     @@2
    while (!queue.empty()) {                              @@3
        std::vector<int> level;                           @@4
        for (int k = 0, size = queue.size(); k < size; k++) {   @@5
            TreeNode* node = queue.front(); queue.pop();  @@6
            level.push_back(node->val);                   @@7
            if (node->left) {                             @@8
                queue.push(node->left);                   @@9
            }
            if (node->right) {                            @@10
                queue.push(node->right);                  @@11
            }
        }
        ${JOIN_CPP('level')} std::cout << "\\n";   @@12
    }
    return 0;
}`,
      javascript: `
// Visit a binary tree level by level with a queue.
${TREE_SRC.javascript}

${BUILD_SRC.javascript}

const root = build(${LITERAL.javascript});              @@1
const queue = [root];                                   @@2
while (queue.length) {                                  @@3
  const level = [];                                     @@4
  for (let k = 0, size = queue.length; k < size; k++) { @@5
    const node = queue.shift();                         @@6
    level.push(node.val);                               @@7
    if (node.left) {                                    @@8
      queue.push(node.left);                            @@9
    }
    if (node.right) {                                   @@10
      queue.push(node.right);                           @@11
    }
  }
  console.log(level.join(" "));                         @@12
}`,
      java: `
// Visit a binary tree level by level with a queue.
import java.util.*;

public class Main {
${TREE_SRC.java}

${BUILD_SRC.java}

    public static void main(String[] args) {
        TreeNode root = build(${LITERAL.java});                       @@1
        Deque<TreeNode> queue = new ArrayDeque<>(List.of(root));      @@2
        while (!queue.isEmpty()) {                                    @@3
            List<Integer> level = new ArrayList<>();                  @@4
            for (int k = 0, size = queue.size(); k < size; k++) {     @@5
                TreeNode node = queue.pollFirst();                    @@6
                level.add(node.val);                                  @@7
                if (node.left != null) {                              @@8
                    queue.offerLast(node.left);                       @@9
                }
                if (node.right != null) {                             @@10
                    queue.offerLast(node.right);                      @@11
                }
            }
            ${JOIN_JAVA('level', (x) => `level.get(${x})`, 'level.size()')}
            System.out.println(sb);                                   @@12
        }
    }
}`,
    },
    run(t) {
      const nodes = slots(VALS), done = new Set(), Q = [0], QT = L('deque', 'std::queue<TreeNode*>', 'Array', 'Deque<TreeNode>');
      const ref = (i) => ({ ref: `n${VALS[i]}` }); let level = [];
      const draw = (cur = null) => {
        t.show('tree', { kind: 'tree', label: 'the tree', nodes, root: 0, binary: true, dx: 52, marks: { ...Object.fromEntries([...done].map((i) => [i, 'done'])), ...Object.fromEntries(Q.map((i) => [i, 'sel'])), ...(cur !== null ? { [cur]: 'cur' } : {}) }, ptrs: cur !== null ? { node: cur } : {} });
        t.show('queue', { kind: 'array', label: 'queue: front on the left', values: Q.map((i) => VALS[i]), noindex: true, cw: 40, ptrs: Q.length ? { front: 0, back: Q.length - 1 } : {} });
        t.show('level', { kind: 'array', label: 'level', values: level, noindex: true, cw: 40, beside: true });
      };
      const syncQ = () => t.set('queue', Q.map((i) => VALS[i]), QT);
      t.set('root', ref(0), TN); draw(); t.step(1, 'The same tree as the depth-first walk; this time we want it one level at a time.');
      syncQ(); draw(); t.step(2, 'A queue: first in, first out. It starts with the root.');
      for (let lv = 0; ; lv++) {
        const go = t.cond(`queue not empty  →  ${Q.length > 0}`, Q.length > 0); draw(); t.step(3, go ? `The queue holds exactly level ${lv}: ${Q.length} node${Q.length > 1 ? 's' : ''}.` : 'The queue is empty: every level has been printed.');
        if (!go) break;
        level = []; t.set('level', [], LIST); draw(); t.step(4, `A fresh list for level ${lv}.`);
        const size = Q.length;
        for (let k = 0; ; k++) {
          t.setL(L('_', 'k', 'k', 'k'), k < size ? { '*': k } : { '*': k, python: size - 1 }); t.cond(`${k} < ${size}`, k < size); draw(); t.step(5, k < size ? `Node ${k + 1} of ${size} on this level. The size was read before the loop, so children added now wait for the next level.` : 'This level is done.');
          if (k >= size) break;
          const i = Q.shift(); syncQ(); t.set('node', ref(i), TN); draw(i); t.step(6, `Take ${VALS[i]} from the front.`);
          level.push(VALS[i]); done.add(i); t.set('level', level, LIST); draw(i); t.step(7, `${VALS[i]} belongs to level ${lv}.`);
          const [l, r] = nodes[i].kids;
          t.cond(`node.left  →  ${l !== null ? VALS[l] : 'none'}`, l !== null); t.step(8, l !== null ? `It has a left child, ${VALS[l]}.` : 'No left child.');
          if (l !== null) { Q.push(l); syncQ(); draw(i); t.step(9, `${VALS[l]} joins the back of the queue.`); }
          t.cond(`node.right  →  ${r !== null ? VALS[r] : 'none'}`, r !== null); t.step(10, r !== null ? `It has a right child, ${VALS[r]}.` : 'No right child.');
          if (r !== null) { Q.push(r); syncQ(); draw(i); t.step(11, `${VALS[r]} joins the back of the queue.`); }
        }
        t.print(level.join(' ')); draw(); t.step(12, `Level ${lv}: ${level.join(' ')}.`);
      }
    },
  },
  {
    id: 'bst_build', name: 'Binary search tree', chapter: '19 · Trees',
    what: 'Smaller keys to the left, larger to the right: inserting and searching follow one path from the root, O(height).',
    complexity: { time: 'O(height) per operation', space: 'O(n)' },
    legend: { cur: 'compared now', sel: 'the path taken', found: 'found / inserted' },
    inputs: [{ label: 'insert 8 3 10 1 6 14, search 6 and 13', args: {} }],
    expect: () => ({ '*': ['6 found', '13 missing'] }),
    src: {
      python: `
# A binary search tree: smaller keys go left, larger go right.
${TREE_SRC.python}

def insert(root, val):                          @@1
    if root is None:                            @@2
        return TreeNode(val)                    @@3
    if val < root.val:                          @@4
        root.left = insert(root.left, val)      @@5
    else:
        root.right = insert(root.right, val)    @@6
    return root                                 @@7

def contains(root, val):                        @@8
    node = root                                 @@9
    while node:                                 @@10
        if val == node.val:                     @@11
            return True                         @@12
        node = node.left if val < node.val else node.right   @@13
    return False                                @@14

root = None                                     @@15
for v in [8, 3, 10, 1, 6, 14]:               @@16
    root = insert(root, v)                      @@17
for q in [6, 13]:                               @@18
    print(q, "found" if contains(root, q) else "missing")   @@19`,
      cpp: `
// A binary search tree: smaller keys go left, larger go right.
#include <iostream>

${TREE_SRC.cpp}

TreeNode* insert(TreeNode* root, int val) {               @@1
    if (root == nullptr) {                                @@2
        return new TreeNode(val);                         @@3
    }
    if (val < root->val) {                                @@4
        root->left = insert(root->left, val);             @@5
    } else {
        root->right = insert(root->right, val);           @@6
    }
    return root;                                          @@7
}

bool contains(TreeNode* root, int val) {                  @@8
    TreeNode* node = root;                                @@9
    while (node != nullptr) {                             @@10
        if (val == node->val) {                           @@11
            return true;                                  @@12
        }
        node = val < node->val ? node->left : node->right;   @@13
    }
    return false;                                         @@14
}

int main() {
    TreeNode* root = nullptr;                             @@15
    for (int v : {8, 3, 10, 1, 6, 14}) {               @@16
        root = insert(root, v);                           @@17
    }
    for (int q : {6, 13}) {                               @@18
        std::cout << q << (contains(root, q) ? " found" : " missing") << "\\n";   @@19
    }
    return 0;
}`,
      javascript: `
// A binary search tree: smaller keys go left, larger go right.
${TREE_SRC.javascript}

function insert(root, val) {                       @@1
  if (root === null) {                             @@2
    return new TreeNode(val);                      @@3
  }
  if (val < root.val) {                            @@4
    root.left = insert(root.left, val);            @@5
  } else {
    root.right = insert(root.right, val);          @@6
  }
  return root;                                     @@7
}

function contains(root, val) {                     @@8
  let node = root;                                 @@9
  while (node !== null) {                          @@10
    if (val === node.val) {                        @@11
      return true;                                 @@12
    }
    node = val < node.val ? node.left : node.right;   @@13
  }
  return false;                                    @@14
}

let root = null;                                   @@15
for (const v of [8, 3, 10, 1, 6, 14]) {         @@16
  root = insert(root, v);                          @@17
}
for (const q of [6, 13]) {                         @@18
  console.log(q, contains(root, q) ? "found" : "missing");   @@19
}`,
      java: `
// A binary search tree: smaller keys go left, larger go right.
public class Main {
${TREE_SRC.java}

    static TreeNode insert(TreeNode root, int val) {          @@1
        if (root == null) {                                   @@2
            return new TreeNode(val);                         @@3
        }
        if (val < root.val) {                                 @@4
            root.left = insert(root.left, val);               @@5
        } else {
            root.right = insert(root.right, val);             @@6
        }
        return root;                                          @@7
    }

    static boolean contains(TreeNode root, int val) {         @@8
        TreeNode node = root;                                 @@9
        while (node != null) {                                @@10
            if (val == node.val) {                            @@11
                return true;                                  @@12
            }
            node = val < node.val ? node.left : node.right;   @@13
        }
        return false;                                         @@14
    }

    public static void main(String[] args) {
        TreeNode root = null;                                 @@15
        for (int v : new int[]{8, 3, 10, 1, 6, 14}) {      @@16
            root = insert(root, v);                           @@17
        }
        for (int q : new int[]{6, 13}) {                      @@18
            System.out.println(q + (contains(root, q) ? " found" : " missing"));   @@19
        }
    }
}`,
    },
    run(t) {
      const IN = [8, 3, 10, 1, 6, 14], nodes = {}; let root = null;
      const ref = (v) => (v === null ? null : { ref: `n${v}` }), NULL = L('None', 'nullptr', 'null', 'null');
      const draw = (cur = null, path = [], hit = null, ex = {}) => {
        if (root === null) { t.show('tree', { kind: 'array', label: 'the tree', values: [], noindex: true }); return; }
        t.show('tree', { kind: 'tree', label: 'the tree', nodes, root, binary: true, dx: 46, marks: { ...Object.fromEntries(path.map((v) => [v, 'sel'])), ...(cur !== null ? { [cur]: 'cur' } : {}), ...(hit !== null ? { [hit]: 'found' } : {}), ...ex }, ptrs: cur !== null ? { [ex.p || 'root']: cur } : {} });
      };
      const ins = (at, val, path) => {
        t.call(L(`insert(root = ${at ?? 'None'}, val = ${val})`, `insert(root = ${at ?? 'nullptr'}, val = ${val})`, `insert(root = ${at ?? 'null'}, val = ${val})`, `insert(root = ${at ?? 'null'}, val = ${val})`)); t.set('root', ref(at), TN); t.set('val', val); draw(at, path); t.step(1, at === null ? `An empty spot reached with ${val}.` : `Insert ${val} into the subtree under ${at}.`);
        const empty = t.cond(L(`root is None  →  ${at === null}`, `root == nullptr  →  ${at === null}`, `root === null  →  ${at === null}`, `root == null  →  ${at === null}`), at === null); t.step(2, empty ? 'The spot is empty: the new node goes here.' : 'Occupied: decide left or right.');
        if (empty) { nodes[val] = { v: val, kids: [null, null] }; if (root === null) root = val; draw(null, path, val); t.step(3, `Create node ${val} and return it, so the caller links it in.`); t.ret(); return val; }
        const lt = t.cond(`val < root.val  →  ${val} < ${at}`, val < at); t.step(4, lt ? `${val} < ${at}: it belongs in the left subtree.` : `${val} ≥ ${at}: it belongs in the right subtree.`);
        const side = lt ? 0 : 1, line = lt ? 5 : 6;
        t.step(line, `Recurse ${lt ? 'left' : 'right'}.`);
        const child = ins(nodes[at].kids[side], val, [...path, at]); nodes[at].kids[side] = child; draw(at, path); t.step(line, `Link the returned subtree as the ${lt ? 'left' : 'right'} child of ${at}.`);
        t.step(7, `return ${at}: this subtree's root does not change.`); t.ret(); return at;
      };
      const find = (q) => {
        t.call(L(`contains(val = ${q})`, `contains(val = ${q})`, `contains(val = ${q})`, `contains(val = ${q})`)); t.set('root', ref(root), TN); t.set('val', q); draw(); t.step(8, `Search for ${q}.`);
        let node = root; const path = []; t.set('node', ref(node), TN); draw(node, path, null, { p: 'node' }); t.step(9, 'Start at the root.');
        for (;;) {
          const go = node !== null; t.cond(L(`node  →  ${node ?? 'None'}`, `node != nullptr  →  ${go}`, `node !== null  →  ${go}`, `node != null  →  ${go}`), go); draw(node, path, null, { p: 'node' }); t.step(10, go ? `At ${node}.` : 'Fell off the tree: the key is not there.');
          if (!go) break;
          const eq = t.cond(`val == node.val  →  ${q} == ${node}`, q === node); t.step(11, eq ? 'Equal.' : 'Not equal.');
          if (eq) { draw(null, path, node); t.step(12, `return True: found ${q} after ${path.length + 1} comparisons.`); t.ret(); return true; }
          path.push(node); node = nodes[node].kids[q < node ? 0 : 1]; t.set('node', node === null ? null : ref(node), TN); draw(node, path, null, { p: 'node' }); t.step(13, `${q} ${q < path[path.length - 1] ? '<' : '>'} ${path[path.length - 1]}: go ${q < path[path.length - 1] ? 'left' : 'right'}. The other subtree is never looked at.`);
        }
        t.step(14, 'return False.'); t.ret(); return false;
      };
      t.set('root', null, TN); void NULL; draw(); t.step(15, 'An empty tree.');
      for (const v of IN) {
        t.set('v', v); draw(); t.step(16, `Next key: ${v}.`);
        t.step(17, `Insert ${v}.`); ins(root, v, []); t.set('root', ref(root), TN); draw(); t.step(17, `${v} is in. Its place was decided by comparisons only: an inorder walk would now list the keys sorted.`);
      }
      t.step(16, 'All six keys inserted.');
      for (const q of [6, 13]) {
        t.set('q', q); draw(); t.step(18, `Query ${q}.`);
        const ok = find(q); t.print(`${q} ${ok ? 'found' : 'missing'}`); draw(); t.step(19, ok ? `${q} found.` : `${q} missing: 13 > 8, > 10, < 14, and 14 has no left child.`);
      }
      t.step(18, 'Done. On a balanced tree the height is about log₂ n; inserting sorted keys would make a chain of height n (balanced trees such as AVL or red–black prevent that).');
    },
  },
  {
    id: 'trie_words', name: 'Trie: a tree of prefixes', chapter: '19 · Trees',
    what: 'Words stored letter by letter along paths from the root; shared prefixes share nodes, and a flag marks where a word ends.',
    complexity: { time: 'O(word length) per operation', space: 'O(total letters)' },
    legend: { cur: 'node now', sel: 'path followed', found: 'word found', bad: 'missing' },
    inputs: [{ label: 'car, cat, dog; search cat, cab, ca', args: {} }],
    expect: () => ({ '*': ['cat yes', 'cab no', 'ca no'] }),
    src: {
      python: `
# A trie: words stored letter by letter along paths from the root.
class TrieNode:
    def __init__(self):
        self.children = {}
        self.end = False

def insert(root, word):                       @@1
    node = root                               @@2
    for ch in word:                           @@3
        if ch not in node.children:           @@4
            node.children[ch] = TrieNode()    @@5
        node = node.children[ch]              @@6
    node.end = True                           @@7

def search(root, word):                       @@8
    node = root                               @@9
    for ch in word:                           @@10
        if ch not in node.children:           @@11
            return False                      @@12
        node = node.children[ch]              @@13
    return node.end                           @@14

root = TrieNode()                             @@15
for w in ["car", "cat", "dog"]:               @@16
    insert(root, w)                           @@17
for w in ["cat", "cab", "ca"]:                @@18
    print(w, "yes" if search(root, w) else "no")   @@19`,
      cpp: `
// A trie: words stored letter by letter along paths from the root.
#include <iostream>
#include <map>
#include <string>

struct TrieNode {
    std::map<char, TrieNode*> children;
    bool end = false;
};

void insert(TrieNode* root, const std::string& word) {         @@1
    TrieNode* node = root;                                     @@2
    for (char ch : word) {                                     @@3
        if (!node->children.count(ch)) {                       @@4
            node->children[ch] = new TrieNode();               @@5
        }
        node = node->children[ch];                             @@6
    }
    node->end = true;                                          @@7
}

bool search(TrieNode* root, const std::string& word) {         @@8
    TrieNode* node = root;                                     @@9
    for (char ch : word) {                                     @@10
        if (!node->children.count(ch)) {                       @@11
            return false;                                      @@12
        }
        node = node->children[ch];                             @@13
    }
    return node->end;                                          @@14
}

int main() {
    TrieNode* root = new TrieNode();                           @@15
    for (std::string w : {"car", "cat", "dog"}) {              @@16
        insert(root, w);                                       @@17
    }
    for (std::string w : {"cat", "cab", "ca"}) {               @@18
        std::cout << w << (search(root, w) ? " yes" : " no") << "\\n";   @@19
    }
    return 0;
}`,
      javascript: `
// A trie: words stored letter by letter along paths from the root.
class TrieNode {
  constructor() {
    this.children = new Map();
    this.end = false;
  }
}

function insert(root, word) {                     @@1
  let node = root;                                @@2
  for (const ch of word) {                        @@3
    if (!node.children.has(ch)) {                 @@4
      node.children.set(ch, new TrieNode());      @@5
    }
    node = node.children.get(ch);                 @@6
  }
  node.end = true;                                @@7
}

function search(root, word) {                     @@8
  let node = root;                                @@9
  for (const ch of word) {                        @@10
    if (!node.children.has(ch)) {                 @@11
      return false;                               @@12
    }
    node = node.children.get(ch);                 @@13
  }
  return node.end;                                @@14
}

const root = new TrieNode();                      @@15
for (const w of ["car", "cat", "dog"]) {          @@16
  insert(root, w);                                @@17
}
for (const w of ["cat", "cab", "ca"]) {           @@18
  console.log(w, search(root, w) ? "yes" : "no"); @@19
}`,
      java: `
// A trie: words stored letter by letter along paths from the root.
import java.util.*;

public class Main {
    static class TrieNode {
        Map<Character, TrieNode> children = new HashMap<>();
        boolean end = false;
    }

    static void insert(TrieNode root, String word) {                @@1
        TrieNode node = root;                                       @@2
        for (char ch : word.toCharArray()) {                        @@3
            if (!node.children.containsKey(ch)) {                   @@4
                node.children.put(ch, new TrieNode());              @@5
            }
            node = node.children.get(ch);                           @@6
        }
        node.end = true;                                            @@7
    }

    static boolean search(TrieNode root, String word) {             @@8
        TrieNode node = root;                                       @@9
        for (char ch : word.toCharArray()) {                        @@10
            if (!node.children.containsKey(ch)) {                   @@11
                return false;                                       @@12
            }
            node = node.children.get(ch);                           @@13
        }
        return node.end;                                            @@14
    }

    public static void main(String[] args) {
        TrieNode root = new TrieNode();                             @@15
        for (String w : new String[]{"car", "cat", "dog"}) {        @@16
            insert(root, w);                                        @@17
        }
        for (String w : new String[]{"cat", "cab", "ca"}) {         @@18
            System.out.println(w + (search(root, w) ? " yes" : " no"));   @@19
        }
    }
}`,
    },
    run(t) {
      const N = { 0: { v: '·', kids: [], ch: {} } }; let ids = 1;
      const TNODE = L('TrieNode', 'TrieNode*', 'TrieNode', 'TrieNode'), STR = L('str', 'const std::string&', 'string', 'String'), CHAR = L('str', 'char', 'string', 'char');
      const ref = (id) => ({ ref: `t${id + 1}` });
      const draw = (cur = null, path = [], ex = {}) => t.show('trie', { kind: 'tree', label: 'the trie (a double ring ends a word)', nodes: Object.fromEntries(Object.entries(N).map(([id, n]) => [id, { v: n.v, kids: n.kids, end: n.end }])), root: 0, dx: 44, marks: { ...Object.fromEntries(path.map((p) => [p, 'sel'])), ...(cur !== null ? { [cur]: 'cur' } : {}), ...ex }, ptrs: cur !== null ? { node: cur } : {} });
      const insert = (w) => {
        t.call(L(`insert("${w}")`, `insert("${w}")`, `insert("${w}")`, `insert("${w}")`)); t.set('word', w, STR); draw(); t.step(1, `Insert "${w}".`);
        let node = 0; const path = []; t.set('node', ref(0), TNODE); draw(0); t.step(2, 'Start at the root, which holds no letter.');
        for (let k = 0; ; k++) {
          if (k === w.length) { draw(node, path); t.step(3, 'Every letter is on the path.'); break; }
          const ch = w[k]; t.set('ch', ch, CHAR); draw(node, path); t.step(3, `Letter '${ch}'.`);
          const miss = t.cond(`'${ch}' not in children  →  ${!(ch in N[node].ch)}`, !(ch in N[node].ch)); t.step(4, miss ? `No '${ch}' below this node yet.` : `'${ch}' is already there: "${w.slice(0, k + 1)}" shares its prefix with a word inserted before.`);
          if (miss) { const id = ids++; N[id] = { v: ch, kids: [], ch: {} }; N[node].ch[ch] = id; N[node].kids.push(id); draw(node, path, { [id]: 'found' }); t.step(5, `Create a child for '${ch}'.`); }
          path.push(node); node = N[node].ch[ch]; t.set('node', ref(node), TNODE); draw(node, path); t.step(6, `Move down to '${ch}'.`);
        }
        N[node].end = true; draw(node, path); t.step(7, `Mark the node: a word ends here ("${w}").`); t.ret();
      };
      const search = (w) => {
        t.call(L(`search("${w}")`, `search("${w}")`, `search("${w}")`, `search("${w}")`)); t.set('word', w, STR); draw(); t.step(8, `Search "${w}".`);
        let node = 0; const path = []; t.set('node', ref(0), TNODE); draw(0); t.step(9, 'Start at the root.');
        for (let k = 0; ; k++) {
          if (k === w.length) { draw(node, path); t.step(10, 'Every letter was found along a path.'); break; }
          const ch = w[k]; t.set('ch', ch, CHAR); draw(node, path); t.step(10, `Letter '${ch}'.`);
          const miss = t.cond(`'${ch}' not in children  →  ${!(ch in N[node].ch)}`, !(ch in N[node].ch)); t.step(11, miss ? `No '${ch}' below "${w.slice(0, k)}".` : `'${ch}' is there.`);
          if (miss) { draw(node, path, { [node]: 'bad' }); t.step(12, `return False: no stored word starts with "${w.slice(0, k + 1)}".`); t.ret(); return false; }
          path.push(node); node = N[node].ch[ch]; t.set('node', ref(node), TNODE); draw(node, path); t.step(13, `Move down to '${ch}'.`);
        }
        const end = !!N[node].end; draw(null, [...path, node], end ? { [node]: 'found' } : { [node]: 'bad' }); t.step(14, end ? `return True: the node is marked, "${w}" was inserted.` : `return False: "${w}" is only a prefix (of ${Object.keys(N[node].ch).map((c) => `"${w}${c}…"`).join(', ')}): the node is not marked as a word end.`); t.ret(); return end;
      };
      t.set('root', ref(0), TNODE); draw(); t.step(15, 'An empty trie: just the root.');
      for (const w of ['car', 'cat', 'dog']) { t.set('w', w, L('str', 'std::string', 'string', 'String')); t.step(16, `Next word: "${w}".`); t.step(17, `Insert "${w}".`); insert(w); draw(); t.step(17, `"${w}" stored.`); }
      t.step(16, 'Three words, eight letter nodes: "car" and "cat" share "ca".');
      for (const w of ['cat', 'cab', 'ca']) { t.set('w', w, L('str', 'std::string', 'string', 'String')); t.step(18, `Query "${w}".`); const ok = search(w); t.print(`${w} ${ok ? 'yes' : 'no'}`); draw(); t.step(19, `${w}: ${ok ? 'yes' : 'no'}.`); }
    },
  },
  {
    id: 'top_k', name: 'Heap: the k-th largest', chapter: '20 · Heaps',
    what: 'A min-heap is a tree kept in a list, smallest on top; keep only k values in it and its top is the k-th largest.',
    complexity: { time: 'O(n log k)', space: 'O(k)' },
    legend: { cur: 'moving', swap: 'swapped', found: 'the top (minimum)' },
    inputs: [{ label: '[3, 1, 5, 12, 2, 11], k = 3', args: { nums: '3, 1, 5, 12, 2, 11', k: 3 } }],
    expect: ({ nums, k }) => ({ '*': [String(parse(nums).sort((a, b) => b - a)[k - 1])] }),
    src: {
      python: `
# The k-th largest value with a min-heap of size k, written by hand.
def push(heap, x):                                        @@1
    heap.append(x)                                        @@2
    i = len(heap) - 1                                     @@3
    while i > 0 and heap[(i - 1) // 2] > heap[i]:         @@4
        p = (i - 1) // 2                                  @@5
        heap[i], heap[p] = heap[p], heap[i]               @@6
        i = p                                             @@7

def pop(heap):                                            @@8
    heap[0] = heap[-1]                                    @@9
    heap.pop()                                            @@10
    i = 0                                                 @@11
    while True:                                           @@12
        small = i                                         @@13
        for c in (2 * i + 1, 2 * i + 2):                  @@14
            if c < len(heap) and heap[c] < heap[small]:   @@15
                small = c                                 @@16
        if small == i:                                    @@17
            return                                        @@18
        heap[i], heap[small] = heap[small], heap[i]       @@19
        i = small                                         @@20

nums = [{{nums}}]                                         @@21
k = {{k}}                                                 @@22
heap = []                                                 @@23
for x in nums:                                            @@24
    push(heap, x)                                         @@25
    if len(heap) > k:                                     @@26
        pop(heap)                                         @@27
print(heap[0])                                            @@28`,
      cpp: `
// The k-th largest value with a min-heap of size k, written by hand.
#include <iostream>
#include <utility>
#include <vector>

void push(std::vector<int>& heap, int x) {                                @@1
    heap.push_back(x);                                                    @@2
    int i = heap.size() - 1;                                              @@3
    while (i > 0 && heap[(i - 1) / 2] > heap[i]) {                        @@4
        int p = (i - 1) / 2;                                              @@5
        std::swap(heap[i], heap[p]);                                      @@6
        i = p;                                                            @@7
    }
}

void pop(std::vector<int>& heap) {                                        @@8
    heap[0] = heap.back();                                                @@9
    heap.pop_back();                                                      @@10
    int i = 0;                                                            @@11
    while (true) {                                                        @@12
        int small = i;                                                    @@13
        for (int c : {2 * i + 1, 2 * i + 2}) {                            @@14
            if (c < (int)heap.size() && heap[c] < heap[small]) {          @@15
                small = c;                                                @@16
            }
        }
        if (small == i) {                                                 @@17
            return;                                                       @@18
        }
        std::swap(heap[i], heap[small]);                                  @@19
        i = small;                                                        @@20
    }
}

int main() {
    std::vector<int> nums = {{{nums}}};                                   @@21
    int k = {{k}};                                                        @@22
    std::vector<int> heap;                                                @@23
    for (int x : nums) {                                                  @@24
        push(heap, x);                                                    @@25
        if ((int)heap.size() > k) {                                       @@26
            pop(heap);                                                    @@27
        }
    }
    std::cout << heap[0] << "\\n";                                         @@28
    return 0;
}`,
      javascript: `
// The k-th largest value with a min-heap of size k, written by hand.
function push(heap, x) {                                            @@1
  heap.push(x);                                                     @@2
  let i = heap.length - 1;                                          @@3
  while (i > 0 && heap[Math.floor((i - 1) / 2)] > heap[i]) {        @@4
    const p = Math.floor((i - 1) / 2);                              @@5
    [heap[i], heap[p]] = [heap[p], heap[i]];                        @@6
    i = p;                                                          @@7
  }
}

function pop(heap) {                                                @@8
  heap[0] = heap[heap.length - 1];                                  @@9
  heap.pop();                                                       @@10
  let i = 0;                                                        @@11
  while (true) {                                                    @@12
    let small = i;                                                  @@13
    for (const c of [2 * i + 1, 2 * i + 2]) {                       @@14
      if (c < heap.length && heap[c] < heap[small]) {               @@15
        small = c;                                                  @@16
      }
    }
    if (small === i) {                                              @@17
      return;                                                       @@18
    }
    [heap[i], heap[small]] = [heap[small], heap[i]];                @@19
    i = small;                                                      @@20
  }
}

const nums = [{{nums}}];                                            @@21
const k = {{k}};                                                    @@22
const heap = [];                                                    @@23
for (const x of nums) {                                             @@24
  push(heap, x);                                                    @@25
  if (heap.length > k) {                                            @@26
    pop(heap);                                                      @@27
  }
}
console.log(heap[0]);                                               @@28`,
      java: `
// The k-th largest value with a min-heap of size k, written by hand.
import java.util.*;

public class Main {
    static void push(List<Integer> heap, int x) {                               @@1
        heap.add(x);                                                            @@2
        int i = heap.size() - 1;                                                @@3
        while (i > 0 && heap.get((i - 1) / 2) > heap.get(i)) {                  @@4
            int p = (i - 1) / 2;                                                @@5
            Collections.swap(heap, i, p);                                       @@6
            i = p;                                                              @@7
        }
    }

    static void pop(List<Integer> heap) {                                       @@8
        heap.set(0, heap.get(heap.size() - 1));                                 @@9
        heap.remove(heap.size() - 1);                                           @@10
        int i = 0;                                                              @@11
        while (true) {                                                          @@12
            int small = i;                                                      @@13
            for (int c : new int[]{2 * i + 1, 2 * i + 2}) {                     @@14
                if (c < heap.size() && heap.get(c) < heap.get(small)) {         @@15
                    small = c;                                                  @@16
                }
            }
            if (small == i) {                                                   @@17
                return;                                                         @@18
            }
            Collections.swap(heap, i, small);                                   @@19
            i = small;                                                          @@20
        }
    }

    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                                @@21
        int k = {{k}};                                                          @@22
        List<Integer> heap = new ArrayList<>();                                 @@23
        for (int x : nums) {                                                    @@24
            push(heap, x);                                                      @@25
            if (heap.size() > k) {                                              @@26
                pop(heap);                                                      @@27
            }
        }
        System.out.println(heap.get(0));                                        @@28
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), K = t.args.k, H = [], HT = L('list', 'std::vector<int>&', 'Array', 'List<Integer>');
      const draw = (ex = {}, ptr = {}) => {
        const nodes = Object.fromEntries(H.map((v, i) => [i, { v, kids: [2 * i + 1, 2 * i + 2].map((c) => (c < H.length ? c : null)) }]));
        if (H.length) t.show('tree', { kind: 'tree', label: 'the heap as a tree: every parent ≤ its children', nodes, root: 0, binary: true, dx: 46, marks: { 0: 'found', ...ex }, ptrs: ptr });
        else t.show('tree', { kind: 'array', label: 'the heap as a tree: every parent ≤ its children', values: [], noindex: true });
        t.show('heap', { kind: 'array', label: 'the same heap as a list: children of i at 2i + 1 and 2i + 2', values: H, marks: { ...(H.length ? { 0: 'found' } : {}), ...ex }, ptrs: ptr });
      };
      const sync = () => t.obj('l1', 'list', H);
      const push = (x) => {
        t.call(L(`push(x = ${x})`, `push(x = ${x})`, `push(x = ${x})`, `push(x = ${x})`)); t.set('heap', { ref: 'l1' }, HT); t.set('x', x); draw(); t.step(1, `Add ${x}.`);
        H.push(x); sync(); let i = H.length - 1; draw({ [i]: 'cur' }); t.step(2, `Append ${x} at the end: the next free spot of the bottom level.`);
        t.set('i', i); draw({ [i]: 'cur' }, { i }); t.step(3, `It sits at index ${i}.`);
        for (;;) {
          const p = (i - 1) >> 1, up = i > 0 && H[p] > H[i]; t.cond(i > 0 ? `heap[parent] > heap[i]  →  ${H[p]} > ${H[i]}` : 'i == 0: at the top', up); draw({ [i]: 'cur' }, { i }); t.step(4, up ? `Its parent ${H[p]} is larger: the order is broken.` : i > 0 ? `Parent ${H[p]} ≤ ${H[i]}: in order.` : 'It reached the top.');
          if (!up) break;
          t.set('p', p); t.step(5, `Parent index (${i} − 1) // 2 = ${p}.`);
          [H[i], H[p]] = [H[p], H[i]]; sync(); draw({ [i]: 'swap', [p]: 'cur' }, { i: p }); t.step(6, `Swap: ${H[p]} moves up (sift up).`);
          i = p; t.set('i', i); t.step(7, `i = ${i}.`);
        }
        t.ret();
      };
      const pop = () => {
        t.call(L('pop()', 'pop()', 'pop()', 'pop()')); t.set('heap', { ref: 'l1' }, HT); draw({ 0: 'bad' }); t.step(8, `Remove the top, ${H[0]}: the smallest of the k + 1 values, so it cannot be among the k largest.`);
        const last = H.length - 1; H[0] = H[last]; sync(); draw({ 0: 'cur', [last]: 'skip' }); t.step(9, `Move the last value, ${H[last]}, to the top.`);
        H.pop(); sync(); draw({ 0: 'cur' }); t.step(10, 'Drop the last slot: the shape stays a complete tree.');
        let i = 0; t.set('i', 0); draw({ 0: 'cur' }, { i }); t.step(11, 'Now sift it down to its place.');
        for (;;) {
          t.cond('while True', true); t.step(12, 'Compare with its children.');
          let small = i; t.set('small', small); draw({ [i]: 'cur' }, { i }); t.step(13, 'Assume the node itself is the smallest of the three.');
          for (const c of [2 * i + 1, 2 * i + 2]) {
            t.set('c', c); t.step(14, c < H.length ? `Child at ${c}: ${H[c]}.` : `No child at index ${c}.`);
            const less = c < H.length && H[c] < H[small]; t.cond(c < H.length ? `heap[c] < heap[small]  →  ${H[c]} < ${H[small]}` : `c < len(heap)  →  ${c} < ${H.length}`, less); t.step(15, less ? `${H[c]} is smaller.` : 'Not smaller.');
            if (less) { small = c; t.set('small', small); draw({ [i]: 'cur', [small]: 'sel' }, { i }); t.step(16, `small = ${c}.`); }
          }
          const fine = t.cond(`small == i  →  ${small} == ${i}`, small === i); t.step(17, fine ? 'No child is smaller: in order.' : `The child ${H[small]} is smaller: swap them.`);
          if (fine) { draw(); t.step(18, 'return.'); break; }
          [H[i], H[small]] = [H[small], H[i]]; sync(); draw({ [i]: 'swap', [small]: 'cur' }, { i: small }); t.step(19, `Swap ${H[i]} and ${H[small]} (sift down).`);
          i = small; t.set('i', i); t.step(20, `i = ${i}.`);
        }
        t.ret();
      };
      t.set('nums', a, LIST); draw(); t.step(21, `Sorting would cost O(n log n). A heap of only k values costs O(n log k).`);
      t.set('k', K); t.step(22, `We want the ${K}rd largest.`);
      t.obj('l1', 'list', H); t.set('heap', { ref: 'l1' }, L('list', 'std::vector<int>', 'Array', 'List<Integer>')); draw(); t.step(23, 'A min-heap: the smallest value is always at index 0, the top.');
      for (const x of a) {
        t.set('x', x); draw(); t.step(24, `Next value: ${x}.`);
        t.step(25, `push(${x})`); push(x); draw(); t.step(25, `The heap holds ${H.length} value${H.length > 1 ? 's' : ''}.`);
        const over = t.cond(`len(heap) > k  →  ${H.length} > ${K}`, H.length > K); t.step(26, over ? `${H.length} values: one too many.` : `${H.length} ≤ ${K}: keep them all.`);
        if (over) { t.step(27, 'pop()'); pop(); draw(); t.step(27, `Back to ${K}: the ${K} largest seen so far.`); }
      }
      t.print(String(H[0])); t.step(28, `The heap holds the ${K} largest values; its top, ${H[0]}, is the smallest of them: the ${K}rd largest.`);
    },
  },
  {
    id: 'merge_intervals', name: 'Intervals: merge overlaps', chapter: '21 · Intervals and greedy',
    what: 'Sort intervals by start; then each one either overlaps the last merged interval (extend it) or starts a new one.',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    legend: { cur: 'looked at now', sel: 'being extended', done: 'merged' },
    inputs: [{ label: '[1,3] [8,10] [2,6] [15,18] [9,12]', args: {} }],
    expect: () => ({ '*': ['[1,6] [8,12] [15,18]'] }),
    src: {
      python: `
# Merge overlapping intervals.
intervals = [[1, 3], [8, 10], [2, 6], [15, 18], [9, 12]]      @@1
intervals.sort(key=lambda iv: iv[0])                          @@2
merged = [intervals[0]]                                       @@3
for start, end in intervals[1:]:                              @@4
    if start <= merged[-1][1]:                                @@5
        merged[-1][1] = max(merged[-1][1], end)               @@6
    else:
        merged.append([start, end])                           @@7
print(" ".join("[%d,%d]" % (s, e) for s, e in merged))        @@8`,
      cpp: `
// Merge overlapping intervals.
#include <algorithm>
#include <array>
#include <iostream>
#include <vector>

int main() {
    std::vector<std::array<int, 2>> intervals = {{1, 3}, {8, 10}, {2, 6}, {15, 18}, {9, 12}};   @@1
    std::sort(intervals.begin(), intervals.end());                                   @@2
    std::vector<std::array<int, 2>> merged = {intervals[0]};                        @@3
    for (size_t q = 1; q < intervals.size(); q++) {                                  @@4
        int start = intervals[q][0], end = intervals[q][1];
        if (start <= merged.back()[1]) {                                             @@5
            merged.back()[1] = std::max(merged.back()[1], end);                      @@6
        } else {
            merged.push_back({start, end});                                          @@7
        }
    }
    for (size_t p = 0; p < merged.size(); p++) std::cout << (p ? " " : "") << "[" << merged[p][0] << "," << merged[p][1] << "]";   @@8
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Merge overlapping intervals.
const intervals = [[1, 3], [8, 10], [2, 6], [15, 18], [9, 12]];        @@1
intervals.sort((a, b) => a[0] - b[0]);                                 @@2
const merged = [intervals[0]];                                         @@3
for (const [start, end] of intervals.slice(1)) {                       @@4
  if (start <= merged[merged.length - 1][1]) {                         @@5
    merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], end);   @@6
  } else {
    merged.push([start, end]);                                         @@7
  }
}
console.log(merged.map(([s, e]) => "[" + s + "," + e + "]").join(" "));   @@8`,
      java: `
// Merge overlapping intervals.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[][] intervals = {{1, 3}, {8, 10}, {2, 6}, {15, 18}, {9, 12}};        @@1
        Arrays.sort(intervals, (a, b) -> a[0] - b[0]);                         @@2
        List<int[]> merged = new ArrayList<>(List.of(intervals[0]));           @@3
        for (int q = 1; q < intervals.length; q++) {                           @@4
            int start = intervals[q][0], end = intervals[q][1];
            int[] last = merged.get(merged.size() - 1);
            if (start <= last[1]) {                                            @@5
                last[1] = Math.max(last[1], end);                              @@6
            } else {
                merged.add(new int[]{start, end});                             @@7
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int p = 0; p < merged.size(); p++) sb.append(p > 0 ? " " : "").append("[" + merged.get(p)[0] + "," + merged.get(p)[1] + "]");   @@8
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const IV = [[1, 3], [8, 10], [2, 6], [15, 18], [9, 12]], IT = L('list', 'std::vector<std::array<int, 2>>', 'Array', 'int[][]'), MT = L('list', 'std::vector<std::array<int, 2>>', 'Array', 'List<int[]>');
      let cur = IV.map((x) => [...x]); const merged = [];
      const draw = (k = null, ex = {}) => {
        t.show('iv', { kind: 'intervals', label: 'intervals', items: cur, lo: 0, hi: 19, unit: 30, tick: 2, marks: { ...(k !== null ? { [k]: 'cur' } : {}), ...ex.iv } });
        t.show('merged', { kind: 'intervals', label: 'merged', items: merged.length ? merged : [[0, 0]], lo: 0, hi: 19, unit: 30, tick: 2, marks: merged.length ? Object.fromEntries(merged.map((_, q) => [q, q === merged.length - 1 && ex.ext ? 'sel' : 'done'])) : {} });
      };
      t.set('intervals', cur, IT); draw(); t.step(1, 'Five intervals in no particular order. Two overlap when one starts before the other ends.');
      cur.sort((x, y) => x[0] - y[0]); t.set('intervals', cur, IT); draw(); t.step(2, 'Sort by start. Now an interval can only overlap the ones just before it: everything that started earlier and is still open has been merged into the last interval.');
      merged.push([...cur[0]]); t.set('merged', merged, MT); draw(0); t.step(3, `The first interval opens the merged list.`);
      for (let q = 1; ; q++) {
        if (q === cur.length) { draw(); t.step(4, 'Every interval has been placed.'); break; }
        const [s, e] = cur[q]; t.set('start', s); t.set('end', e); draw(q); t.step(4, `Next: [${s}, ${e}].`);
        const last = merged[merged.length - 1], ov = s <= last[1]; t.cond(`start <= last end  →  ${s} <= ${last[1]}`, ov); draw(q, { ext: ov }); t.step(5, ov ? `It starts before [${last[0]}, ${last[1]}] ends: they overlap.` : `It starts after ${last[1]}: a gap, so a new interval begins.`);
        if (ov) { const was = last[1]; last[1] = Math.max(was, e); t.set('merged', merged, MT); draw(q, { ext: true }); t.step(6, `The end becomes max(${was}, ${e}) = ${last[1]}: [${last[0]}, ${last[1]}]. The max matters: [1, 10] followed by [2, 3] must stay [1, 10].`); }
        else { merged.push([s, e]); t.set('merged', merged, MT); draw(q); t.step(7, `Start [${s}, ${e}].`); }
      }
      t.print(merged.map(([s, e]) => `[${s},${e}]`).join(' ')); t.step(8, 'Sorting dominates: O(n log n); the sweep itself is one pass.');
    },
  },
  {
    id: 'jump_game', name: 'Greedy: how far can you reach?', chapter: '21 · Intervals and greedy',
    what: 'Each value is the longest jump from there; keep only the farthest index reachable so far, a greedy choice that never needs undoing.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { win: 'reachable', bad: 'stuck here' },
    inputs: [{ label: '[2, 3, 1, 1, 4]', args: { nums: '2, 3, 1, 1, 4' } }, { label: '[3, 2, 1, 0, 4]', args: { nums: '3, 2, 1, 0, 4' } }],
    expect: ({ nums }) => { const a = parse(nums); let r = 0; for (let i = 0; i < a.length && i <= r; i++) r = Math.max(r, i + a[i]); return { '*': [r >= a.length - 1 ? 'yes' : 'no'] }; },
    src: {
      python: `
# Can you reach the last index? nums[i] is the longest jump from i.
nums = [{{nums}}]                                      @@1
reach = 0                                              @@2
for i in range(len(nums)):                             @@3
    if i > reach:                                      @@4
        break                                          @@5
    reach = max(reach, i + nums[i])                    @@6
print("yes" if reach >= len(nums) - 1 else "no")       @@7`,
      cpp: `
// Can you reach the last index? nums[i] is the longest jump from i.
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                                     @@1
    int reach = 0;                                                          @@2
    for (int i = 0; i < (int)nums.size(); i++) {                            @@3
        if (i > reach) {                                                    @@4
            break;                                                          @@5
        }
        reach = std::max(reach, i + nums[i]);                               @@6
    }
    std::cout << (reach >= (int)nums.size() - 1 ? "yes" : "no") << "\\n";   @@7
    return 0;
}`,
      javascript: `
// Can you reach the last index? nums[i] is the longest jump from i.
const nums = [{{nums}}];                                   @@1
let reach = 0;                                             @@2
for (let i = 0; i < nums.length; i++) {                    @@3
  if (i > reach) {                                         @@4
    break;                                                 @@5
  }
  reach = Math.max(reach, i + nums[i]);                    @@6
}
console.log(reach >= nums.length - 1 ? "yes" : "no");      @@7`,
      java: `
// Can you reach the last index? nums[i] is the longest jump from i.
public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                        @@1
        int reach = 0;                                                  @@2
        for (int i = 0; i < nums.length; i++) {                         @@3
            if (i > reach) {                                            @@4
                break;                                                  @@5
            }
            reach = Math.max(reach, i + nums[i]);                       @@6
        }
        System.out.println(reach >= nums.length - 1 ? "yes" : "no");    @@7
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length; let reach = 0;
      const draw = (i, ex = {}) => t.show('nums', { kind: 'array', label: 'nums: the longest jump from each index', values: a, ptrs: i !== null && i < n ? { i } : {}, marks: { ...(i !== null && i < n ? { [i]: 'cur' } : {}), ...ex }, ranges: [{ from: 0, to: Math.min(reach, n - 1), label: `reach ${reach}` }] });
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', label: 'nums: the longest jump from each index', values: a }); t.step(1, 'Trying every sequence of jumps branches out like backtracking. One number is enough instead: the farthest index reachable so far.');
      t.set('reach', 0); draw(null); t.step(2, 'At the start only index 0 is reachable.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'len(nums)'); draw(go ? i : null); t.step(3, go ? `Index ${i}.` : 'Every index was reachable.');
        if (!go) break;
        const stuck = t.cond(`i > reach  →  ${i} > ${reach}`, i > reach); draw(i, stuck ? { [i]: 'bad' } : {}); t.step(4, stuck ? `Index ${i} lies beyond everything reachable: no jump gets here.` : `Index ${i} is reachable.`);
        if (stuck) { t.step(5, 'break.'); break; }
        const nr = Math.max(reach, i + a[i]), grew = nr > reach; reach = nr; t.set('reach', reach); draw(i); t.step(6, grew ? `From ${i} a jump of up to ${a[i]} reaches ${i + a[i]}: reach grows to ${reach}.` : `${i} + ${a[i]} = ${i + a[i]} does not beat ${reach}.`);
      }
      const ok = reach >= n - 1; t.print(ok ? 'yes' : 'no'); t.step(7, ok ? `reach ${reach} ≥ ${n - 1}: yes. Greedy works because a larger reach is never worse: it contains every smaller one.` : `Stuck: the 0 at index ${a.indexOf(0)} is a wall every path lands on.`);
    },
  },
];
