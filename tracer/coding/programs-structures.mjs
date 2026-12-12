// Coding programs, part 5: linked lists (in-place reversal, fast and slow pointers), stacks, monotonic stack
// and deque, backtracking and divide and conquer. Helpers that only build the input (build, safe, merge)
// sit above the traced code and run silently: their topic is elsewhere.
import { L, forRange, nums as parse, JOIN_CPP, JOIN_JAVA } from './tracer.mjs';

const NODE = L('Node', 'Node*', 'Node', 'Node'), LIST = L('list', 'std::vector<int>', 'Array', 'int[]');
const marks = (n, f) => Object.fromEntries([...Array(n).keys()].map((k) => [k, f(k)]).filter((e) => e[1]));
const NODE_SRC = {
  python: `class Node:\n    def __init__(self, val, next=None):\n        self.val = val\n        self.next = next`,
  cpp: `struct Node {\n    int val;\n    Node* next;\n};`,
  javascript: `class Node {\n  constructor(val, next = null) {\n    this.val = val;\n    this.next = next;\n  }\n}`,
  java: `    static class Node {\n        int val;\n        Node next;\n        Node(int val, Node next) { this.val = val; this.next = next; }\n    }`,
};

export default [
  {
    id: 'reverse_list', name: 'Linked list: in-place reversal', chapter: '16 · Linked lists',
    what: 'Turn every arrow of a linked list around with three pointers, prev, curr and next, without copying a single node.',
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { done: 'already reversed', cur: 'curr' },
    inputs: [{ label: '1 → 2 → 3 → 4 → 5', args: { vals: '1, 2, 3, 4, 5' } }],
    expect: ({ vals }) => ({ '*': [parse(vals).reverse().join(' ') + ' '] }),
    src: {
      python: `
# Reverse a linked list in place by turning every arrow around.
${NODE_SRC.python}

def build(vals):  # links the nodes (not traced)
    head = None
    for v in reversed(vals):
        head = Node(v, head)
    return head

head = build([{{vals}}])         @@1
prev, curr = None, head          @@2
while curr:                      @@3
    nxt = curr.next              @@4
    curr.next = prev             @@5
    prev = curr                  @@6
    curr = nxt                   @@7
head = prev                      @@8
node = head                      @@9
while node:                      @@10
    print(node.val, end=" ")     @@11
    node = node.next             @@12
print()                          @@13`,
      cpp: `
// Reverse a linked list in place by turning every arrow around.
#include <iostream>
#include <vector>

${NODE_SRC.cpp}

Node* build(const std::vector<int>& vals) {  // links the nodes (not traced)
    Node* head = nullptr;
    for (auto it = vals.rbegin(); it != vals.rend(); ++it) head = new Node{*it, head};
    return head;
}

int main() {
    Node* head = build({{{vals}}});              @@1
    Node* prev = nullptr;
    Node* curr = head;                           @@2
    while (curr != nullptr) {                    @@3
        Node* nxt = curr->next;                  @@4
        curr->next = prev;                       @@5
        prev = curr;                             @@6
        curr = nxt;                              @@7
    }
    head = prev;                                 @@8
    Node* node = head;                           @@9
    while (node != nullptr) {                    @@10
        std::cout << node->val << " ";           @@11
        node = node->next;                       @@12
    }
    std::cout << "\\n";                           @@13
    return 0;
}`,
      javascript: `
// Reverse a linked list in place by turning every arrow around.
${NODE_SRC.javascript}

function build(vals) {  // links the nodes (not traced)
  let head = null;
  for (const v of [...vals].reverse()) head = new Node(v, head);
  return head;
}

let head = build([{{vals}}]);              @@1
let prev = null, curr = head;              @@2
while (curr !== null) {                    @@3
  const nxt = curr.next;                   @@4
  curr.next = prev;                        @@5
  prev = curr;                             @@6
  curr = nxt;                              @@7
}
head = prev;                               @@8
let node = head;                           @@9
while (node !== null) {                    @@10
  process.stdout.write(node.val + " ");    @@11
  node = node.next;                        @@12
}
console.log();                             @@13`,
      java: `
// Reverse a linked list in place by turning every arrow around.
public class Main {
${NODE_SRC.java}

    static Node build(int[] vals) {  // links the nodes (not traced)
        Node head = null;
        for (int k = vals.length - 1; k >= 0; k--) head = new Node(vals[k], head);
        return head;
    }

    public static void main(String[] args) {
        Node head = build(new int[]{{{vals}}});      @@1
        Node prev = null, curr = head;               @@2
        while (curr != null) {                       @@3
            Node nxt = curr.next;                    @@4
            curr.next = prev;                        @@5
            prev = curr;                             @@6
            curr = nxt;                              @@7
        }
        head = prev;                                 @@8
        Node node = head;                            @@9
        while (node != null) {                       @@10
            System.out.print(node.val + " ");        @@11
            node = node.next;                        @@12
        }
        System.out.println();                        @@13
    }
}`,
    },
    run(t) {
      const v = parse(t.args.vals), n = v.length, next = v.map((_, k) => (k + 1 < n ? k + 1 : null)), P = { head: 0, prev: null, curr: 0, nxt: null, node: null };
      const ref = (k) => (k === null ? null : { ref: `n${k + 1}` }), done = new Set();
      const heap = (k) => t.obj(`n${k + 1}`, 'Node', { val: v[k], next: ref(next[k]) });
      const draw = () => t.show('list', { kind: 'list', label: 'the nodes in memory (they never move; only the arrows change)', nodes: v.map((x, k) => ({ id: k, v: x, next: next[k] })), ptrs: Object.fromEntries(Object.entries(P).filter(([, x]) => x !== null)), marks: { ...Object.fromEntries([...done].map((k) => [k, 'done'])), ...(P.curr !== null ? { [P.curr]: 'cur' } : {}) } });
      const setP = (name, k) => { P[name] = k; t.set(name, ref(k), NODE); };
      v.forEach((_, k) => heap(k)); setP('head', 0); draw(); t.step(1, `${n} nodes, each holding a value and a reference to the next. Only head is known: reaching node k means following k arrows.`);
      setP('prev', null); setP('curr', 0); draw(); t.step(2, 'prev = nothing yet (the new end), curr = the first node.');
      for (;;) {
        const go = P.curr !== null; t.cond(L(`curr is not None  →  ${go}`, `curr != nullptr  →  ${go}`, `curr !== null  →  ${go}`, `curr != null  →  ${go}`), go); draw(); t.step(3, go ? `curr is node ${v[P.curr]}.` : 'curr fell off the end: every arrow has been turned.');
        if (!go) break;
        setP('nxt', next[P.curr]); draw(); t.step(4, P.nxt === null ? 'Save the next node: there is none.' : `Save the next node (${v[P.nxt]}) first: the next line overwrites the only arrow leading to it.`);
        next[P.curr] = P.prev; heap(P.curr); done.add(P.curr); draw(); t.step(5, P.prev === null ? `Node ${v[P.curr]} will be the last: its arrow now points to nothing.` : `Turn the arrow: node ${v[P.curr]} now points back to ${v[P.prev]}.`);
        setP('prev', P.curr); draw(); t.step(6, `prev moves up to node ${v[P.prev]}: everything up to here is reversed.`);
        setP('curr', P.nxt); draw(); t.step(7, P.curr === null ? 'curr moves on: nothing left.' : `curr moves on to node ${v[P.curr]}, thanks to the saved reference.`);
      }
      setP('head', P.prev); draw(); t.step(8, `The old last node, ${v[P.head]}, is the new head.`);
      setP('node', P.head); draw(); t.step(9, 'Walk the list from the new head to print it.');
      for (;;) {
        const go = P.node !== null; t.cond(L(`node is not None  →  ${go}`, `node != nullptr  →  ${go}`, `node !== null  →  ${go}`, `node != null  →  ${go}`), go); draw(); t.step(10, go ? `At node ${v[P.node]}.` : 'End of the list.');
        if (!go) break;
        t.write(`${v[P.node]} `); t.step(11, `Print ${v[P.node]}.`);
        setP('node', next[P.node]); draw(); t.step(12, 'Follow the arrow.');
      }
      t.print(''); t.step(13, 'Reversed in one pass with three pointers and no new nodes: O(n) time, O(1) extra space.');
    },
  },
  {
    id: 'cycle_detect', name: 'Linked list: fast and slow pointers', chapter: '16 · Linked lists',
    what: "Floyd's cycle detection: a pointer moving two steps catches one moving one step only if the list loops; then find where the loop starts.",
    complexity: { time: 'O(n)', space: 'O(1)' },
    legend: { cur: 'slow and fast meet', found: 'the cycle starts here' },
    inputs: [{ label: '1 … 8, the last points back to 4', args: { vals: '1, 2, 3, 4, 5, 6, 7, 8', pos: 3 } }, { label: '1 … 5, no cycle', args: { vals: '1, 2, 3, 4, 5', pos: -1 } }],
    expect: ({ vals, pos }) => ({ '*': [pos < 0 ? 'no cycle' : `cycle starts at ${parse(vals)[pos]}`] }),
    src: {
      python: `
# Floyd: does the list loop back, and where does the loop start?
${NODE_SRC.python}

def build(vals, pos):  # links the nodes; the last one points back to index pos (-1: nowhere)
    nodes = [Node(v) for v in vals]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if pos >= 0:
        nodes[-1].next = nodes[pos]
    return nodes[0]

head = build([{{vals}}], {{pos}})       @@1
slow, fast = head, head                 @@2
met = False                             @@3
while fast and fast.next:               @@4
    slow = slow.next                    @@5
    fast = fast.next.next               @@6
    if slow is fast:                    @@7
        met = True                      @@8
        break                           @@9
if not met:                             @@10
    print("no cycle")                   @@11
else:
    slow = head                         @@12
    while slow is not fast:             @@13
        slow = slow.next                @@14
        fast = fast.next                @@15
    print("cycle starts at", slow.val)  @@16`,
      cpp: `
// Floyd: does the list loop back, and where does the loop start?
#include <iostream>
#include <vector>

${NODE_SRC.cpp}

Node* build(const std::vector<int>& vals, int pos) {  // links the nodes (not traced)
    std::vector<Node*> nodes;
    for (int v : vals) nodes.push_back(new Node{v, nullptr});
    for (size_t k = 0; k + 1 < nodes.size(); k++) nodes[k]->next = nodes[k + 1];
    if (pos >= 0) nodes.back()->next = nodes[pos];
    return nodes[0];
}

int main() {
    Node* head = build({{{vals}}}, {{pos}});                       @@1
    Node* slow = head;
    Node* fast = head;                                             @@2
    bool met = false;                                              @@3
    while (fast != nullptr && fast->next != nullptr) {             @@4
        slow = slow->next;                                         @@5
        fast = fast->next->next;                                   @@6
        if (slow == fast) {                                        @@7
            met = true;                                            @@8
            break;                                                 @@9
        }
    }
    if (!met) {                                                    @@10
        std::cout << "no cycle\\n";                                 @@11
    } else {
        slow = head;                                               @@12
        while (slow != fast) {                                     @@13
            slow = slow->next;                                     @@14
            fast = fast->next;                                     @@15
        }
        std::cout << "cycle starts at " << slow->val << "\\n";      @@16
    }
    return 0;
}`,
      javascript: `
// Floyd: does the list loop back, and where does the loop start?
${NODE_SRC.javascript}

function build(vals, pos) {  // links the nodes (not traced)
  const nodes = vals.map((v) => new Node(v));
  for (let k = 0; k + 1 < nodes.length; k++) nodes[k].next = nodes[k + 1];
  if (pos >= 0) nodes[nodes.length - 1].next = nodes[pos];
  return nodes[0];
}

const head = build([{{vals}}], {{pos}});          @@1
let slow = head, fast = head;                     @@2
let met = false;                                  @@3
while (fast !== null && fast.next !== null) {     @@4
  slow = slow.next;                               @@5
  fast = fast.next.next;                          @@6
  if (slow === fast) {                            @@7
    met = true;                                   @@8
    break;                                        @@9
  }
}
if (!met) {                                       @@10
  console.log("no cycle");                        @@11
} else {
  slow = head;                                    @@12
  while (slow !== fast) {                         @@13
    slow = slow.next;                             @@14
    fast = fast.next;                             @@15
  }
  console.log("cycle starts at", slow.val);       @@16
}`,
      java: `
// Floyd: does the list loop back, and where does the loop start?
public class Main {
${NODE_SRC.java}

    static Node build(int[] vals, int pos) {  // links the nodes (not traced)
        Node[] nodes = new Node[vals.length];
        for (int k = vals.length - 1; k >= 0; k--) nodes[k] = new Node(vals[k], k + 1 < vals.length ? nodes[k + 1] : null);
        if (pos >= 0) nodes[vals.length - 1].next = nodes[pos];
        return nodes[0];
    }

    public static void main(String[] args) {
        Node head = build(new int[]{{{vals}}}, {{pos}});               @@1
        Node slow = head, fast = head;                                 @@2
        boolean met = false;                                           @@3
        while (fast != null && fast.next != null) {                    @@4
            slow = slow.next;                                          @@5
            fast = fast.next.next;                                     @@6
            if (slow == fast) {                                        @@7
                met = true;                                            @@8
                break;                                                 @@9
            }
        }
        if (!met) {                                                    @@10
            System.out.println("no cycle");                            @@11
        } else {
            slow = head;                                               @@12
            while (slow != fast) {                                     @@13
                slow = slow.next;                                      @@14
                fast = fast.next;                                      @@15
            }
            System.out.println("cycle starts at " + slow.val);         @@16
        }
    }
}`,
    },
    run(t) {
      const v = parse(t.args.vals), pos = t.args.pos, n = v.length, next = v.map((_, k) => (k + 1 < n ? k + 1 : pos >= 0 ? pos : null)), P = { slow: 0, fast: 0 };
      const ref = (k) => (k === null ? null : { ref: `n${k + 1}` });
      const draw = (mk = {}) => t.show('list', { kind: 'list', label: pos >= 0 ? `the last node points back to node ${v[pos]}` : 'a list that ends', nodes: v.map((x, k) => ({ id: k, v: x, next: next[k] })), ptrs: Object.fromEntries(Object.entries(P).filter(([, x]) => x !== null)), marks: mk });
      const setP = (name, k) => { P[name] = k; t.set(name, ref(k), NODE); };
      v.forEach((x, k) => t.obj(`n${k + 1}`, 'Node', { val: x, next: ref(next[k]) })); t.set('head', ref(0), NODE); draw(); t.step(1, pos >= 0 ? `The last node points back to node ${v[pos]}: following arrows never ends. A loop "until next is null" would run forever.` : 'An ordinary list ending in null.');
      setP('slow', 0); setP('fast', 0); draw(); t.step(2, 'Both start at head. slow will take one step at a time, fast two.');
      t.set('met', false); t.step(3, 'Not met yet.');
      let met = false;
      for (let round = 1; ; round++) {
        const go = P.fast !== null && next[P.fast] !== null; t.cond(L(`fast and fast.next  →  ${go}`, `fast != nullptr && fast->next != nullptr  →  ${go}`, `fast !== null && fast.next !== null  →  ${go}`, `fast != null && fast.next != null  →  ${go}`), go); draw(); t.step(4, go ? `Round ${round}.` : 'fast reached the end of the list: a list with an end has no cycle.');
        if (!go) break;
        setP('slow', next[P.slow]); draw(); t.step(5, `slow takes one step, to ${v[P.slow]}.`);
        setP('fast', next[next[P.fast]]); draw(); t.step(6, P.fast === null ? 'fast takes two steps and runs off the end.' : `fast takes two steps, to ${v[P.fast]}. Inside a loop it gains one place per round on slow, so it cannot jump over it.`);
        const same = P.slow === P.fast; t.cond(L(`slow is fast  →  ${same}`, `slow == fast  →  ${same}`, `slow === fast  →  ${same}`, `slow == fast  →  ${same}`), same); draw(same ? { [P.slow]: 'cur' } : {}); t.step(7, same ? `They meet at node ${v[P.slow]}: there is a cycle.` : 'Not the same node.');
        if (same) { met = true; t.set('met', true); t.step(8, 'Remember it.'); t.step(9, 'break.'); break; }
      }
      t.cond(`not met  →  ${!met}`, !met); t.step(10, met ? 'A cycle: now find its first node.' : 'No meeting.');
      if (!met) { t.print('no cycle'); t.step(11, 'No cycle, decided with two pointers and no memory of visited nodes.'); return; }
      setP('slow', 0); draw({ [P.fast]: 'cur' }); t.step(12, 'Put slow back at head; fast stays at the meeting point. Now both move one step at a time.');
      for (;;) {
        const diff = P.slow !== P.fast; t.cond(L(`slow is not fast  →  ${diff}`, `slow != fast  →  ${diff}`, `slow !== fast  →  ${diff}`, `slow != fast  →  ${diff}`), diff); draw(diff ? {} : { [P.slow]: 'found' }); t.step(13, diff ? 'Not together yet.' : `Together at node ${v[P.slow]}: the start of the cycle.`);
        if (!diff) break;
        setP('slow', next[P.slow]); draw(); t.step(14, `slow → ${v[P.slow]}.`);
        setP('fast', next[P.fast]); draw(); t.step(15, `fast → ${v[P.fast]}.`);
      }
      t.print(`cycle starts at ${v[P.slow]}`); draw({ [P.slow]: 'found' }); t.step(16, 'Why it works: the distance from head to the cycle start equals the distance from the meeting point to the start, going round the loop.');
    },
  },
  {
    id: 'valid_parens', name: 'Stack: matching brackets', chapter: '17 · Stacks and queues',
    what: 'Last in, first out: every closing bracket must match the most recent unmatched opening one, which is the top of a stack.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    legend: { sel: 'pushed', found: 'matched', bad: 'mismatch' },
    inputs: [{ label: '"{[()()]}"', args: { s: '{[()()]}' } }, { label: '"([)]"', args: { s: '([)]' } }, { label: '"(("', args: { s: '((' } }],
    expect: ({ s }) => { const st = []; for (const c of s) { if ('([{'.includes(c)) st.push(c); else if (st.pop() !== { ')': '(', ']': '[', '}': '{' }[c]) return { '*': ['invalid'] }; } return { '*': [st.length ? 'invalid' : 'valid'] }; },
    src: {
      python: `
# Brackets match when every closer meets the latest unmatched opener: a stack.
s = "{{s}}"                                          @@1
pairs = {")": "(", "]": "[", "}": "{"}               @@2
stack = []                                           @@3
ok = True                                            @@4
for ch in s:                                         @@5
    if ch in "([{":                                  @@6
        stack.append(ch)                             @@7
    elif not stack or stack[-1] != pairs[ch]:        @@8
        ok = False                                   @@9
        break                                        @@10
    else:
        stack.pop()                                  @@11
print("valid" if ok and not stack else "invalid")    @@12`,
      cpp: `
// Brackets match when every closer meets the latest unmatched opener: a stack.
#include <iostream>
#include <map>
#include <stack>
#include <string>

int main() {
    std::string s = "{{s}}";                                                    @@1
    std::map<char, char> pairs = {{')', '('}, {']', '['}, {'}', '{'}};          @@2
    std::stack<char> stack;                                                     @@3
    bool ok = true;                                                             @@4
    for (char ch : s) {                                                         @@5
        if (std::string("([{").find(ch) != std::string::npos) {                 @@6
            stack.push(ch);                                                     @@7
        } else if (stack.empty() || stack.top() != pairs[ch]) {                 @@8
            ok = false;                                                         @@9
            break;                                                              @@10
        } else {
            stack.pop();                                                        @@11
        }
    }
    std::cout << (ok && stack.empty() ? "valid" : "invalid") << "\\n";          @@12
    return 0;
}`,
      javascript: `
// Brackets match when every closer meets the latest unmatched opener: a stack.
const s = "{{s}}";                                                   @@1
const pairs = { ")": "(", "]": "[", "}": "{" };                      @@2
const stack = [];                                                    @@3
let ok = true;                                                       @@4
for (const ch of s) {                                                @@5
  if ("([{".includes(ch)) {                                          @@6
    stack.push(ch);                                                  @@7
  } else if (!stack.length || stack[stack.length - 1] !== pairs[ch]) {   @@8
    ok = false;                                                      @@9
    break;                                                           @@10
  } else {
    stack.pop();                                                     @@11
  }
}
console.log(ok && !stack.length ? "valid" : "invalid");              @@12`,
      java: `
// Brackets match when every closer meets the latest unmatched opener: a stack.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        String s = "{{s}}";                                                         @@1
        Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');     @@2
        Deque<Character> stack = new ArrayDeque<>();                                @@3
        boolean ok = true;                                                          @@4
        for (char ch : s.toCharArray()) {                                           @@5
            if ("([{".indexOf(ch) >= 0) {                                           @@6
                stack.push(ch);                                                     @@7
            } else if (stack.isEmpty() || !stack.peek().equals(pairs.get(ch))) {    @@8
                ok = false;                                                         @@9
                break;                                                              @@10
            } else {
                stack.pop();                                                        @@11
            }
        }
        System.out.println(ok && stack.isEmpty() ? "valid" : "invalid");           @@12
    }
}`,
    },
    run(t) {
      const s = t.args.s, n = s.length, st = [], role = {}, PR = { ')': '(', ']': '[', '}': '{' }; let ok = true;
      const ST = L('list', 'std::stack<char>', 'Array', 'Deque<Character>'), CHAR = L('str', 'char', 'string', 'char');
      const draw = (k, ex = {}, top) => { t.show('s', { kind: 'array', label: 's', values: [...s], ptrs: k === null ? {} : { ch: k }, marks: { ...role, ...ex } }); t.show('stack', { kind: 'stack', label: 'stack', values: st.map((x) => x.c), marks: top ? { [st.length - 1]: top } : {}, min: 4, beside: true }); };
      t.set('s', s, L('str', 'std::string', 'string', 'String')); draw(null); t.step(1, 'Brackets nest: the innermost opened must be the first closed. That order, last in first out, is exactly a stack.');
      t.set('pairs', { map: Object.entries(PR) }, L('dict', 'std::map<char, char>', 'Object', 'Map<Character, Character>')); t.step(2, 'Which opener each closer needs.');
      t.set('stack', [], ST); t.step(3, 'Openers waiting for their closer. Only the top is ever looked at.');
      t.set('ok', true); t.step(4, 'No mismatch yet.');
      for (let k = 0; ; k++) {
        if (k === n) { draw(null); t.step(5, 'The whole string has been read.'); break; }
        const ch = s[k]; t.set('ch', ch, CHAR); draw(k, { [k]: 'cur' }); t.step(5, `Next: '${ch}'.`);
        const open = t.cond(L(`ch in "([{"  →  ${'([{'.includes(ch)}`, `"([{" contains '${ch}'  →  ${'([{'.includes(ch)}`, `"([{".includes("${ch}")  →  ${'([{'.includes(ch)}`, `"([{".indexOf('${ch}') >= 0  →  ${'([{'.includes(ch)}`), '([{'.includes(ch)); t.step(6, open ? 'An opener.' : 'A closer.');
        if (open) { st.push({ c: ch, k }); role[k] = 'sel'; t.set('stack', st.map((x) => x.c), ST); draw(k, {}, 'sel'); t.step(7, `Push '${ch}': it waits for its '${Object.keys(PR).find((c) => PR[c] === ch)}'.`); continue; }
        const top = st.length ? st[st.length - 1] : null, bad = !top || top.c !== PR[ch];
        t.cond(L(`not stack or stack[-1] != pairs[ch]  →  ${bad}`, `stack.empty() || stack.top() != '${PR[ch]}'  →  ${bad}`, `!stack.length || top !== "${PR[ch]}"  →  ${bad}`, `stack.isEmpty() || peek != '${PR[ch]}'  →  ${bad}`), bad);
        draw(k, bad ? { [k]: 'bad', ...(top ? { [top.k]: 'bad' } : {}) } : {}, bad ? (top ? 'bad' : undefined) : 'found');
        t.step(8, !top ? `'${ch}' closes something, but nothing is open.` : bad ? `'${ch}' needs '${PR[ch]}', but the latest opener is '${top.c}': crossed brackets.` : `'${ch}' matches the top, '${top.c}'.`);
        if (bad) { ok = false; t.set('ok', false); t.step(9, 'Mismatch.'); t.step(10, 'break: no need to read further.'); break; }
        st.pop(); role[k] = 'found'; role[top.k] = 'found'; t.set('stack', st.map((x) => x.c), ST); draw(k); t.step(11, 'Pop: that pair is closed.');
      }
      const good = ok && !st.length; t.print(good ? 'valid' : 'invalid'); t.step(12, good ? 'valid: every closer found its opener and nothing is left open.' : ok ? `invalid: ${st.length} opener${st.length > 1 ? 's were' : ' was'} never closed; the stack is not empty.` : 'invalid.');
    },
  },
  {
    id: 'next_greater', name: 'Monotonic stack', chapter: '17 · Stacks and queues',
    what: 'For every value, the next larger one to its right: a stack of the values still waiting, always decreasing.',
    complexity: { time: 'O(n)', space: 'O(n)' },
    legend: { sel: 'waiting in the stack', done: 'answered', cur: 'the new value' },
    inputs: [{ label: '[2, 1, 2, 4, 3]', args: { nums: '2, 1, 2, 4, 3' } }, { label: '[6, 5, 4, 7, 1, 8]', args: { nums: '6, 5, 4, 7, 1, 8' } }],
    expect: ({ nums }) => { const a = parse(nums); return { '*': [a.map((x, i) => a.slice(i + 1).find((y) => y > x) ?? -1).join(' ')] }; },
    src: {
      python: `
# For each value, the next larger value to its right (-1 if none).
nums = [{{nums}}]                                    @@1
ans = [-1] * len(nums)                               @@2
stack = []                                           @@3
for i in range(len(nums)):                           @@4
    while stack and nums[stack[-1]] < nums[i]:       @@5
        ans[stack.pop()] = nums[i]                   @@6
    stack.append(i)                                  @@7
print(" ".join(map(str, ans)))                       @@8`,
      cpp: `
// For each value, the next larger value to its right (-1 if none).
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                                  @@1
    std::vector<int> ans(nums.size(), -1);                               @@2
    std::vector<int> stack;                                              @@3
    for (int i = 0; i < (int)nums.size(); i++) {                         @@4
        while (!stack.empty() && nums[stack.back()] < nums[i]) {         @@5
            ans[stack.back()] = nums[i]; stack.pop_back();               @@6
        }
        stack.push_back(i);                                              @@7
    }
    ${JOIN_CPP('ans')}   @@8
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// For each value, the next larger value to its right (-1 if none).
const nums = [{{nums}}];                                             @@1
const ans = new Array(nums.length).fill(-1);                         @@2
const stack = [];                                                    @@3
for (let i = 0; i < nums.length; i++) {                              @@4
  while (stack.length && nums[stack[stack.length - 1]] < nums[i]) {  @@5
    ans[stack.pop()] = nums[i];                                      @@6
  }
  stack.push(i);                                                     @@7
}
console.log(ans.join(" "));                                          @@8`,
      java: `
// For each value, the next larger value to its right (-1 if none).
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                         @@1
        int[] ans = new int[nums.length];
        Arrays.fill(ans, -1);                                            @@2
        Deque<Integer> stack = new ArrayDeque<>();                       @@3
        for (int i = 0; i < nums.length; i++) {                          @@4
            while (!stack.isEmpty() && nums[stack.peek()] < nums[i]) {   @@5
                ans[stack.pop()] = nums[i];                              @@6
            }
            stack.push(i);                                               @@7
        }
        ${JOIN_JAVA('ans')}   @@8
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, ans = Array(n).fill(-1), st = [], ok = new Set();
      const ST = L('list', 'std::vector<int>', 'Array', 'Deque<Integer>');
      const draw = (i, ex = {}) => {
        t.show('nums', { kind: 'array', values: a, ptrs: i !== null && i < n ? { i } : {}, marks: { ...Object.fromEntries(st.map((k) => [k, 'sel'])), ...Object.fromEntries([...ok].map((k) => [k, 'done'])), ...(i !== null && i < n ? { [i]: 'cur' } : {}), ...ex } });
        t.show('stack', { kind: 'stack', label: 'stack: index (value)', values: st.map((k) => `${k} (${a[k]})`), marks: {}, min: 3, beside: true });
        t.show('ans', { kind: 'array', label: 'ans', values: ans, marks: Object.fromEntries([...ok].map((k) => [k, 'found'])) });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'For each value, scanning right until something larger costs O(n²) in the worst case. A stack does it in one pass.');
      t.set('ans', ans, LIST); draw(null); t.step(2, '-1 means "nothing larger to the right", the answer for any value still waiting at the end.');
      t.set('stack', [], ST); t.step(3, 'The indices still waiting for a larger value. From bottom to top their values decrease: a larger value would already have answered the ones below it.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'len(nums)'); draw(go ? i : null); t.step(4, go ? `The new value ${a[i]}.` : 'Everything still waiting keeps -1.');
        if (!go) break;
        for (;;) {
          const top = st.length ? st[st.length - 1] : null, pop = top !== null && a[top] < a[i];
          t.cond(top === null ? 'stack is empty' : `nums[top] < nums[i]  →  ${a[top]} < ${a[i]}`, pop); draw(i); t.step(5, pop ? `${a[i]} is larger than the waiting ${a[top]}: it is its answer.` : top === null ? 'Nobody is waiting.' : `${a[top]} ≥ ${a[i]}: it keeps waiting, and so does everything below it (they are even larger).`);
          if (!pop) break;
          st.pop(); ans[top] = a[i]; ok.add(top); t.set('stack', [...st], ST); t.set('ans', ans, LIST); t.focus('ans', top); draw(i); t.step(6, `ans[${top}] = ${a[i]}; pop index ${top}.`);
        }
        st.push(i); t.set('stack', [...st], ST); draw(i); t.step(7, `Push index ${i}: now ${a[i]} waits for something larger.`);
      }
      t.print(ans.join(' ')); t.step(8, 'Each index is pushed once and popped at most once: 2n operations, although there is a loop inside a loop.');
    },
  },
  {
    id: 'window_max', name: 'Monotonic deque', chapter: '17 · Stacks and queues',
    what: 'The maximum of every window of k: a double-ended queue of indices whose values decrease; the front is always the maximum.',
    complexity: { time: 'O(n)', space: 'O(k)' },
    legend: { sel: 'in the deque', found: 'front = window maximum', skip: 'dropped for good' },
    inputs: [{ label: '[1, 3, -1, -3, 5, 3, 6, 7], k = 3', args: { nums: '1, 3, -1, -3, 5, 3, 6, 7', k: 3 } }],
    expect: ({ nums, k }) => { const a = parse(nums), o = []; for (let i = k - 1; i < a.length; i++) o.push(Math.max(...a.slice(i - k + 1, i + 1))); return { '*': [o.join(' ')] }; },
    src: {
      python: `
# The maximum of every window of k values: a deque of indices.
from collections import deque

nums = [{{nums}}]                                @@1
k = {{k}}                                        @@2
dq = deque()                                     @@3
out = []                                         @@4
for i in range(len(nums)):                       @@5
    if dq and dq[0] <= i - k:                    @@6
        dq.popleft()                             @@7
    while dq and nums[dq[-1]] < nums[i]:         @@8
        dq.pop()                                 @@9
    dq.append(i)                                 @@10
    if i >= k - 1:                               @@11
        out.append(nums[dq[0]])                  @@12
print(" ".join(map(str, out)))                   @@13`,
      cpp: `
// The maximum of every window of k values: a deque of indices.
#include <deque>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {{{nums}}};                                 @@1
    int k = {{k}};                                                      @@2
    std::deque<int> dq;                                                 @@3
    std::vector<int> out;                                               @@4
    for (int i = 0; i < (int)nums.size(); i++) {                        @@5
        if (!dq.empty() && dq.front() <= i - k) {                       @@6
            dq.pop_front();                                             @@7
        }
        while (!dq.empty() && nums[dq.back()] < nums[i]) {              @@8
            dq.pop_back();                                              @@9
        }
        dq.push_back(i);                                                @@10
        if (i >= k - 1) {                                               @@11
            out.push_back(nums[dq.front()]);                            @@12
        }
    }
    ${JOIN_CPP('out')}   @@13
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// The maximum of every window of k values: a deque of indices.
const nums = [{{nums}}];                                       @@1
const k = {{k}};                                               @@2
const dq = [];                                                 @@3
const out = [];                                                @@4
for (let i = 0; i < nums.length; i++) {                        @@5
  if (dq.length && dq[0] <= i - k) {                           @@6
    dq.shift();                                                @@7
  }
  while (dq.length && nums[dq[dq.length - 1]] < nums[i]) {     @@8
    dq.pop();                                                  @@9
  }
  dq.push(i);                                                  @@10
  if (i >= k - 1) {                                            @@11
    out.push(nums[dq[0]]);                                     @@12
  }
}
console.log(out.join(" "));                                    @@13`,
      java: `
// The maximum of every window of k values: a deque of indices.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {{{nums}}};                                            @@1
        int k = {{k}};                                                      @@2
        Deque<Integer> dq = new ArrayDeque<>();                             @@3
        List<Integer> out = new ArrayList<>();                              @@4
        for (int i = 0; i < nums.length; i++) {                             @@5
            if (!dq.isEmpty() && dq.peekFirst() <= i - k) {                 @@6
                dq.pollFirst();                                             @@7
            }
            while (!dq.isEmpty() && nums[dq.peekLast()] < nums[i]) {        @@8
                dq.pollLast();                                              @@9
            }
            dq.offerLast(i);                                                @@10
            if (i >= k - 1) {                                               @@11
                out.add(nums[dq.peekFirst()]);                              @@12
            }
        }
        ${JOIN_JAVA('out', (x) => `out.get(${x})`, 'out.size()')}   @@13
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), K = t.args.k, n = a.length, dq = [], out = [], gone = new Set();
      const DQ = L('deque', 'std::deque<int>', 'Array', 'Deque<Integer>'), OUT = L('list', 'std::vector<int>', 'Array', 'List<Integer>');
      const draw = (i, ex = {}) => {
        t.show('nums', { kind: 'array', values: a, ptrs: i !== null && i < n ? { i } : {}, marks: { ...Object.fromEntries([...gone].map((k) => [k, 'skip'])), ...Object.fromEntries(dq.map((k, q) => [k, q ? 'sel' : 'found'])), ...ex }, ranges: i !== null && i < n ? [{ from: Math.max(0, i - K + 1), to: i, label: `window` }] : [] });
        t.show('dq', { kind: 'array', label: 'deque: indices, front on the left', values: dq.map((k) => `${k}:${a[k]}`), noindex: true, cw: 52, marks: dq.length ? { 0: 'found' } : {}, ptrs: dq.length ? { front: 0, back: dq.length - 1 } : {} });
        t.show('out', { kind: 'array', label: 'out', values: out, noindex: true, cw: 40, beside: true });
      };
      t.set('nums', a, LIST); t.show('nums', { kind: 'array', values: a }); t.step(1, 'Scanning each window for its maximum costs k per window. A deque remembers just the useful candidates.');
      t.set('k', K); t.step(2, `Windows of ${K}.`);
      t.set('dq', [], DQ); draw(null); t.step(3, 'A deque adds and removes at both ends in O(1). It holds indices whose values decrease from front to back, so the front is the largest.');
      t.set('out', [], OUT); t.step(4, 'One maximum per window.');
      for (let i = 0; ; i++) {
        const go = forRange(t, 'i', i, 0, n, 'len(nums)'); draw(go ? i : null); t.step(5, go ? `${a[i]} enters the window.` : 'Every window is done.');
        if (!go) break;
        const old = dq.length && dq[0] <= i - K; t.cond(`dq[0] <= i - k  →  ${dq.length ? `${dq[0]} <= ${i - K}` : 'deque empty'}`, old); t.step(6, old ? `Index ${dq[0]} has slid out of the window.` : 'The front is still inside the window.');
        if (old) { gone.add(dq.shift()); t.set('dq', [...dq], DQ); draw(i); t.step(7, 'Drop it from the front.'); }
        for (;;) {
          const b = dq.length ? dq[dq.length - 1] : null, pop = b !== null && a[b] < a[i];
          t.cond(b === null ? 'deque is empty' : `nums[back] < nums[i]  →  ${a[b]} < ${a[i]}`, pop); draw(i, { [i]: 'cur' }); t.step(8, pop ? `${a[b]} is smaller and older than ${a[i]}: it can never again be a window maximum.` : b === null ? 'Nothing to compare.' : `${a[b]} is larger: it stays.`);
          if (!pop) break;
          gone.add(dq.pop()); t.set('dq', [...dq], DQ); draw(i, { [i]: 'cur' }); t.step(9, 'Drop it from the back, for good.');
        }
        dq.push(i); t.set('dq', [...dq], DQ); draw(i); t.step(10, `Add index ${i} at the back.`);
        const full = t.cond(`i >= k - 1  →  ${i} >= ${K - 1}`, i >= K - 1); t.step(11, full ? 'The window is full.' : 'The first window is not full yet.');
        if (full) { out.push(a[dq[0]]); t.set('out', [...out], OUT); draw(i); t.step(12, `The front, ${a[dq[0]]}, is this window's maximum.`); }
      }
      t.print(out.join(' ')); t.step(13, 'Each index enters and leaves the deque once: O(n) for all windows together.');
    },
  },
  {
    id: 'subsets', name: 'Backtracking: all subsets', chapter: '18 · Recursion patterns',
    what: 'Choose, explore, un-choose: a recursive function grows one shared path, prints it, and undoes each choice on the way back.',
    complexity: { time: 'O(n · 2ⁿ)', space: 'O(n) besides the output' },
    legend: { cur: 'the call running now', sel: 'waiting on the call stack', done: 'finished' },
    inputs: [{ label: '[1, 2, 3]', args: { nums: '1, 2, 3' } }],
    expect: ({ nums }) => { const a = parse(nums), o = []; const go = (s, p) => { o.push(`{${p.join(' ')}}`); for (let i = s; i < a.length; i++) go(i + 1, [...p, a[i]]); }; go(0, []); return { '*': o }; },
    src: {
      python: `
# Every subset by backtracking: choose, explore, un-choose.
def backtrack(nums, start, path):                    @@1
    print("{" + " ".join(map(str, path)) + "}")      @@2
    for i in range(start, len(nums)):                @@3
        path.append(nums[i])                         @@4
        backtrack(nums, i + 1, path)                 @@5
        path.pop()                                   @@6

backtrack([{{nums}}], 0, [])                         @@7`,
      cpp: `
// Every subset by backtracking: choose, explore, un-choose.
#include <iostream>
#include <vector>

void backtrack(const std::vector<int>& nums, int start, std::vector<int>& path) {    @@1
    std::cout << "{"; ${JOIN_CPP('path')} std::cout << "}\\n";   @@2
    for (int i = start; i < (int)nums.size(); i++) {                                @@3
        path.push_back(nums[i]);                                                    @@4
        backtrack(nums, i + 1, path);                                               @@5
        path.pop_back();                                                            @@6
    }
}

int main() {
    std::vector<int> path;
    backtrack({{{nums}}}, 0, path);                                                 @@7
    return 0;
}`,
      javascript: `
// Every subset by backtracking: choose, explore, un-choose.
function backtrack(nums, start, path) {            @@1
  console.log("{" + path.join(" ") + "}");         @@2
  for (let i = start; i < nums.length; i++) {      @@3
    path.push(nums[i]);                            @@4
    backtrack(nums, i + 1, path);                  @@5
    path.pop();                                    @@6
  }
}

backtrack([{{nums}}], 0, []);                      @@7`,
      java: `
// Every subset by backtracking: choose, explore, un-choose.
import java.util.*;

public class Main {
    static void backtrack(int[] nums, int start, List<Integer> path) {         @@1
        StringBuilder sb = new StringBuilder("{");
        for (int k = 0; k < path.size(); k++) sb.append(k > 0 ? " " : "").append(path.get(k));
        System.out.println(sb.append("}"));                                    @@2
        for (int i = start; i < nums.length; i++) {                            @@3
            path.add(nums[i]);                                                 @@4
            backtrack(nums, i + 1, path);                                      @@5
            path.remove(path.size() - 1);                                      @@6
        }
    }

    public static void main(String[] args) {
        backtrack(new int[]{{{nums}}}, 0, new ArrayList<>());                  @@7
    }
}`,
    },
    run(t) {
      const a = parse(t.args.nums), n = a.length, path = [], nodes = {}, state = {}; let ids = 0;
      const PATH = L('list', 'std::vector<int>&', 'Array', 'List<Integer>'), NUMS = L('list', 'const std::vector<int>&', 'Array', 'int[]');
      const label = () => `{${path.join(' ')}}`;
      const draw = (cur, i) => {
        t.show('tree', { kind: 'tree', label: 'the calls (each prints its path)', nodes, root: 0, wide: true, dx: 62, marks: { ...state, ...(cur !== null ? { [cur]: 'cur' } : {}) } });
        t.show('nums', { kind: 'array', label: 'nums', values: a, ptrs: i !== null && i < n ? { i } : {}, marks: Object.fromEntries(path.map((x) => [a.indexOf(x), 'sel'])) });
        t.show('path', { kind: 'array', label: 'path (one list shared by every call)', values: path, noindex: true, cw: 40, beside: true });
      };
      t.obj('l1', 'list', a); t.obj('l2', 'list', path);
      const go = (start, parent) => {
        const id = ids++; nodes[id] = { v: label(), kids: [] }; if (parent !== null) nodes[parent].kids.push(id); state[id] = 'sel';
        t.call(L(`backtrack(start = ${start})`, `backtrack(start = ${start})`, `backtrack(start = ${start})`, `backtrack(start = ${start})`)); t.set('nums', { ref: 'l1' }, NUMS); t.set('start', start); t.set('path', { ref: 'l2' }, PATH); draw(id, null);
        t.step(1, start === 0 ? 'The first call: nothing chosen yet.' : `A new call, one level deeper. It may only add values from index ${start} on, so no subset is produced twice.`);
        t.print(`{${path.join(' ')}}`); draw(id, null); t.step(2, `Print ${label()}: every call is a subset.`);
        for (let i = start; ; i++) {
          const more = forRange(t, 'i', i, start, n, 'len(nums)'); draw(id, more ? i : null); t.step(3, more ? `Try adding nums[${i}] = ${a[i]}.` : start === n ? 'No values left to add: this call returns (a leaf).' : 'Every choice from here was explored: return.');
          if (!more) break;
          path.push(a[i]); t.obj('l2', 'list', path); draw(id, i); t.step(4, `Choose ${a[i]}: path = ${label()}.`);
          t.step(5, `Explore: call backtrack(${i + 1}) with this path.`);
          go(i + 1, id);
          draw(id, i); t.step(5, `Back from the call: every subset starting with ${label()} has been printed.`);
          path.pop(); t.obj('l2', 'list', path); draw(id, i); t.step(6, `Un-choose: remove ${a[i]}, so the next choice starts from ${label()}.`);
        }
        state[id] = 'done'; t.ret();
      };
      t.step(7, 'Start with an empty path.');
      go(0, null); draw(null, null); t.step(7, `${ids} calls, ${ids} subsets: 2ⁿ = ${2 ** n}. The shared path is why backtracking needs so little memory: one list, changed and changed back.`);
    },
  },
  {
    id: 'n_queens', name: 'Backtracking: n queens', chapter: '18 · Recursion patterns',
    what: 'Place one queen per row so that none attack each other; when a row has no safe column, go back and move the previous queen.',
    complexity: { time: 'O(n!)', space: 'O(n)' },
    legend: { found: 'queen', cur: 'trying here', bad: 'attacked' },
    inputs: [{ label: 'n = 4', args: { n: 4 } }, { label: 'n = 5', args: { n: 5 } }],
    expect: ({ n }) => ({ '*': [n === 4 ? '1 3 0 2' : '0 2 4 1 3'] }),
    src: {
      python: `
# Place n queens, one per row, so that no two attack each other.
def safe(cols, c):  # no queen in column c or on its diagonals (not traced)
    r = len(cols)
    return all(c != cc and abs(c - cc) != r - rr for rr, cc in enumerate(cols))

def solve(n, cols):                          @@1
    r = len(cols)                            @@2
    if r == n:                               @@3
        return True                          @@4
    for c in range(n):                       @@5
        if safe(cols, c):                    @@6
            cols.append(c)                   @@7
            if solve(n, cols):               @@8
                return True                  @@9
            cols.pop()                       @@10
    return False                             @@11

cols = []                                    @@12
if solve({{n}}, cols):                       @@13
    print(" ".join(map(str, cols)))          @@14`,
      cpp: `
// Place n queens, one per row, so that no two attack each other.
#include <cstdlib>
#include <iostream>
#include <vector>

bool safe(const std::vector<int>& cols, int c) {  // not traced
    int r = cols.size();
    for (int rr = 0; rr < r; rr++)
        if (cols[rr] == c || std::abs(cols[rr] - c) == r - rr) return false;
    return true;
}

bool solve(int n, std::vector<int>& cols) {          @@1
    int r = cols.size();                             @@2
    if (r == n) {                                    @@3
        return true;                                 @@4
    }
    for (int c = 0; c < n; c++) {                    @@5
        if (safe(cols, c)) {                         @@6
            cols.push_back(c);                       @@7
            if (solve(n, cols)) {                    @@8
                return true;                         @@9
            }
            cols.pop_back();                         @@10
        }
    }
    return false;                                    @@11
}

int main() {
    std::vector<int> cols;                           @@12
    if (solve({{n}}, cols)) {                        @@13
        ${JOIN_CPP('cols')} std::cout << "\\n";   @@14
    }
    return 0;
}`,
      javascript: `
// Place n queens, one per row, so that no two attack each other.
function safe(cols, c) {  // not traced
  const r = cols.length;
  return cols.every((cc, rr) => c !== cc && Math.abs(c - cc) !== r - rr);
}

function solve(n, cols) {                    @@1
  const r = cols.length;                     @@2
  if (r === n) {                             @@3
    return true;                             @@4
  }
  for (let c = 0; c < n; c++) {              @@5
    if (safe(cols, c)) {                     @@6
      cols.push(c);                          @@7
      if (solve(n, cols)) {                  @@8
        return true;                         @@9
      }
      cols.pop();                            @@10
    }
  }
  return false;                              @@11
}

const cols = [];                             @@12
if (solve({{n}}, cols)) {                    @@13
  console.log(cols.join(" "));               @@14
}`,
      java: `
// Place n queens, one per row, so that no two attack each other.
import java.util.*;

public class Main {
    static boolean safe(List<Integer> cols, int c) {  // not traced
        int r = cols.size();
        for (int rr = 0; rr < r; rr++)
            if (cols.get(rr) == c || Math.abs(cols.get(rr) - c) == r - rr) return false;
        return true;
    }

    static boolean solve(int n, List<Integer> cols) {        @@1
        int r = cols.size();                                 @@2
        if (r == n) {                                        @@3
            return true;                                     @@4
        }
        for (int c = 0; c < n; c++) {                        @@5
            if (safe(cols, c)) {                             @@6
                cols.add(c);                                 @@7
                if (solve(n, cols)) {                        @@8
                    return true;                             @@9
                }
                cols.remove(cols.size() - 1);                @@10
            }
        }
        return false;                                        @@11
    }

    public static void main(String[] args) {
        List<Integer> cols = new ArrayList<>();              @@12
        if (solve({{n}}, cols)) {                            @@13
            ${JOIN_JAVA('cols', (x) => `cols.get(${x})`, 'cols.size()')}
            System.out.println(sb);                          @@14
        }
    }
}`,
    },
    run(t) {
      const N = t.args.n, cols = [], COLS = L('list', 'std::vector<int>&', 'Array', 'List<Integer>');
      const draw = (try_ = null, attackers = [], win = false) => {
        const values = [...Array(N)].map((_, r) => [...Array(N)].map((_, c) => (cols[r] === c ? '♛' : '')));
        const mk = Object.fromEntries(cols.map((c, r) => [`${r},${c}`, win ? 'found' : attackers.includes(r) ? 'bad' : 'found']));
        if (try_) { values[try_[0]][try_[1]] = attackers.length ? '✗' : '?'; mk[try_.join(',')] = attackers.length ? 'bad' : 'cur'; }
        t.show('board', { kind: 'grid', label: `${N} × ${N} board`, values, rows: [...Array(N).keys()].map((r) => `row ${r}`), cols: [...Array(N).keys()], marks: mk, cw: 42 });
      };
      const solve = () => {
        t.call(L(`solve(row ${cols.length})`, `solve(row ${cols.length})`, `solve(row ${cols.length})`, `solve(row ${cols.length})`)); t.set('n', N); t.set('cols', { ref: 'l1' }, COLS); draw(); t.step(1, `cols holds the column of the queen in each row placed so far: [${cols.join(', ')}].`);
        const r = cols.length; t.set('r', r); t.step(2, `Next row to fill: ${r}.`);
        const full = t.cond(`r == n  →  ${r} == ${N}`, r === N); t.step(3, full ? 'Every row has a queen.' : `Row ${r} needs a queen.`);
        if (full) { draw(null, [], true); t.step(4, 'return True: a complete, valid board.'); t.ret(); return true; }
        for (let c = 0; ; c++) {
          const more = forRange(t, 'c', c, 0, N, 'n'); draw(more ? [r, c] : null); t.step(5, more ? `Try column ${c}.` : `No column works in row ${r}: a dead end.`);
          if (!more) break;
          const att = cols.map((cc, rr) => (cc === c || Math.abs(cc - c) === r - rr ? rr : -1)).filter((x) => x >= 0);
          t.cond(`safe(cols, ${c})  →  ${!att.length}`, !att.length); draw([r, c], att); t.step(6, att.length ? `Attacked by the queen in row ${att[0]} (${cols[att[0]] === c ? 'same column' : 'same diagonal'}).` : `(${r}, ${c}) is safe.`);
          if (att.length) continue;
          cols.push(c); t.obj('l1', 'list', cols); draw(); t.step(7, `Place the queen at row ${r}, column ${c}.`);
          t.step(8, 'Can the rows below be completed from here? Ask a recursive call.');
          const ok = solve(); t.cond(`solve(n, cols)  →  ${ok}`, ok); draw(); t.step(8, ok ? 'Yes: the board below is complete.' : `No: the queen at (${r}, ${c}) leads to a dead end.`);
          if (ok) { t.step(9, 'return True all the way up.'); t.ret(); return true; }
          cols.pop(); t.obj('l1', 'list', cols); draw(); t.step(10, `Backtrack: remove the queen from (${r}, ${c}) and try the next column.`);
        }
        t.step(11, 'return False: the caller must move its own queen.'); t.ret(); return false;
      };
      t.obj('l1', 'list', cols); t.set('cols', { ref: 'l1' }, COLS); draw(); t.step(12, 'An empty board.');
      t.step(13, 'Solve from row 0.');
      const ok = solve(); t.cond(`solve(n, cols)  →  ${ok}`, ok); draw(null, [], true); t.step(13, `Solved. Backtracking abandoned every partial board as soon as a queen was attacked, instead of trying all ${N ** N} placements.`);
      t.print(cols.join(' ')); t.step(14, `The queens' columns, row by row: ${cols.join(' ')}.`);
    },
  },
  {
    id: 'merge_sort_dc', name: 'Divide and conquer: merge sort', chapter: '18 · Recursion patterns',
    what: 'Split the list in half, sort each half by the same function, merge the two sorted halves: O(n log n).',
    complexity: { time: 'O(n log n)', space: 'O(n)' },
    legend: { cur: 'the call running now', sel: 'waiting on the call stack', done: 'returned sorted' },
    inputs: [{ label: '[38, 27, 43, 3, 9, 82, 10]', args: { nums: '38, 27, 43, 3, 9, 82, 10' } }],
    expect: ({ nums }) => ({ '*': [parse(nums).sort((x, y) => x - y).join(' ')] }),
    src: {
      python: `
# Merge sort: divide, sort each half the same way, combine.
def merge(left, right):  # two sorted lists into one (see "Two pointers: two lists"; not traced)
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]

def merge_sort(a):                       @@1
    if len(a) <= 1:                      @@2
        return a                         @@3
    mid = len(a) // 2                    @@4
    left = merge_sort(a[:mid])           @@5
    right = merge_sort(a[mid:])          @@6
    return merge(left, right)            @@7

result = merge_sort([{{nums}}])          @@8
print(" ".join(map(str, result)))        @@9`,
      cpp: `
// Merge sort: divide, sort each half the same way, combine.
#include <iostream>
#include <vector>

std::vector<int> merge(const std::vector<int>& left, const std::vector<int>& right) {  // not traced
    std::vector<int> out;
    size_t i = 0, j = 0;
    while (i < left.size() && j < right.size()) out.push_back(left[i] <= right[j] ? left[i++] : right[j++]);
    while (i < left.size()) out.push_back(left[i++]);
    while (j < right.size()) out.push_back(right[j++]);
    return out;
}

std::vector<int> merge_sort(const std::vector<int>& a) {                                 @@1
    if (a.size() <= 1) {                                                                 @@2
        return a;                                                                        @@3
    }
    size_t mid = a.size() / 2;                                                           @@4
    std::vector<int> left = merge_sort(std::vector<int>(a.begin(), a.begin() + mid));    @@5
    std::vector<int> right = merge_sort(std::vector<int>(a.begin() + mid, a.end()));     @@6
    return merge(left, right);                                                           @@7
}

int main() {
    std::vector<int> result = merge_sort({{{nums}}});                                    @@8
    ${JOIN_CPP('result')}   @@9
    std::cout << "\\n";
    return 0;
}`,
      javascript: `
// Merge sort: divide, sort each half the same way, combine.
function merge(left, right) {  // not traced
  const out = [];
  let i = 0, j = 0;
  while (i < left.length && j < right.length) out.push(left[i] <= right[j] ? left[i++] : right[j++]);
  return out.concat(left.slice(i), right.slice(j));
}

function mergeSort(a) {                          @@1
  if (a.length <= 1) {                           @@2
    return a;                                    @@3
  }
  const mid = Math.floor(a.length / 2);          @@4
  const left = mergeSort(a.slice(0, mid));       @@5
  const right = mergeSort(a.slice(mid));         @@6
  return merge(left, right);                     @@7
}

const result = mergeSort([{{nums}}]);            @@8
console.log(result.join(" "));                   @@9`,
      java: `
// Merge sort: divide, sort each half the same way, combine.
import java.util.*;

public class Main {
    static int[] merge(int[] left, int[] right) {  // not traced
        int[] out = new int[left.length + right.length];
        int i = 0, j = 0, k = 0;
        while (i < left.length && j < right.length) out[k++] = left[i] <= right[j] ? left[i++] : right[j++];
        while (i < left.length) out[k++] = left[i++];
        while (j < right.length) out[k++] = right[j++];
        return out;
    }

    static int[] mergeSort(int[] a) {                                       @@1
        if (a.length <= 1) {                                                @@2
            return a;                                                       @@3
        }
        int mid = a.length / 2;                                             @@4
        int[] left = mergeSort(Arrays.copyOfRange(a, 0, mid));              @@5
        int[] right = mergeSort(Arrays.copyOfRange(a, mid, a.length));     @@6
        return merge(left, right);                                          @@7
    }

    public static void main(String[] args) {
        int[] result = mergeSort(new int[]{{{nums}}});                      @@8
        ${JOIN_JAVA('result')}   @@9
        System.out.println(sb);
    }
}`,
    },
    run(t) {
      const a0 = parse(t.args.nums), nodes = {}, state = {}; let ids = 0;
      const ARR = L('list', 'std::vector<int>', 'Array', 'int[]'), FN = (a) => L(`merge_sort(a = [${a.join(', ')}])`, `merge_sort(a = {${a.join(', ')}})`, `mergeSort(a = [${a.join(', ')}])`, `mergeSort(a = {${a.join(', ')}})`);
      const draw = (cur) => t.show('tree', { kind: 'tree', label: 'the calls: split on the way down, merged on the way up', nodes, root: 0, wide: true, dx: 46, marks: { ...state, ...(cur !== null ? { [cur]: 'cur' } : {}) } });
      const ms = (a, parent) => {
        const id = ids++; nodes[id] = { v: a.join(' '), kids: [] }; if (parent !== null) nodes[parent].kids.push(id); state[id] = 'sel';
        t.call(FN(a)); t.set('a', a, ARR); draw(id); t.step(1, `Sort [${a.join(', ')}].`);
        const base = t.cond(`len(a) <= 1  →  ${a.length} <= 1`, a.length <= 1); t.step(2, base ? 'One value is already sorted: the base case.' : `${a.length} values: divide.`);
        if (base) { state[id] = 'done'; draw(id); t.step(3, `return [${a.join(', ')}].`); t.ret(); return a; }
        const mid = Math.floor(a.length / 2); t.set('mid', mid); t.step(4, `Split at ${mid}: [${a.slice(0, mid).join(', ')}] and [${a.slice(mid).join(', ')}].`);
        t.step(5, 'Sort the left half (a recursive call).');
        const left = ms(a.slice(0, mid), id); t.set('left', left, ARR); draw(id); t.step(5, `The left half came back sorted: [${left.join(', ')}].`);
        t.step(6, 'Sort the right half.');
        const right = ms(a.slice(mid), id); t.set('right', right, ARR); draw(id); t.step(6, `The right half came back sorted: [${right.join(', ')}].`);
        const m = [...left, ...right].sort((x, y) => x - y); nodes[id].v = m.join(' '); state[id] = 'done'; draw(id); t.step(7, `Combine: merging two sorted lists takes one pass, ${m.length} steps. return [${m.join(', ')}].`);
        t.ret(); return m;
      };
      t.step(8, 'Sort the list.');
      const r = ms(a0, null); t.set('result', r, ARR); draw(null); t.step(8, `Sorted: [${r.join(', ')}].`);
      t.print(r.join(' ')); t.step(9, `log₂ ${a0.length} ≈ ${Math.ceil(Math.log2(a0.length))} levels of splitting, and each level merges n values in total: O(n log n).`);
    },
  },
];
