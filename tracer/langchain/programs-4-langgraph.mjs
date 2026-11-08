// 4 · LangGraph: state, nodes, edges and reducers; conditional routing; the agent graph built by hand;
// pausing for a human with interrupt; fan-out with Send (map-reduce).
import { MODEL, SMALL, Human, AI, chat, toolObj, idMaker, call, ask, agentGraphStage, agentRun, graphStage, py } from './lib.mjs';

const CH = '4 · LangGraph';

// ---------------------------------------------------------------------------------------------------
const basics = {
  id: 'graph-basics', name: 'State, nodes and edges', chapter: CH,
  what: 'A graph is a state dict passed through nodes; each node returns an update, a reducer decides how it merges.',
  stage: graphStage([['code', 0, 1, 'Your Python code', 'graph.invoke()', 'code'], ['__start__', 1, 0, 'START', '', 'term'], ['clean', 1, 1, 'clean', 'node'], ['count', 1, 2, 'count', 'node'], ['__end__', 1, 3, 'END', '', 'term']],
    [['__start__', 'clean'], ['clean', 'count'], ['count', '__end__']]),
  src: `
import operator                                                   @@1
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

class State(TypedDict):                                           @@2
    text: str
    words: int
    log: Annotated[list[str], operator.add]     # reducer: append

def clean(state: State) -> dict:                                  @@3
    return {"text": state["text"].strip().lower(), "log": ["clean"]}   @@4

def count(state: State) -> dict:                                  @@5
    return {"words": len(state["text"].split()), "log": ["count"]}     @@6

builder = StateGraph(State)                                       @@7
builder.add_node("clean", clean)
builder.add_node("count", count)
builder.add_edge(START, "clean")                                  @@8
builder.add_edge("clean", "count")
builder.add_edge("count", END)
graph = builder.compile()                                         @@9
out = graph.invoke({"text": "{{text}}", "log": ["input"]})        @@10
print(out)                                                        @@11`,
  inputs: [
    { label: 'messy text', args: { text: '  Hello LangGraph World  ' }, about: 'Two nodes in a row: text is overwritten, log is appended.' },
    { label: 'a sentence', args: { text: 'Graphs Make Agents Explicit' }, about: 'Same graph, another input.' },
  ],
  expect: (a) => { const c = a.text.trim().toLowerCase(); return [py({ text: c, words: c.split(/\s+/).length, log: ['input', 'clean', 'count'] })]; },
  run(t) {
    const a = t.args, c = a.text.trim().toLowerCase(), w = c.split(/\s+/).length;
    t.step(1, 'LangGraph is the engine under create_agent. Here, no model at all: just the mechanics.');
    t.set('State', { $: 'TypedDict', text: 'str', words: 'int', log: 'Annotated[list[str], operator.add]' });
    t.step(2, 'The state schema: the keys every node can read and update. Annotated[list[str], operator.add] attaches a REDUCER to log: updates to it are appended (old + new) instead of replacing the old value. Keys without a reducer are simply overwritten.');
    t.set('clean', { $: 'function', name: 'clean' }); t.step(3, 'A node is a plain function: it receives the whole state and returns a dict with only the keys it wants to change.');
    t.set('count', { $: 'function', name: 'count' }); t.step(5, 'A second node.');
    t.set('builder', { $: 'StateGraph', nodes: ['clean', 'count'], edges: [] }); t.step(7, 'The builder collects nodes under names.');
    t.set('builder', { $: 'StateGraph', nodes: ['clean', 'count'], edges: ['__start__ → clean', 'clean → count', 'count → __end__'] }); t.at('__start__', 'clean', 'count', '__end__');
    t.step(8, 'Edges fix the order: START → clean → count → END. START and END are the graph\'s entry and exit, not nodes you write.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'clean', 'count'], channels: { text: 'LastValue', words: 'LastValue', log: 'BinaryOperatorAggregate(add)' } });
    t.step(9, 'compile checks the structure (no dangling nodes) and returns a runnable graph. Open channels: each state key became a channel with its update rule; log is the one with the add reducer.');
    let st = { text: a.text, log: ['input'] };
    t.flow('code', '__start__', 'invoke({"text": …, "log": ["input"]})'); t.call('graph.invoke()'); t.set('state', st);
    t.step(10, 'invoke writes the input into the state. words is missing: a key appears only once someone writes it.');
    t.flow('__start__', 'clean'); t.call('clean(state)'); t.set('state', st); t.step(4, `clean reads state["text"] and returns {"text": "${c}", "log": ["clean"]}: an UPDATE, not a new state.`);
    t.ret(); st = { text: c, log: ['input', 'clean'] }; t.set('state', st); t.at('clean');
    t.step(10, 'LangGraph applies the update: text is overwritten (no reducer), log becomes ["input"] + ["clean"] (operator.add).');
    t.flow('clean', 'count'); t.call('count(state)'); t.set('state', st); t.step(6, `count sees the cleaned text: ${w} words.`);
    t.ret(); st = { text: c, words: w, log: ['input', 'clean', 'count'] }; t.set('state', st); t.at('count');
    t.step(10, 'Merged: words is new, log grows again.');
    t.flow('count', '__end__'); t.step(10, 'END: invoke returns the final state.');
    t.ret(); t.set('out', st); t.flow('__end__', 'code', 'final state');
    t.print(py(st)); t.step(11, 'Everything a node did is visible in the state. In an agent, the state is {"messages": [...]} with a reducer that appends messages: the same mechanics.');
  },
  doc: {
    intro: '<p>LangGraph models a program as a <b>graph</b> over a shared <b>state</b>. Nodes are functions that read the state and return an <b>update</b>, a dict of the keys they change. Edges decide which node runs next. Each key\'s <b>reducer</b> decides how updates merge: by default the new value replaces the old, while <code>Annotated[list, operator.add]</code> appends. Agents, routers, retries and human approvals are all built from these pieces.</p>',
    steps: ['Declare the state: a <code>TypedDict</code>, with reducers where updates should accumulate.', 'Write nodes: <code>def node(state) -> dict</code>, returning only what changes.', '<code>builder.add_node</code>, <code>add_edge(START, ...)</code>, …, <code>add_edge(..., END)</code>.', '<code>graph = builder.compile()</code>, then <code>graph.invoke(initial_state)</code>.'],
    worked: '"  Hello LangGraph World  " → clean: text "hello langgraph world", log + ["clean"] → count: words 3, log + ["count"] → <code>{\'text\': \'hello langgraph world\', \'words\': 3, \'log\': [\'input\', \'clean\', \'count\']}</code>.',
    pitfall: 'Returning the whole state from a node with a list reducer: <code>{"log": state["log"] + ["x"]}</code> is appended AGAIN by operator.add, duplicating the log. Return only the new items.',
    try: 'Watch <code>state</code> between nodes: text is replaced, log only ever grows.',
  },
};

// ---------------------------------------------------------------------------------------------------
const ANS = { billing: "Billing team: we'll check your invoice within 24 h.", technical: 'Tech support: please send us the error log.', other: 'Thanks! A person will reply soon.' };
const router = {
  id: 'routing', name: 'Routing with conditional edges', chapter: CH,
  what: 'A model classifies the input; a conditional edge sends the state to one of several branches.',
  stage: graphStage([['code', 0, 0, 'Your Python code', 'graph.invoke()', 'code'], ['__start__', 1, 0, 'START', '', 'term'], ['classify', 1, 1, 'classify', 'node'], ['llm', 2, 1, 'Chat model', 'structured output', 'llm'], ['billing', 0, 2, 'billing'], ['technical', 1, 2, 'technical'], ['other', 2, 2, 'other'], ['__end__', 1, 3, 'END', '', 'term']],
    [['__start__', 'classify'], ['classify', 'billing', '', 0, true], ['classify', 'technical', '', 0, true], ['classify', 'other', '', 0, true], ['billing', '__end__'], ['technical', '__end__'], ['other', '__end__']]),
  src: `
from typing import Literal, TypedDict                                       @@1
from pydantic import BaseModel
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END

class Ticket(TypedDict):                                                    @@2
    question: str
    category: str
    answer: str

class Route(BaseModel):                                                     @@3
    category: Literal["billing", "technical", "other"]

classifier = init_chat_model("anthropic:${SMALL}").with_structured_output(Route)   @@4

def classify(state: Ticket) -> dict:                                        @@5
    return {"category": classifier.invoke(state["question"]).category}      @@6

def billing(state):   return {"answer": "Billing team: we'll check your invoice within 24 h."}   @@7
def technical(state): return {"answer": "Tech support: please send us the error log."}          @@8
def other(state):     return {"answer": "Thanks! A person will reply soon."}                    @@9
def route(state: Ticket) -> str:                                            @@10
    return state["category"]                                                @@11

builder = StateGraph(Ticket)                                                @@12
for name, fn in [("classify", classify), ("billing", billing), ("technical", technical), ("other", other)]:
    builder.add_node(name, fn)
builder.add_edge(START, "classify")
builder.add_conditional_edges("classify", route, ["billing", "technical", "other"])   @@13
for name in ["billing", "technical", "other"]:
    builder.add_edge(name, END)
graph = builder.compile()                                                   @@14
print(graph.invoke({"question": "{{q}}"})["answer"])                        @@15`,
  inputs: [
    { label: 'a billing question', args: { q: 'I was charged twice this month.', cat: 'billing' }, about: 'The classifier picks billing; only that branch runs.' },
    { label: 'a technical one', args: { q: 'The app crashes when I upload a photo.', cat: 'technical' }, about: 'Same graph, another path.' },
    { label: 'anything else', args: { q: 'Do you have a newsletter?', cat: 'other' }, about: 'The fallback branch. The Literal type guarantees the category is one of the three: there is no fourth path to fall into.' },
  ],
  expect: (a) => [ANS[a.cat]],
  run(t) {
    const a = t.args, nid = idMaker();
    t.step(1, 'Routing is the most common graph shape: decide first, then do one of several things.');
    t.set('Ticket', { $: 'TypedDict', question: 'str', category: 'str', answer: 'str' }); t.step(2, 'The state of one support ticket.');
    t.set('Route', { $: 'ModelMetaclass', category: 'Literal["billing", "technical", "other"]' }); t.step(3, 'The classifier\'s output type: exactly one of three strings, enforced by the schema.');
    t.set('classifier', { $: 'RunnableSequence', first: 'ChatAnthropic + tool Route (forced)', last: 'PydanticToolsParser' }); t.step(4, 'A small model is plenty for classification.');
    t.set('route', { $: 'function', name: 'route' }); t.step(10, 'The routing function: state in, name of the next node out. Plain Python: here it reads the category, but it could apply any rule.');
    t.set('builder', { $: 'StateGraph', nodes: ['classify', 'billing', 'technical', 'other'] }); t.step(12, 'Four nodes.');
    t.at('billing', 'technical', 'other'); t.step(13, 'add_conditional_edges("classify", route, [...]): after classify, call route(state) and go to the node it names. The list declares the possible targets, which are drawn dashed above.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'classify', 'billing', 'technical', 'other'] }); t.step(14, 'Compiled.');
    t.flow('code', '__start__', 'invoke({"question": …})'); t.call('graph.invoke()'); t.set('state', { question: a.q }); t.step(15, 'The ticket enters the graph.');
    t.flow('__start__', 'classify'); t.call('classify(state)'); t.step(6, 'classify calls the classifier on the question.');
    const c = call(nid(), 'Route', { category: a.cat });
    ask(t, { line: 6, sent: [Human(a.q)], reply: AI('', [c], SMALL), nTools: 1, from: 'classify', to: 'llm', name: 'route_obj', structured: { $: 'Route', category: a.cat }, req: 'One forced tool call: the model must answer with a Route.', res: `Route(category="${a.cat}"), validated.` });
    t.ret(); t.set('state', { question: a.q, category: a.cat }); t.at('classify'); t.step(15, 'The update {"category": …} is merged into the state.');
    t.call('route(state)'); t.cond(`state["category"]  →  "${a.cat}"`, true); t.step(11, `The conditional edge calls route: "${a.cat}".`); t.ret();
    t.flow('classify', a.cat, 'route → "' + a.cat + '"'); t.call(`${a.cat}(state)`); t.step({ billing: 7, technical: 8, other: 9 }[a.cat], `Only the ${a.cat} node runs; the other branches are skipped.`); t.ret();
    t.set('state', { question: a.q, category: a.cat, answer: ANS[a.cat] }); t.flow(a.cat, '__end__'); t.step(15, 'Its answer joins the state, then END.');
    t.ret(); t.flow('__end__', 'code', '["answer"]'); t.print(ANS[a.cat]); t.step(15, 'One model call to decide, then plain code (or a specialised agent per branch). Cheap, predictable and easy to test branch by branch.');
  },
  doc: {
    intro: '<p>Not every request needs the same treatment. A <b>conditional edge</b> calls a function on the state and goes to the node it names. Pair it with a classifier that returns a <code>Literal</code> and every request lands on exactly one of a known set of branches. Each branch can be a canned reply, a chain, or a specialised agent.</p>',
    steps: ['A node computes the decision and stores it in the state.', 'A routing function <code>route(state) -> str</code> reads it.', '<code>add_conditional_edges("node", route, ["a", "b", "c"])</code>.', 'Each branch continues with its own edges.'],
    worked: '“The app crashes when I upload a photo.” → Route(category="technical") → technical → “Tech support: please send us the error log.”',
    pitfall: 'Letting the model return free text and matching it with <code>if "bill" in text</code>. A structured <code>Literal</code> output cannot produce a category you did not plan for.',
    try: 'Run the three cases and watch which branch lights up; the other two never run.',
  },
};

// ---------------------------------------------------------------------------------------------------
const W = { Rome: '24°C, sunny', Oslo: '9°C, light rain' };
const react = {
  id: 'agent-graph', name: 'The agent graph by hand', chapter: CH,
  what: 'Build create_agent yourself: MessagesState, a model node, ToolNode and tools_condition.',
  stage: agentGraphStage(['get_weather'], { codeSub: 'graph.invoke()' }),
  src: `
from langchain.chat_models import init_chat_model                    @@1
from langchain.tools import tool
from langgraph.graph import StateGraph, MessagesState, START
from langgraph.prebuilt import ToolNode, tools_condition

@tool                                                                @@2
def get_weather(city: str) -> str:
    """Get the current weather in a city."""
    return {"Rome": "24°C, sunny", "Oslo": "9°C, light rain"}.get(city, "no data")   @@3

model = init_chat_model("anthropic:${MODEL}").bind_tools([get_weather])   @@4

def call_model(state: MessagesState) -> dict:                        @@5
    return {"messages": [model.invoke(state["messages"])]}           @@6

builder = StateGraph(MessagesState)                                  @@7
builder.add_node("model", call_model)
builder.add_node("tools", ToolNode([get_weather]))                   @@8
builder.add_edge(START, "model")
builder.add_conditional_edges("model", tools_condition)   # "tools" or END   @@9
builder.add_edge("tools", "model")                                   @@10
graph = builder.compile()                                            @@11
result = graph.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@12
print(result["messages"][-1].content)                                @@13`,
  inputs: [
    { label: 'one round', args: { q: 'Is it raining in Oslo?', turns: [{ say: '', calls: [['get_weather', { city: 'Oslo' }]] }, { say: 'Yes: 9°C with light rain in Oslo.' }] }, about: 'model → tools → model → END, as create_agent would.' },
    { label: 'two cities', args: { q: 'Rome or Oslo: where is it sunny?', turns: [{ say: '', calls: [['get_weather', { city: 'Rome' }], ['get_weather', { city: 'Oslo' }]] }, { say: 'Rome is sunny (24°C); Oslo has light rain.' }] }, about: 'ToolNode runs both calls of one reply.' },
  ],
  expect: (a) => [a.turns.at(-1).say],
  run(t) {
    const a = t.args;
    t.step(1, 'MessagesState, ToolNode and tools_condition are the three prebuilt pieces of an agent graph.');
    t.set('get_weather', toolObj('get_weather', 'Get the current weather in a city.', { city: { title: 'City', type: 'string' } })); t.step(2, 'A tool.');
    t.set('model', { $: 'RunnableBinding', bound: chat(), kwargs: { tools: ['get_weather'] } }); t.step(4, 'A model with the tool bound, as in the hand-written loop.');
    t.set('call_model', { $: 'function', name: 'call_model' }); t.step(5, 'The model node: call the model on the messages, return the reply as an update.');
    t.set('builder', { $: 'StateGraph', state: 'MessagesState', nodes: ['model'] });
    t.step(7, 'MessagesState is a TypedDict with one key, messages, whose reducer is add_messages: updates are appended, dicts like {"role": "user", …} become message objects, and a message with an existing id replaces the old one.');
    t.set('builder', { $: 'StateGraph', state: 'MessagesState', nodes: ['model', 'tools'] }); t.step(8, 'ToolNode is a ready-made node: for every tool call in the last AIMessage, run the tool (in parallel) and return the ToolMessages.');
    t.at('model', 'tools', '__end__'); t.step(9, 'tools_condition is a ready-made routing function: "tools" if the last message has tool calls, END otherwise.');
    t.set('builder', { $: 'StateGraph', state: 'MessagesState', nodes: ['model', 'tools'], edges: ['__start__ → model', 'model → tools | __end__', 'tools → model'] }); t.step(10, 'And back from tools to model: the cycle that makes it an agent.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'] }); t.step(11, 'This is, in essence, what create_agent builds, which adds the system prompt, structured output, middleware and limits on top.');
    agentRun(t, { line: 12, tools: { get_weather: { body: 3, fn: ({ city }) => W[city] ?? 'no data' } }, turns: a.turns, user: a.q, frame: 'graph.invoke()',
      notes: { req0: 'The model node runs call_model: model.invoke(state["messages"]).', res0: 'The reply is returned as {"messages": [reply]}; add_messages appends it. tools_condition sees tool calls → "tools".', 'in0:get_weather': 'ToolNode runs the tool.', loop0: 'The fixed edge tools → model.', end: 'tools_condition found no tool calls: END.' } });
    t.print(a.turns.at(-1).say); t.step(13, 'Same result as create_agent. Building it yourself pays off when you need a different shape: extra nodes, other routing, several models.');
  },
  doc: {
    intro: '<p><code>create_agent</code> is a graph you could build yourself in a dozen lines. <code>MessagesState</code> holds the conversation with the <code>add_messages</code> reducer. A model node calls the model. <code>ToolNode</code> runs tool calls. <code>tools_condition</code> routes to the tools or to END, and an edge from tools back to the model closes the loop. Knowing these pieces lets you change the shape: add a check before the tools, a summary step, a second model.</p>',
    steps: ['<code>StateGraph(MessagesState)</code>.', '<code>add_node("model", call_model)</code>, <code>add_node("tools", ToolNode(tools))</code>.', '<code>add_edge(START, "model")</code>, <code>add_conditional_edges("model", tools_condition)</code>, <code>add_edge("tools", "model")</code>.', 'Compile and invoke.'],
    worked: '“Rome or Oslo: where is it sunny?” → model (2 calls) → ToolNode (2 ToolMessages) → model → END: 5 messages.',
    pitfall: 'Forgetting <code>add_edge("tools", "model")</code>: the graph would stop after running the tools, and the model would never see their results.',
    try: 'Compare with the create_agent topic: same stage, same steps. Now you know every piece of it.',
  },
};

// ---------------------------------------------------------------------------------------------------
const hitl = {
  id: 'human-in-the-loop', name: 'Human in the loop', chapter: CH,
  what: 'interrupt() pauses the graph and saves it; Command(resume=...) continues it with a person\'s answer.',
  stage: graphStage([['code', 0, 1, 'Your Python code', 'and the person', 'code'], ['__start__', 1, 0, 'START', '', 'term'], ['write', 1, 1, 'write', 'drafts a post'], ['review', 1, 2, 'review', 'interrupt()'], ['__end__', 1, 3, 'END', '', 'term'], ['llm', 2, 1, 'Chat model', 'Claude API', 'llm'], ['saver', 2, 2, 'checkpointer', 'InMemorySaver', 'store']],
    [['__start__', 'write'], ['write', 'review'], ['review', '__end__']]),
  src: `
from typing import TypedDict                                              @@1
from langchain.chat_models import init_chat_model
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command

class Post(TypedDict):                                                    @@2
    topic: str
    draft: str
    status: str

model = init_chat_model("anthropic:${SMALL}")                         @@3

def write(state: Post) -> dict:                                           @@4
    draft = model.invoke(f"One-line post about {state['topic']}").content @@5
    return {"draft": draft}

def review(state: Post) -> dict:                                          @@6
    answer = interrupt({"draft": state["draft"], "question": "Publish?"}) @@7
    return {"status": "published" if answer == "yes" else "discarded"}    @@8

builder = StateGraph(Post)                                                @@9
builder.add_node("write", write)
builder.add_node("review", review)
builder.add_edge(START, "write")
builder.add_edge("write", "review")
builder.add_edge("review", END)
graph = builder.compile(checkpointer=InMemorySaver())                     @@10

config = {"configurable": {"thread_id": "post-1"}}                        @@11
first = graph.invoke({"topic": "LangGraph"}, config)                      @@12
print(first["__interrupt__"][0].value)                                    @@13
final = graph.invoke(Command(resume="{{answer}}"), config)                @@14
print(final["status"])                                                    @@15`,
  inputs: [
    { label: 'approved', args: { answer: 'yes' }, about: 'The person says yes: the paused run continues and publishes.' },
    { label: 'rejected', args: { answer: 'no' }, about: 'The person says no: same resume mechanism, other outcome.' },
  ],
  expect: (a) => [py({ draft: 'LangGraph turns agents into graphs you can pause, inspect and resume.', question: 'Publish?' }), a.answer === 'yes' ? 'published' : 'discarded'],
  run(t) {
    const a = t.args, D = 'LangGraph turns agents into graphs you can pause, inspect and resume.';
    t.step(1, 'interrupt and Command are LangGraph\'s tools for pausing a run and resuming it later, after seconds or days.');
    t.set('Post', { $: 'TypedDict', topic: 'str', draft: 'str', status: 'str' }); t.step(2, 'The state.');
    t.set('model', chat(SMALL)); t.step(3, 'A model to write the draft.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'write', 'review'], checkpointer: 'InMemorySaver' });
    t.step(10, 'A checkpointer is REQUIRED for interrupts: pausing means saving the state somewhere so the run can continue in another call, another process, another day.');
    t.set('config', { configurable: { thread_id: 'post-1' } }); t.step(11, 'The thread identifies this run, so the resume finds it.');
    t.flow('code', '__start__', 'invoke({"topic": "LangGraph"})'); t.call('graph.invoke()'); t.set('state', { topic: 'LangGraph' }); t.step(12, 'First call.');
    t.flow('__start__', 'write'); t.call('write(state)'); t.step(5, 'write asks the model for a draft.');
    ask(t, { line: 5, sent: [Human('One-line post about LangGraph')], reply: AI(D, [], SMALL), from: 'write', to: 'llm', name: null, req: 'The prompt.', res: 'The draft.' });
    t.ret(); t.set('state', { topic: 'LangGraph', draft: D }); t.at('write'); t.step(12, 'Merged into the state.');
    t.flow('write', 'review'); t.call('review(state)'); const iv = { draft: D, question: 'Publish?' };
    t.step(7, 'review calls interrupt(value). It does not return: it raises a special signal that stops the graph right here.');
    t.flow('review', 'saver', 'checkpoint: paused at review'); t.step(7, 'LangGraph saves the state and the position (next node: review) under thread "post-1".');
    t.ret(); t.ret(); const first = { topic: 'LangGraph', draft: D, __interrupt__: [{ $: 'Interrupt', value: iv, id: '9f1c…' }] };
    t.set('first', first); t.flow('review', 'code', '__interrupt__');
    t.step(12, 'invoke returns early. The result contains __interrupt__: a list of Interrupt objects carrying the value you passed. Nothing is waiting in memory: the run exists only as a checkpoint.');
    t.print(py(iv)); t.step(13, 'Show the draft to a person: a web form, a Slack message, an email. Take as long as needed.');
    t.flow('code', 'saver', `invoke(Command(resume="${a.answer}"))`); t.call('graph.invoke()');
    t.step(14, 'Resume: Command(resume=value) with the same thread_id. LangGraph loads the checkpoint and goes back to the paused node.');
    t.flow('saver', 'review', 'restore state'); t.call('review(state)'); t.set('state', { topic: 'LangGraph', draft: D });
    t.step(7, 'IMPORTANT: the node runs again from its first line. This time interrupt(...) finds a resume value and RETURNS it. Code before an interrupt runs twice, so keep it free of side effects.');
    t.set('answer', a.answer); t.step(8, `answer = "${a.answer}".`);
    const status = a.answer === 'yes' ? 'published' : 'discarded';
    t.ret(); t.set('state', { topic: 'LangGraph', draft: D, status }); t.flow('review', '__end__'); t.step(14, 'The update goes into the state; review → END.');
    t.ret(); t.set('final', { topic: 'LangGraph', draft: D, status }); t.flow('__end__', 'code', 'final state');
    t.print(status); t.step(15, `${status}. For agents, HumanInTheLoopMiddleware wraps this same mechanism around chosen tool calls: approve, edit or reject before they run.`);
  },
  doc: {
    intro: '<p>Some steps should wait for a person: sending an email, paying, publishing. <code>interrupt(value)</code> pauses the graph inside a node. The state is saved by the checkpointer, and <code>invoke</code> returns with <code>__interrupt__</code>. Later, possibly from another process, <code>invoke(Command(resume=answer), config)</code> on the same thread restarts that node. This time <code>interrupt</code> returns the answer.</p>',
    steps: ['Compile with a checkpointer and pass a <code>thread_id</code>.', 'In a node: <code>answer = interrupt({...what the person needs to see...})</code>.', 'Read <code>result["__interrupt__"][0].value</code> and ask the person.', '<code>graph.invoke(Command(resume=answer), config)</code>.'],
    worked: 'write → “LangGraph turns agents into graphs you can pause, inspect and resume.” → review pauses → a person says “no” → resume → status “discarded”.',
    pitfall: 'Doing side effects before <code>interrupt</code> in the same node, such as charging a card: the node re-runs from the top on resume, and the card is charged twice. Put side effects after the interrupt, or in a separate node.',
    try: 'Step through line 14: the review node starts over from its first line, and this time line 7 returns.',
  },
};

// ---------------------------------------------------------------------------------------------------
const JOKES = { cats: 'Cats don\'t have owners, they have staff.', compilers: 'My compiler and I have a deal: it complains, I ignore the warnings.', coffee: 'Decaf? I prefer my coffee with consequences.' };
const mapReduce = {
  id: 'map-reduce', name: 'Fan-out with Send (map-reduce)', chapter: CH,
  what: 'Send launches one node per item in parallel; a reducer gathers the results for a final step.',
  stage: graphStage([['__start__', 1, 0, 'START', '', 'term'], ['joke0', 0, 1, 'joke', 'Send #1'], ['joke1', 1, 1, 'joke', 'Send #2'], ['joke2', 2, 1, 'joke', 'Send #3'], ['pick', 1, 2, 'pick', 'node'], ['__end__', 1, 3, 'END', '', 'term'], ['code', 0, 3, 'Your Python code', 'graph.invoke()', 'code'], ['llm', 2, 2.6, 'Chat model', 'Claude API', 'llm']],
    [['__start__', 'joke0', '', 0, true], ['__start__', 'joke1', '', 0, true], ['__start__', 'joke2', '', 0, true], ['joke0', 'pick'], ['joke1', 'pick'], ['joke2', 'pick'], ['pick', '__end__']]),
  src: `
import operator                                                          @@1
from typing import Annotated, TypedDict
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

class State(TypedDict):                                                  @@2
    topics: list[str]
    jokes: Annotated[list[str], operator.add]
    best: str

model = init_chat_model("anthropic:${SMALL}")                        @@3

def fan_out(state: State) -> list[Send]:                                 @@4
    return [Send("joke", {"topic": t}) for t in state["topics"]]         @@5

def joke(arg: dict) -> dict:                                             @@6
    return {"jokes": [model.invoke(f"A one-line joke about {arg['topic']}").content]}   @@7

def pick(state: State) -> dict:                                          @@8
    best = model.invoke("Reply with the funniest one only:\\n" + "\\n".join(state["jokes"]))   @@9
    return {"best": best.content}

builder = StateGraph(State)                                              @@10
builder.add_node("joke", joke)
builder.add_node("pick", pick)
builder.add_conditional_edges(START, fan_out, ["joke"])                  @@11
builder.add_edge("joke", "pick")
builder.add_edge("pick", END)
graph = builder.compile()                                                @@12
print(graph.invoke({"topics": {{topics}}})["best"])                      @@13`,
  inputs: [
    { label: 'three topics', args: { topics: '["cats", "compilers", "coffee"]', list: ['cats', 'compilers', 'coffee'], best: 'compilers' }, about: 'Three Sends, three joke runs in parallel, one pick.' },
    { label: 'two topics', args: { topics: '["cats", "coffee"]', list: ['cats', 'coffee'], best: 'coffee' }, about: 'The number of branches is decided at run time, from the data: here two.' },
  ],
  expect: (a) => [JOKES[a.best]],
  run(t) {
    const a = t.args, L = a.list;
    t.step(1, 'Send lets a routing function start a node many times, each with its own input.');
    t.set('State', { $: 'TypedDict', topics: 'list[str]', jokes: 'Annotated[list[str], operator.add]', best: 'str' }); t.step(2, 'jokes has an append reducer: parallel branches each add one item, and none overwrites another.');
    t.set('model', chat(SMALL)); t.step(3, 'One model shared by all branches.');
    t.set('fan_out', { $: 'function', name: 'fan_out' }); t.step(4, 'A routing function that returns a LIST OF Send objects instead of a node name.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'joke', 'pick'] }); t.step(11, 'add_conditional_edges(START, fan_out, ["joke"]): right after START, fan_out decides how many joke runs to start.');
    t.flow('code', '__start__', `invoke({"topics": ${a.topics}})`); t.call('graph.invoke()'); t.set('state', { topics: L, jokes: [] }); t.step(13, `The input lists ${L.length} topics.`);
    t.call('fan_out(state)'); const sends = L.map((x) => ({ $: 'Send', node: 'joke', arg: { topic: x } })); t.set('sends', sends);
    t.at(...L.map((_, i) => `joke${i}`)); t.step(5, `${L.length} Send("joke", {"topic": …}): each one is a separate run of the joke node with its OWN input, not the graph state. They all run in the same super-step, in parallel.`); t.ret();
    const got = [];
    L.forEach((x, i) => {
      t.call(`joke({"topic": "${x}"})`); t.set('arg', { topic: x });
      ask(t, { line: 7, sent: [Human(`A one-line joke about ${x}`)], reply: AI(JOKES[x], [], SMALL), from: `joke${i}`, to: 'llm', name: null, req: i === 0 ? 'Branch 1 calls the model. (All branches are in flight together; shown one by one.)' : `Branch ${i + 1}.`, res: `“${JOKES[x]}”` });
      t.ret(); got.push(JOKES[x]); t.set('state', { topics: L, jokes: [...got] }); t.flow(`joke${i}`, 'pick', '{"jokes": [one joke]}');
      t.step(13, i === 0 ? 'Each branch returns {"jokes": [its joke]}; operator.add appends them to state["jokes"].' : `${got.length} jokes gathered.`);
    });
    t.call('pick(state)'); t.at('pick'); t.step(9, 'The fixed edge joke → pick waits for ALL joke runs of the super-step, then runs pick once on the gathered list: the reduce step.');
    ask(t, { line: 9, sent: [Human(`Reply with the funniest one only:\n${got.join('\n')}`)], reply: AI(JOKES[a.best], [], SMALL), from: 'pick', to: 'llm', name: 'best', req: `All ${got.length} jokes in one prompt.`, res: 'The winner.' });
    t.ret(); t.set('state', { topics: L, jokes: got, best: JOKES[a.best] }); t.flow('pick', '__end__'); t.step(13, 'best is set; END.');
    t.ret(); t.flow('__end__', 'code', '["best"]'); t.print(JOKES[a.best]); t.step(13, `${L.length + 1} model calls, but the wall-clock time of about 2: the ${L.length} joke calls overlapped. The same pattern summarises many documents, checks many sources, or runs many sub-agents.`);
  },
  doc: {
    intro: '<p>Sometimes the number of tasks is only known at run time: one per document, per topic, per search result. A routing function can return a list of <code>Send(node, input)</code> objects. LangGraph runs that node once per Send, in parallel, each with its own input. A reducer on the state collects the results, and the next edge waits for all of them: <b>map-reduce</b>.</p>',
    steps: ['A list key with a reducer: <code>Annotated[list, operator.add]</code>.', '<code>def fan_out(state): return [Send("work", {...}) for item in ...]</code>.', '<code>add_conditional_edges(source, fan_out, ["work"])</code>.', '<code>add_edge("work", "reduce")</code>: runs once, after all branches.'],
    worked: 'Three topics → three Sends → three jokes appended in parallel → pick sees the list of 3 → one best joke. 4 model calls, about 2 calls\' worth of time.',
    pitfall: 'Giving the list key no reducer: parallel branches would each write <code>jokes</code>, and LangGraph raises an error because it cannot know which value to keep.',
    try: 'Switch to “two topics”: the third joke box stays dark. The fan-out is decided by the data, not the graph.',
  },
};

export default [basics, router, react, hitl, mapReduce];
