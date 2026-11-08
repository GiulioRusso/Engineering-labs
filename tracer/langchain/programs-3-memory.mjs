// 3 · Memory and retrieval: threads saved by a checkpointer, trimming the history, a long-term store,
// retrieval-augmented generation, and retrieval as a tool the agent decides to use.
import { MODEL, SMALL, Human, System, AI, chat, toolObj, ask, agentGraphStage, agentRun, box, Doc } from './lib.mjs';

const CH = '3 · Memory and retrieval';

// ---------------------------------------------------------------------------------------------------
const threads = {
  id: 'checkpointer', name: 'Short-term memory: threads', chapter: CH,
  what: 'A checkpointer saves the state after each step under a thread_id; the next invoke on that thread continues it.',
  stage: agentGraphStage([], { extra: [box('saver', 365, 112, 'checkpointer', 'InMemorySaver', { w: 150, h: 46, kind: 'store' })], caption: 'state saved per thread_id' }),
  src: `
from langchain.agents import create_agent                                    @@1
from langgraph.checkpoint.memory import InMemorySaver

agent = create_agent("anthropic:${MODEL}", tools=[],                    @@2
                     checkpointer=InMemorySaver())
alice = {"configurable": {"thread_id": "alice"}}                             @@3
agent.invoke({"messages": [{"role": "user", "content": "Hi, I'm Alice and I love sailing."}]}, alice)   @@4
r = agent.invoke({"messages": [{"role": "user", "content": "What's my hobby?"}]}, {{config}})          @@5
print(r["messages"][-1].content)                                             @@6
print(len(r["messages"]), "messages in this thread")                         @@7`,
  inputs: [
    { label: 'same thread', args: { config: 'alice', thread: 'alice', say: 'You love sailing!' }, about: 'The second call names the same thread: the agent loads the first exchange and answers.' },
    { label: 'another thread', args: { config: '{"configurable": {"thread_id": "bob"}}', thread: 'bob', say: "I don't know yet. What do you like to do?" }, about: 'A new thread_id is a blank page: same agent, no shared memory.' },
  ],
  expect: (a) => [a.say, `${a.thread === 'alice' ? 4 : 2} messages in this thread`],
  run(t) {
    const a = t.args, first = [Human("Hi, I'm Alice and I love sailing."), AI('Nice to meet you, Alice! Sailing sounds wonderful.')];
    t.step(1, 'A checkpointer stores graph state. InMemorySaver keeps it in a Python dict; in production use a database-backed one (SQLite, Postgres) with the same interface.');
    const saver = { $: 'InMemorySaver', storage: {} };
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model'], checkpointer: saver }); t.set('saver', saver);
    t.step(2, 'Passing a checkpointer changes one thing: after every step the graph state is written to it, keyed by thread. The agent object itself stays stateless and can serve many users.');
    t.set('alice', { configurable: { thread_id: 'alice' } }); t.step(3, 'The config names the thread. One thread = one conversation (a chat window, a ticket, a session).');
    t.flow('__start__', 'saver', 'load thread "alice"'); t.at('code');
    t.step(4, 'First call on thread "alice". Before running, the graph asks the checkpointer for that thread: nothing yet, so the state starts empty.');
    agentRun(t, { line: 4, turns: [{ say: first[1].content }], user: first[0].content, resultVar: null, notes: { end: 'END. The final state goes back to your code, which ignores it here.' } });
    saver.storage = { alice: { messages: first } }; t.set('saver', saver);
    t.flow('__end__', 'saver', 'save checkpoint'); t.step(4, 'And the checkpointer now holds the thread: two messages under "alice". (A checkpoint is actually written after every step, so a crash mid-run can resume.)');
    t.set('config', { configurable: { thread_id: a.thread } });
    const before = a.thread === 'alice' ? first : [];
    t.flow('saver', '__start__', a.thread === 'alice' ? 'thread "alice": 2 messages' : 'thread "bob": nothing');
    t.step(5, a.thread === 'alice' ? 'Second call, same thread_id. The graph loads the saved state FIRST, then adds the new message to it: you send only the new message, the history comes from the checkpointer.' : 'Second call on thread "bob": nothing saved under that key, so the agent starts from zero.');
    const q = "What's my hobby?";
    const { msgs } = agentRun(t, { line: 5, turns: [{ say: a.say }], user: q, before, resultVar: 'r' });
    saver.storage = { ...saver.storage, [a.thread]: { messages: msgs } };
    t.global('saver', saver);
    t.print(a.say); t.step(6, a.thread === 'alice' ? 'The model saw all four messages of the thread, so the question has an answer.' : 'The model honestly does not know: memory is per thread.');
    t.print(`${msgs.length} messages in this thread`); t.step(7, `Open saver → storage: ${Object.keys(saver.storage).length} thread${Object.keys(saver.storage).length > 1 ? 's' : ''}, kept apart.`);
  },
  doc: {
    intro: '<p>Resending the whole conversation yourself works, but then your code has to store it. A <b>checkpointer</b> does that for any LangGraph graph, agents included. It saves the state after each step under a <code>thread_id</code>. The next <code>invoke</code> with the same thread loads it and continues, so you only send the new message.</p>',
    steps: ['<code>create_agent(..., checkpointer=InMemorySaver())</code>.', 'Pass <code>{"configurable": {"thread_id": "..."}}</code> as the config of every call.', 'Same thread: the conversation continues. New thread: a fresh start.', 'In production, use a persistent saver (SQLite, Postgres); <code>InMemorySaver</code> forgets on restart.'],
    worked: 'Thread "alice": call 1 stores 2 messages; call 2 loads them, adds the question and gets the answer: 4 messages. Thread "bob": 2 messages, and no idea about sailing.',
    pitfall: 'Forgetting the config: with a checkpointer and no <code>thread_id</code>, LangGraph raises an error. Reusing one fixed thread_id for every user is worse: they would all share one conversation.',
    try: 'Switch to “another thread” and open <code>saver → storage</code> at the end: two keys, two separate memories in one checkpointer.',
  },
};

// ---------------------------------------------------------------------------------------------------
const HIST = [System('You are a friendly assistant.'), Human("Hi, I'm Bob."), AI('Hi Bob!'), Human('I live in Lisbon.'), AI('Lovely city!'), Human('I have a dog called Rex.'), AI('Hello, Rex!')];
const trim = {
  id: 'trim-messages', name: 'Trimming the history', chapter: CH,
  what: 'Keep the context under a budget: trim_messages keeps the system message and the most recent turns.',
  stage: { actors: [box('code', 10, 40, 'Your Python code', 'trim, then invoke', { w: 150, h: 56, kind: 'code' }), box('trim', 200, 10, 'trim_messages', 'local, no model', { w: 150, h: 46 }), box('llm', 200, 76, 'Chat model', 'Claude API (remote)', { w: 150, kind: 'llm' })], links: [] },
  src: `
from langchain.chat_models import init_chat_model                @@1
from langchain.messages import SystemMessage, HumanMessage, AIMessage
from langchain_core.messages import trim_messages

history = [                                                      @@2
    SystemMessage("You are a friendly assistant."),
    HumanMessage("Hi, I'm Bob."), AIMessage("Hi Bob!"),
    HumanMessage("I live in Lisbon."), AIMessage("Lovely city!"),
    HumanMessage("I have a dog called Rex."), AIMessage("Hello, Rex!"),
]
kept = trim_messages(                                            @@3
    history,
    max_tokens={{max}},
    token_counter=len,        # count messages, not tokens
    strategy="last",
    include_system=True,
    start_on="human",
)
model = init_chat_model("anthropic:${SMALL}")                @@4
reply = model.invoke(kept + [HumanMessage("Who am I, and where do I live?")])   @@5
print(len(kept), "of", len(history), "messages kept")            @@6
print(reply.content)                                             @@7`,
  inputs: [
    { label: 'room for everything', args: { max: '7', n: 7, say: "You're Bob, and you live in Lisbon (with Rex!)." }, about: 'The budget fits the whole history: nothing is lost.' },
    { label: 'tight budget', args: { max: '5', n: 5, say: "You live in Lisbon, but I don't think you've told me your name." }, about: 'The oldest exchange, with the name, is cut.' },
    { label: 'very tight', args: { max: '4', n: 3, say: "I don't know your name or where you live, but your dog is called Rex!" }, about: 'The last 3 messages would start with an AIMessage; start_on="human" drops it too, so only 3 are kept.' },
  ],
  expect: (a) => [`${a.n} of 7 messages kept`, a.say],
  run(t) {
    const a = t.args, kept = [HIST[0], ...HIST.slice(7 - (a.n - 1))];
    t.step(1, 'trim_messages is a plain function from langchain_core: messages in, fewer messages out. No model involved.');
    t.set('history', HIST); t.conv(HIST, 'history · 7 messages');
    t.step(2, 'A chat that has grown. In a long session this list can reach the model\'s context limit, and every message costs input tokens on every call.');
    t.flow('code', 'trim', `max_tokens=${a.max}, strategy="last"`);
    t.step(3, `strategy="last" keeps the most recent messages that fit in max_tokens. token_counter=len makes every message count 1, so the budget is "${a.max} messages"; pass the model itself to count real tokens. include_system=True always keeps the SystemMessage, and start_on="human" makes the kept part begin with a HumanMessage, as most APIs require.`);
    t.set('kept', kept); t.conv(kept, `kept · ${kept.length} of 7`); t.flow('trim', 'code', `${kept.length} messages`);
    t.step(3, a.n === 7 ? 'Everything fits.' : a.n === 5 ? 'System message + the last 4. "Hi, I\'m Bob." and "Hi Bob!" are gone.' : 'System + the last 3 would be [AI "Lovely city!", Human, AI]; it may not start with an AI message, so that one goes too: 3 kept.');
    t.set('model', chat(SMALL)); t.step(4, 'A model for the reply.');
    const sent = [...kept, Human('Who am I, and where do I live?')];
    ask(t, { line: 5, sent, reply: AI(a.say, [], SMALL), name: 'reply', req: `Only the kept messages and the new question are sent: ${sent.length} messages.`, res: a.n === 7 ? 'Everything was there.' : 'The model can only use what it was sent. Trimming is lossy: whatever is cut is forgotten.' });
    t.conv(sent, 'what the model received');
    t.print(`${kept.length} of 7 messages kept`); t.step(6, 'Count the cost: fewer messages, fewer input tokens.');
    t.print(a.say); t.step(7, a.n === 7 ? 'Full recall.' : 'Partial recall. To keep key facts while cutting tokens, summarise old turns instead (SummarizationMiddleware does this for agents) or save facts to a long-term store (next topic).');
  },
  doc: {
    intro: '<p>The history grows with every turn, and every model call pays for all of it. Past the context window the call fails. <code>trim_messages</code> cuts the history to a budget, keeping the most recent turns and the system message. It also keeps the result valid: it starts on a human turn and never splits a tool call from its result.</p>',
    steps: ['Pick a budget: <code>max_tokens</code> with a <code>token_counter</code>, either the model (real tokens) or <code>len</code> (messages).', '<code>strategy="last"</code>, <code>include_system=True</code>, <code>start_on="human"</code>.', 'Send <code>kept + [new_message]</code>.'],
    worked: 'Budget 5 messages: system + [Human “I live in Lisbon.”, AI, Human “I have a dog called Rex.”, AI]. The name was in the dropped turn, so the model can name the city but not Bob.',
    pitfall: 'Trimming by count alone when messages vary wildly in size: one pasted document can be longer than fifty short turns. Count tokens with the model as token_counter.',
    try: 'Compare the three cases: the same question, three budgets, three degrees of memory.',
  },
};

// ---------------------------------------------------------------------------------------------------
const longTerm = {
  id: 'long-term-store', name: 'Long-term memory: a store', chapter: CH,
  what: 'Facts saved to a store by a tool survive across conversations; another thread reads them back.',
  stage: agentGraphStage(['save_memory', 'recall'], { extra: [box('store', 10, 150, 'store', 'InMemoryStore', { w: 140, h: 40, kind: 'store' })], links: [] }),
  src: `
from langchain.agents import create_agent                                      @@1
from langchain.tools import tool, ToolRuntime
from langgraph.store.memory import InMemoryStore

store = InMemoryStore()                                                        @@2
NS = ("memories", "alice")          # a namespace: one folder per user

@tool                                                                          @@3
def save_memory(fact: str, runtime: ToolRuntime) -> str:
    """Save a lasting fact about the user (preferences, constraints)."""
    runtime.store.put(NS, fact[:20], {"fact": fact})                           @@4
    return "saved"

@tool                                                                          @@5
def recall(runtime: ToolRuntime) -> str:
    """Recall everything saved about the user."""
    items = runtime.store.search(NS)                                           @@6
    return "; ".join(i.value["fact"] for i in items) or "nothing saved"

agent = create_agent("anthropic:${MODEL}", tools=[save_memory, recall],   @@7
                     store=store)
agent.invoke({"messages": [{"role": "user", "content": "I'm vegetarian and allergic to nuts."}]})   @@8
r = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})         @@9
print(r["messages"][-1].content)                                               @@10`,
  inputs: [
    { label: 'dinner idea', args: { q: 'Suggest a dinner for me.', say: 'How about a mushroom risotto? It is vegetarian and nut-free.' }, about: 'A new conversation; the agent recalls the stored facts before suggesting.' },
    { label: 'a risky dish', args: { q: 'Can I eat pesto alla genovese?', say: 'Better not: classic pesto contains pine nuts. A nut-free basil sauce would be safe.' }, about: 'The allergy, saved in another conversation, changes the answer.' },
  ],
  expect: (a) => [a.say],
  run(t) {
    const a = t.args, items = {};
    const show = () => ({ $: 'InMemoryStore', data: { "('memories', 'alice')": Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { $: 'Item', key: k, value: v }])) } });
    t.step(1, 'A store is a key-value database for long-term memory, shared by all threads. Short-term memory (the checkpointer) is per conversation; the store is per user, or per anything you choose.');
    t.set('store', show()); t.set('NS', ['memories', 'alice']); t.step(2, 'Items live in namespaces, tuples like folders. One namespace per user keeps memories apart.');
    t.set('save_memory', toolObj('save_memory', 'Save a lasting fact about the user (preferences, constraints).', { fact: { title: 'Fact', type: 'string' } })); t.step(3, 'The model decides what is worth saving; the runtime parameter is hidden from it.');
    t.set('recall', toolObj('recall', 'Recall everything saved about the user.', {})); t.step(5, 'And when to look.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'], store: 'InMemoryStore' }); t.step(7, 'store=store makes runtime.store available to every tool. No checkpointer: each invoke is a new conversation.');
    const put = (fact) => ({ body: 4, fn: () => 'saved', hop: () => ['tools', 'store', `put(NS, "${fact.slice(0, 20)}")`], effect: (args, tt) => { items[args.fact.slice(0, 20)] = { fact: args.fact }; tt.global('store', show()); } });
    agentRun(t, { line: 8, tools: { save_memory: put('') }, turns: [{ say: '', calls: [['save_memory', { fact: 'Vegetarian' }], ['save_memory', { fact: 'Allergic to nuts' }]] }, { say: "Noted: vegetarian and allergic to nuts. I'll remember." }], user: "I'm vegetarian and allergic to nuts.", resultVar: null,
      notes: { res0: 'The model decides these are lasting facts and saves them, two calls in one reply.', 'in0:save_memory': 'runtime.store.put(namespace, key, value): the store changes, outside any conversation (open store → data).' } });
    t.flow('__end__', 'code'); t.step(8, 'This conversation ends and nothing keeps its messages. The facts survive in the store.');
    const facts = () => Object.values(items).map((v) => v.fact).join('; ');
    agentRun(t, { line: 9, tools: { recall: { body: 6, fn: facts, hop: () => ['tools', 'store', 'search(NS)'] } }, turns: [{ say: '', calls: [['recall', {}]] }, { say: a.say }], user: a.q, resultVar: 'r',
      notes: { start: 'A brand-new conversation: the state holds only this question. The model knows nothing about the user.', res0: 'Before answering a personal question, the model checks what it knows.', 'in0:recall': 'search(NS) lists the items in the namespace, saved during the other conversation.', 'back0:recall': `"${facts()}": facts from another conversation, now in this one.` } });
    t.print(a.say); t.step(10, 'Memory across conversations, written and read by the model through tools. For a background version, a middleware or a separate job can extract facts after each conversation.');
  },
  doc: {
    intro: '<p>A thread forgets when it ends. A <b>store</b> remembers across threads: a key-value database organised in namespaces, such as <code>("memories", user_id)</code>. Give the agent tools to write and read it, and pass <code>store=</code> to <code>create_agent</code>. Each tool reaches the store through its hidden <code>runtime</code> parameter.</p>',
    steps: ['<code>store = InMemoryStore()</code> (a database-backed store in production).', 'Tools with <code>runtime: ToolRuntime</code> call <code>runtime.store.put(ns, key, value)</code> and <code>runtime.store.search(ns)</code>.', '<code>create_agent(..., tools=[...], store=store)</code>.'],
    worked: 'Conversation 1 saves “Vegetarian” and “Allergic to nuts”. Conversation 2 asks about pesto → recall → “Vegetarian; Allergic to nuts” → “Better not: classic pesto contains pine nuts.”',
    pitfall: 'Saving everything. A store full of trivia costs tokens on every recall and buries the facts that matter. The docstring should say what deserves saving.',
    try: 'Open <code>store → data</code> after the first conversation: the facts sit there, outside any message list.',
  },
};

// ---------------------------------------------------------------------------------------------------
export const HANDBOOK = [
  'Vacation: full-time staff get 25 days of paid vacation per year. Up to 5 unused days carry over to the next year.',
  'Remote work: you may work remotely up to 3 days a week. Tuesdays are office days for every team.',
  'Expenses: submit receipts within 30 days. Meals on business trips are covered up to 40 EUR per day.',
  'Equipment: every employee gets a laptop and a monitor. Request a replacement through the IT portal.',
];
const VEC = [[0.031, -0.112, 0.087], [-0.054, 0.021, 0.143], [0.118, 0.066, -0.029], [-0.007, -0.131, 0.052]];
const vecOf = (i) => [...VEC[i], '… 1021 more'];
export const chunkDoc = (i) => Doc(HANDBOOK[i], { source: 'handbook.md', start_index: HANDBOOK.slice(0, i).reduce((s, x) => s + x.length + 2, 0) });
const rag = {
  id: 'rag', name: 'Retrieval-augmented generation', chapter: CH,
  what: 'Split documents, embed the chunks, find the closest ones to the question, and answer from them.',
  stage: { actors: [box('code', 10, 66, 'Your Python code', 'the RAG pipeline', { w: 140, h: 56, kind: 'code' }), box('split', 185, 10, 'splitter', 'local', { w: 120, h: 40 }), box('embed', 335, 10, 'embeddings', 'Voyage API', { w: 120, h: 40, kind: 'llm' }), box('vstore', 185, 76, 'vector store', 'in memory', { w: 120, h: 40, kind: 'store' }), box('llm', 335, 132, 'Chat model', 'Claude API', { w: 120, h: 40, kind: 'llm' })], links: [] },
  src: `
from langchain_core.documents import Document                              @@1
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_voyageai import VoyageAIEmbeddings
from langchain.chat_models import init_chat_model

doc = Document(open("handbook.md").read(), metadata={"source": "handbook.md"})   @@2
splitter = RecursiveCharacterTextSplitter(chunk_size=200, chunk_overlap=20,      @@3
                                          add_start_index=True)
chunks = splitter.split_documents([doc])                                   @@4

store = InMemoryVectorStore(VoyageAIEmbeddings(model="voyage-3.5"))        @@5
store.add_documents(chunks)                                                @@6

question = "{{q}}"                                                         @@7
hits = store.similarity_search_with_score(question, k=2)                   @@8
context = "\\n\\n".join(d.page_content for d, score in hits)                @@9
model = init_chat_model("anthropic:${MODEL}")                          @@10
answer = model.invoke(f"Answer only from this context; if it is not there, say so.\\n\\n"   @@11
                      f"{context}\\n\\nQuestion: {question}")
print([round(score, 2) for d, score in hits])                              @@12
print(answer.content)                                                      @@13`,
  inputs: [
    { label: 'vacation', args: { q: 'How many vacation days do I get?', hits: [[0, 0.82], [1, 0.41]], say: 'Full-time staff get 25 paid vacation days per year, and up to 5 unused days carry over.' }, about: 'The right chunk scores far above the rest.' },
    { label: 'expenses', args: { q: 'Can I expense dinner on a business trip?', hits: [[2, 0.79], [0, 0.38]], say: 'Yes: meals on business trips are covered up to 40 EUR per day. Submit receipts within 30 days.' }, about: 'The question never says "meals" or "covered", yet the expenses chunk wins: embeddings match meaning, not words.' },
    { label: 'not in the handbook', args: { q: 'Is there free parking at the office?', hits: [[3, 0.31], [1, 0.29]], say: 'The handbook does not mention parking.' }, about: 'Search always returns k chunks, even weak ones. The low scores and the instruction to say so prevent an invented answer.' },
  ],
  expect: (a) => [`[${a.hits.map(([, s]) => s).join(', ')}]`, a.say],
  run(t) {
    const a = t.args, text = HANDBOOK.join('\n\n'), chunks = HANDBOOK.map((_, i) => chunkDoc(i));
    t.step(1, 'Five building blocks: Document (text + metadata), a text splitter, an embedding model, a vector store, a chat model.');
    t.set('doc', Doc(text, { source: 'handbook.md' })); t.step(2, `One Document of ${text.length} characters. A real handbook would be hundreds of pages: far too much to send with every question.`);
    t.set('splitter', { $: 'RecursiveCharacterTextSplitter', chunk_size: 200, chunk_overlap: 20, separators: ['\n\n', '\n', ' ', ''] }); t.step(3, 'The splitter cuts at the largest separator that keeps chunks under 200 characters: paragraphs first, then lines, then words. Overlap repeats a little text across cuts so no sentence is lost at a boundary.');
    t.flow('code', 'split', 'split_documents([doc])'); t.set('chunks', chunks); t.step(4, `${chunks.length} chunks, one per paragraph here. Each keeps the metadata and its start_index, so an answer can cite where it came from.`);
    t.set('store', { $: 'InMemoryVectorStore', embedding: { $: 'VoyageAIEmbeddings', model: 'voyage-3.5' }, store: {} }); t.step(5, 'A vector store pairs each chunk with its embedding: a list of numbers (1024 here) placed so that texts with similar meaning get nearby vectors.');
    t.flow('vstore', 'embed', `embed_documents(${chunks.length} chunks)`); t.step(6, 'add_documents sends the chunk texts to the embedding API, in one batch.');
    t.flow('embed', 'vstore', `${chunks.length} vectors × 1024 floats`);
    t.set('store', { $: 'InMemoryVectorStore', embedding: { $: 'VoyageAIEmbeddings', model: 'voyage-3.5' }, store: Object.fromEntries(chunks.map((c, i) => [`id-${i + 1}`, { vector: vecOf(i), text: c.page_content.slice(0, 40) + '…' }])) });
    t.step(6, 'Each chunk is stored with its vector. This indexing runs once; questions can then be answered many times.');
    t.set('question', a.q); t.step(7, 'A user question.');
    t.flow('vstore', 'embed', 'embed_query(question)'); t.step(8, 'similarity_search_with_score embeds the question with the same model…');
    const hits = a.hits.map(([i, s]) => [chunkDoc(i), s]);
    t.flow('embed', 'vstore', 'query vector'); t.set('hits', hits);
    t.step(8, `…and ranks every stored vector by cosine similarity to the question vector, keeping the k = 2 closest. Scores: ${a.hits.map(([i, s]) => `${s} (${HANDBOOK[i].split(':')[0]})`).join(', ')}.${a.hits[0][1] < 0.5 ? ' Both are weak: nothing in the handbook is really about the question.' : ''}`);
    const context = hits.map(([d]) => d.page_content).join('\n\n'); t.set('context', context); t.step(9, 'The retrieved chunks become the context: two paragraphs instead of the whole handbook.');
    t.set('model', chat()); t.step(10, 'The chat model.');
    const prompt = `Answer only from this context; if it is not there, say so.\n\n${context}\n\nQuestion: ${a.q}`;
    ask(t, { line: 11, sent: [Human(prompt)], reply: AI(a.say), name: 'answer', req: 'One message: the instruction, the retrieved context, the question. The model sees only these chunks.', res: a.hits[0][1] < 0.5 ? 'The instruction "if it is not there, say so" pays off: no invented parking policy.' : 'An answer grounded in the handbook, not in what the model may remember about companies in general.' });
    t.conv([Human(prompt), AI(a.say)], 'the augmented prompt and the answer');
    t.print(`[${a.hits.map(([, s]) => s).join(', ')}]`); t.step(12, 'Scores are worth logging: they tell you whether retrieval found anything relevant.');
    t.print(a.say); t.step(13, 'Retrieve, augment, generate: RAG. The next topic gives the search to the agent as a tool, so it decides when and what to search.');
  },
  doc: {
    intro: '<p>A model knows only what it was trained on. Your documents are not in there. <b>Retrieval-augmented generation</b> (RAG) adds them at question time, but only the relevant parts. Documents are split into chunks, and each chunk is turned into an <b>embedding</b>, a vector of numbers that encodes its meaning. A question is embedded the same way, the closest chunks are retrieved, and the model answers from them.</p>',
    steps: ['Index once: <code>split_documents</code> → <code>vector_store.add_documents</code> (embeds every chunk).', 'Per question: <code>similarity_search_with_score(question, k)</code>.', 'Put the chunks in the prompt, with an instruction to stay within them.', 'Generate the answer.'],
    worked: '“Can I expense dinner on a business trip?” → Expenses chunk 0.79, Vacation 0.38 → “Meals on business trips are covered up to 40 EUR per day.”',
    pitfall: 'Trusting the top hit blindly. Search always returns k results; with low scores, the best match can still be irrelevant. Check the scores, and tell the model it may say “not found”.',
    try: 'Run “not in the handbook”: look at the scores at line 8, then at how the model answers.',
  },
};

// ---------------------------------------------------------------------------------------------------
const agenticRag = {
  id: 'agentic-rag', name: 'Retrieval as a tool', chapter: CH,
  what: 'Give the search to the agent: it decides whether to search, what to search for, and how many times.',
  stage: agentGraphStage(['search_handbook'], { extra: [box('vstore', 10, 150, 'vector store', 'handbook chunks', { w: 140, h: 40, kind: 'store' })] }),
  src: `
from langchain.agents import create_agent                                     @@1
from langchain.tools import tool
# store: the InMemoryVectorStore of the previous topic, holding the handbook chunks

@tool                                                                         @@2
def search_handbook(query: str) -> str:
    """Search the employee handbook. Use it for any question about company policy."""
    hits = store.similarity_search(query, k=2)                                @@3
    return "\\n\\n".join(h.page_content for h in hits)

agent = create_agent(                                                         @@4
    "anthropic:${MODEL}",
    tools=[search_handbook],
    system_prompt="You answer HR questions. Search the handbook before answering; never guess a policy.",
)
result = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@5
print(result["messages"][-1].content)                                         @@6`,
  inputs: [
    { label: 'two topics, two searches', args: { q: 'Can I work from home on Tuesday and expense my lunch?', turns: [{ say: 'Two policies to check.', calls: [['search_handbook', { query: 'remote work days' }], ['search_handbook', { query: 'meal expenses' }]] }, { say: 'No to both: Tuesdays are office days, and meals are only covered on business trips (up to 40 EUR a day).' }] }, about: 'One question, two policies: the model writes two focused queries, which retrieve better than the whole question would.' },
    { label: 'no search needed', args: { q: 'Hello! Who are you?', turns: [{ say: 'Hi! I answer questions about company policy, using the employee handbook.' }] }, about: 'A greeting: the agent skips retrieval. A fixed pipeline would have searched anyway.' },
  ],
  expect: (a) => [a.turns.at(-1).say],
  run(t) {
    const a = t.args, H = { 'remote work days': [1, 0], 'meal expenses': [2, 0] };
    t.step(1, 'The same vector store as before, wrapped in a tool.');
    t.set('store', { $: 'InMemoryVectorStore', documents: 4 });
    t.set('search_handbook', toolObj('search_handbook', 'Search the employee handbook. Use it for any question about company policy.', { query: { title: 'Query', type: 'string' } }));
    t.step(2, 'The docstring tells the model when to search. The argument is a query the model writes, not necessarily the user\'s words.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'] }); t.step(4, 'The system prompt pushes the model to search rather than guess.');
    const fn = ({ query }) => (H[query] || [3, 1]).map((i) => HANDBOOK[i]).join('\n\n');
    agentRun(t, { line: 5, tools: { search_handbook: { body: 3, fn, hop: ({ query }) => ['tools', 'vstore', `similarity_search("${query}")`] } }, turns: a.turns, user: a.q, sys: 'You answer HR questions. Search the handbook before answering; never guess a policy.',
      notes: { res0: a.turns.length > 1 ? 'The model splits the question into two searches with short, focused queries. This is the main gain over a fixed pipeline: the model controls retrieval.' : 'No policy question, no search.', 'in0:search_handbook': 'The tool embeds the query and returns the closest chunks as text.' } });
    t.print(a.turns.at(-1).say); t.step(6, a.turns.length > 1 ? 'Both answers come from the handbook, found by two searches the model designed. Agentic RAG costs an extra model call but adapts to the question.' : 'One cheap model call: no embedding, no search.');
  },
  doc: {
    intro: '<p>The RAG pipeline searches once, with the user\'s exact words, every time. Turn the search into a <b>tool</b> and the agent decides instead. It can skip the search for small talk, rephrase the query, split a question into several searches, or search again when the first results are poor.</p>',
    steps: ['Wrap <code>vector_store.similarity_search</code> in a <code>@tool</code> with a clear docstring.', 'Give it to <code>create_agent</code>, with a system prompt that asks it to search before answering.', 'The model writes the queries; the ToolMessages carry the chunks.'],
    worked: '“Can I work from home on Tuesday and expense my lunch?” → search("remote work days") + search("meal expenses") → two chunks each → one answer covering both policies.',
    pitfall: 'Returning whole documents from the tool. Each result goes into the context of every later model call; keep k small and the chunks short.',
    try: 'Compare the two cases: the agent searches twice for the two-part question and not at all for the greeting.',
  },
};

export default [threads, trim, longTerm, rag, agenticRag];
