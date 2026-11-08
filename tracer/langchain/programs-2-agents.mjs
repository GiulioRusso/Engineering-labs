// 2 · Agents: create_agent and what its graph does, streaming tokens and steps, tools that fail, a typed
// final answer, and runtime context the model never sees.
import { MODEL, SMALL, Human, AI, chat, toolObj, idMaker, call, ask, agentStage, agentGraphStage, agentRun, box, py, pydStr } from './lib.mjs';

const CH = '2 · Agents';
const WEATHER = { Rome: '24°C, sunny', Oslo: '9°C, light rain', Tokyo: '18°C, cloudy' };
const TIMES = { Rome: '14:05', Oslo: '14:05', Tokyo: '21:05' };
const sArgs = (d) => ({ city: { title: 'City', type: 'string', ...(d ? { description: d } : {}) } });

// ---------------------------------------------------------------------------------------------------
const create = {
  id: 'create-agent', name: 'create_agent', chapter: CH,
  what: 'One call builds the whole loop: a graph START → model ⇄ tools → END that runs until the model stops asking.',
  stage: agentGraphStage(['get_weather', 'get_time']),
  src: `
from langchain.agents import create_agent                     @@1
from langchain.tools import tool

WEATHER = {"Rome": "24°C, sunny", "Oslo": "9°C, light rain", "Tokyo": "18°C, cloudy"}
TIMES = {"Rome": "14:05", "Oslo": "14:05", "Tokyo": "21:05"}

@tool                                                         @@2
def get_weather(city: str) -> str:
    """Get the current weather in a city."""
    return WEATHER.get(city, "no data")                       @@3

@tool                                                         @@4
def get_time(city: str) -> str:
    """Get the local time in a city."""
    return TIMES.get(city, "unknown")                         @@5

agent = create_agent(                                         @@6
    model="anthropic:${MODEL}",
    tools=[get_weather, get_time],
    system_prompt="You are a travel assistant. Be brief.",
)
result = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@7
print(result["messages"][-1].content)                         @@8
print(len(result["messages"]), "messages")                    @@9`,
  inputs: [
    { label: 'one tool', args: { q: "What's the weather in Rome?", turns: [{ say: '', calls: [['get_weather', { city: 'Rome' }]] }, { say: 'Rome: 24°C and sunny.' }] }, about: 'One tool call, then the answer: the graph goes model → tools → model → END.' },
    { label: 'two tools at once', args: { q: 'Weather and local time in Tokyo?', turns: [{ say: "I'll check both.", calls: [['get_weather', { city: 'Tokyo' }], ['get_time', { city: 'Tokyo' }]] }, { say: 'In Tokyo it is 21:05, 18°C and cloudy.' }] }, about: 'Two independent calls in one reply: the tools node runs both before going back to the model.' },
    { label: 'no tool', args: { q: 'Thanks, that is all!', turns: [{ say: 'You are welcome, have a good trip!' }] }, about: 'The model answers straight away: model → END, the tools node never runs.' },
  ],
  expect: (a) => [a.turns.at(-1).say, `${1 + a.turns.length + a.turns.reduce((n, x) => n + (x.calls?.length || 0), 0)} messages`],
  run(t) {
    const a = t.args;
    t.step(1, 'create_agent is LangChain\'s standard agent: it builds the tool-calling loop of the previous chapter as a LangGraph graph you can run, stream, pause and resume.');
    t.set('get_weather', toolObj('get_weather', 'Get the current weather in a city.', sArgs())); t.step(2, 'Tools exactly as before.');
    t.set('get_time', toolObj('get_time', 'Get the local time in a city.', sArgs())); t.step(4, 'A second tool.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'], edges: ['__start__ → model', 'model → tools | __end__', 'tools → model'], state: "{'messages': list[AnyMessage]}" });
    t.at('__start__', 'model', 'tools', '__end__');
    t.step(6, 'create_agent returns a compiled graph, drawn above: a model node that calls the LLM, a tools node that runs tools, and a conditional edge after the model, to tools if the reply has tool calls, to END if not. The model string is turned into a ChatAnthropic for you; the system prompt is added in front of every model call.');
    const W = { get_weather: { body: 3, fn: ({ city }) => WEATHER[city] ?? 'no data' }, get_time: { body: 5, fn: ({ city }) => TIMES[city] ?? 'unknown' } };
    const { result } = agentRun(t, { line: 7, tools: W, turns: a.turns, user: a.q, sys: 'You are a travel assistant. Be brief.',
      notes: { res0: a.turns.length > 1 ? undefined : 'No tool calls: the conditional edge after the model node goes straight to END.' } });
    const last = result.messages.at(-1);
    t.print(last.content); t.step(8, 'The final state is a dict; its "messages" list holds the whole run, and the last one is the answer. Unlike your hand-written loop, every step of this run could have been streamed, interrupted or saved (next topics).');
    t.print(`${result.messages.length} messages`); t.step(9, `The system prompt is not in the list: it is configuration, added at each model call, not part of the conversation state.`);
  },
  doc: {
    intro: '<p><code>create_agent(model, tools, system_prompt)</code> is the tool-calling loop packaged as a <b>graph</b>. The <b>state</b> is a dict with a <code>messages</code> list. A <b>model node</b> calls the LLM and appends its reply; a <b>tools node</b> runs the requested tools and appends their results. A <b>conditional edge</b> after the model goes either to the tools or to END. Your code calls <code>agent.invoke</code> once and gets the final state back.</p>',
    steps: ['Define the tools.', '<code>agent = create_agent(model="provider:model", tools=[...], system_prompt="...")</code>.', '<code>agent.invoke({"messages": [{"role": "user", "content": ...}]})</code>.', 'Read <code>result["messages"][-1]</code>.'],
    worked: '“Weather and local time in Tokyo?”: model (2 calls) → tools (get_weather, get_time) → model (answer) → END. The state ends with 5 messages: Human, AI, Tool, Tool, AI.',
    pitfall: 'Looking for the system prompt in <code>result["messages"]</code>. It is added at every model call and never stored in the state.',
    try: 'Compare “one tool” and “no tool”: the same graph, different paths through it. The model\'s reply alone decides the route.',
  },
};

// ---------------------------------------------------------------------------------------------------
const CHUNKS = {
  haiku: ['Silent', ' stack trace', ' glows', '\nOne', ' missing', ' semicolon', '\nDawn', ' breaks', ' on', ' green', ' tests'],
  answer: ['Streaming', ' sends', ' tokens', ' as', ' soon', ' as', ' they', ' are', ' generated', ', so', ' users', ' see', ' progress', ' at', ' once', '.'],
};
const stream = {
  id: 'stream-tokens', name: 'Streaming tokens', chapter: CH,
  what: 'model.stream yields AIMessageChunks as the text is generated; adding chunks rebuilds the full message.',
  stage: agentStage([], { codeSub: 'for chunk in model.stream()', llmSub: 'server-sent events' }),
  src: `
from langchain.chat_models import init_chat_model             @@1

model = init_chat_model("anthropic:${SMALL}")             @@2
full = None                                                   @@3
for chunk in model.stream("{{q}}"):                           @@4
    print(chunk.text, end="|")                                @@5
    full = chunk if full is None else full + chunk            @@6
print()                                                       @@7
print(full.text)                                              @@8
print(full.usage_metadata)                                    @@9`,
  inputs: [
    { label: 'a haiku', args: { q: 'Write a haiku about debugging.', k: 'haiku' }, about: 'Eleven chunks; the bars show where each one ended.' },
    { label: 'a sentence', args: { q: 'In one sentence: why stream?', k: 'answer' }, about: 'Chunk boundaries fall wherever the tokens fall, not at words.' },
  ],
  expect: (a) => { const c = CHUNKS[a.k]; return [`${c.join('|')}|`, c.join(''), '{…}']; },
  run(t) {
    const a = t.args, ch = CHUNKS[a.k], tin = 8 + Math.round(a.q.length / 3.8) + 6, tout = ch.length;
    t.step(1, 'Every chat model has stream next to invoke.'); t.set('model', chat(SMALL)); t.step(2, 'A fast model; streaming makes any model feel faster.');
    t.set('full', null); t.step(3, 'full will collect the chunks into one message.');
    t.flow('code', 'llm', 'request · stream=True');
    t.step(4, 'stream sends the same request with streaming on and returns an iterator at once. Claude answers with server-sent events: a message_start, then one delta per few tokens, then message_stop.');
    let full = null;
    ch.forEach((txt, i) => {
      const chunk = { $: 'AIMessageChunk', content: [{ type: 'text', text: txt, index: 0 }], usage_metadata: i === 0 ? { input_tokens: tin, output_tokens: 1, total_tokens: tin + 1 } : i === ch.length - 1 ? { input_tokens: 0, output_tokens: tout - 1, total_tokens: tout - 1 } : null, chunk_position: i === ch.length - 1 ? 'last' : null };
      t.flow('llm', 'code', `chunk ${i + 1}: ${JSON.stringify(txt)}`); t.set('chunk', chunk);
      if (i < 3 || i === ch.length - 1) t.step(4, i === 0 ? 'The first chunk arrives after a fraction of a second, long before the answer is complete. It is an AIMessageChunk: a piece of a message. With Claude its content is a list of blocks; the first chunk also carries the input token count.' : i === ch.length - 1 ? 'The last chunk carries the output token count.' : 'Each new chunk replaces the loop variable.');
      t.write(`${txt}|`);
      if (i < 3 || i === ch.length - 1) t.step(5, '.text joins the text blocks of the chunk. Printed with end="|" to show the boundaries; a chat UI would append it to the screen instead.');
      full = full ? { ...full, content: [{ type: 'text', text: full.content[0].text + txt, index: 0 }], usage_metadata: chunk.usage_metadata ? { input_tokens: full.usage_metadata.input_tokens + chunk.usage_metadata.input_tokens, output_tokens: full.usage_metadata.output_tokens + chunk.usage_metadata.output_tokens, total_tokens: full.usage_metadata.total_tokens + chunk.usage_metadata.total_tokens } : full.usage_metadata } : chunk;
      t.set('full', full);
      if (i < 3 || i === ch.length - 1) t.step(6, i === 0 ? 'The first chunk becomes full.' : 'chunk + chunk is defined: texts are concatenated, token counts added, tool-call fragments merged. Adding all chunks gives the same message invoke would have returned.');
    });
    t.print(''); t.step(7, 'End the line of streamed output.');
    t.print(ch.join('')); t.step(8, 'The text of the accumulated message.');
    t.print(py(full.usage_metadata)); t.step(9, 'Usage summed from the first and last chunks: what you pay is the same as with invoke. Streaming changes how soon text arrives, not how much is generated.');
  },
  doc: {
    intro: '<p>A long answer can take seconds to generate. With <code>invoke</code> the user stares at nothing until it is done. With <code>stream</code> the text appears as it is produced. Each step of the iterator yields an <code>AIMessageChunk</code>; chunks support <code>+</code>, so adding them up gives the complete message, token usage included.</p>',
    steps: ['<code>for chunk in model.stream(input):</code> the request is the same, the reply arrives in pieces.', 'Show <code>chunk.text</code> as it comes.', 'Accumulate: <code>full = chunk if full is None else full + chunk</code>.', 'Use <code>full</code> as the final AIMessage.'],
    worked: 'The haiku arrives in 11 chunks. The first comes after about 0.3 s, the last after about 1.2 s. With invoke, nothing would show for the whole 1.2 s.',
    pitfall: 'Joining <code>chunk.content</code> as strings. With Claude, content is a list of blocks; use <code>.text</code>, which works for every provider.',
    try: 'Watch <code>full.usage_metadata</code> at the last step: input tokens come in the first chunk, output tokens in the last.',
  },
};

// ---------------------------------------------------------------------------------------------------
const streamAgent = {
  id: 'stream-agent', name: 'Streaming agent steps', chapter: CH,
  what: 'agent.stream with stream_mode="updates" yields one dict per node as it finishes: watch the agent think.',
  stage: agentGraphStage(['get_weather'], { codeSub: 'for chunk in agent.stream()' }),
  src: `
from langchain.agents import create_agent                                @@1
from langchain.tools import tool

@tool                                                                    @@2
def get_weather(city: str) -> str:
    """Get the current weather in a city."""
    return {"Rome": "24°C, sunny", "Oslo": "9°C, light rain"}.get(city, "no data")   @@3

agent = create_agent("anthropic:${MODEL}", tools=[get_weather])    @@4
question = {"messages": [{"role": "user", "content": "{{q}}"}]}
for chunk in agent.stream(question, stream_mode="updates"):              @@5
    for node, update in chunk.items():                                   @@6
        last = update["messages"][-1]                                    @@7
        print(f"[{node}] {last.type}: {last.text or last.tool_calls}")   @@8`,
  inputs: [
    { label: 'compare two cities', args: { q: 'Is it warmer in Rome or Oslo?', calls: [{ city: 'Rome' }, { city: 'Oslo' }], answer: 'Rome is warmer: 24°C against 9°C.' }, about: 'Model (2 calls), tools (each result as it is ready), model (answer): one printed line per update.' },
    { label: 'one city', args: { q: 'Weather in Oslo?', calls: [{ city: 'Oslo' }], answer: 'Oslo: 9°C with light rain.' }, about: 'Three updates: model, tools, model.' },
  ],
  expect: (a) => { return [`[model] ai: [${a.calls.map((c, i) => `{'name': 'get_weather', 'args': {'city': '${c.city}'}, 'id': '…', 'type': 'tool_call'}`).join(', ')}]`, ...a.calls.map((c) => `[tools] tool: ${{ Rome: '24°C, sunny', Oslo: '9°C, light rain' }[c.city]}`), `[model] ai: ${a.answer}`]; },
  run(t) {
    const a = t.args, nid = idMaker(), W = { Rome: '24°C, sunny', Oslo: '9°C, light rain' }, msgs = [Human(a.q)], n = a.calls.length; void n;
    t.step(1, 'The same agent as before, consumed differently.');
    t.set('get_weather', toolObj('get_weather', 'Get the current weather in a city.', sArgs())); t.step(2, 'One tool.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'] }); t.step(4, 'create_agent also accepts the model as its first positional argument.');
    t.set('question', { messages: [{ role: 'user', content: a.q }] });
    t.flow('code', '__start__', 'stream(question, stream_mode="updates")');
    t.step(5, 'agent.stream runs the same graph but hands control back after every node. stream_mode="updates" yields {node_name: what_that_node_returned}. ("values" would yield the whole state each time; "messages" the LLM tokens.)');
    const emit = (node, update, text) => {
      t.set('chunk', { [node]: update }); t.flow(node === 'model' ? 'model' : 'tools', 'code', `{"${node}": update}`);
      t.step(5, node === 'model' ? 'The model node finished: the loop body runs NOW, while the graph waits to continue.' : 'The tools node finished.');
      t.set('node', node); t.set('update', update); t.step(6, `One key per node that ran in this step: "${node}".`);
      const last = update.messages.at(-1); t.set('last', last); t.step(7, 'update["messages"] holds only what this node added, not the whole history.');
      t.print(text); t.step(8, `${last.type === 'ai' ? (last.tool_calls.length ? 'An AI message with tool calls and no text: tool_calls is printed.' : 'The answer.') : 'A tool result, printed as soon as it exists.'} In an app this is where you would show "Checking the weather…".`);
    };
    const calls = a.calls.map((c) => call(nid(), 'get_weather', c)), ai1 = AI('', calls);
    t.at('model'); ask(t, { line: 5, sent: msgs, reply: ai1, nTools: 1, from: 'model', to: 'llm', name: null, req: 'Inside the generator, the model node calls the model.', res: 'The reply asks for the tool.' });
    msgs.push(ai1); t.conv(msgs, "state['messages']");
    emit('model', { messages: [ai1] }, `[model] ai: [${calls.map((c) => `{'name': 'get_weather', 'args': {'city': '${c.args.city}'}, 'id': '${c.id}', 'type': 'tool_call'}`).join(', ')}]`);
    const tms = calls.map((c) => ({ $: 'ToolMessage', content: W[c.args.city], name: 'get_weather', tool_call_id: c.id, type: 'tool' }));
    t.flow('code', 'tools', 'next()'); t.call(`get_weather(city="${calls[0].args.city}")`); t.set('city', calls[0].args.city); t.step(3, `Asking the generator for the next item lets the graph continue: the tools node runs get_weather${calls.length > 1 ? ' for each call (in parallel threads)' : ''}.`); t.ret();
    for (const tm of tms) { msgs.push(tm); }
    t.conv(msgs, "state['messages']");
    tms.forEach((tm) => emit('tools', { messages: [tm] }, `[tools] tool: ${tm.content}`));
    const ai2 = AI(a.answer); t.flow('code', 'model', 'next()'); t.at('model');
    ask(t, { line: 5, sent: msgs, reply: ai2, nTools: 1, from: 'model', to: 'llm', name: null, req: 'Back in the model node with the tool results.', res: 'The answer, no tool calls: the next update is the last one.' });
    msgs.push(ai2); t.conv(msgs, "state['messages']");
    emit('model', { messages: [ai2] }, `[model] ai: ${a.answer}`);
    t.flow('model', '__end__'); t.step(5, 'The graph reached END: the generator is exhausted and the for loop ends. Same final state as invoke, delivered piece by piece.');
  },
  doc: {
    intro: '<p>An agent can take several model calls and tool runs before it answers. <code>agent.stream(..., stream_mode="updates")</code> yields after <b>every node</b>, so your program can show progress, log each step, or stop early. The graph pauses between items: nothing runs until you ask for the next one.</p>',
    steps: ['<code>for chunk in agent.stream(input, stream_mode="updates"):</code>', 'Each chunk is <code>{node_name: update}</code>; the update holds what that node added.', 'Other modes: <code>"values"</code> (whole state each step), <code>"messages"</code> (tokens of every model call), or a list of modes.'],
    worked: '“Is it warmer in Rome or Oslo?” gives [model] with two tool calls, then [tools] Rome, [tools] Oslo, then [model] with the answer. Four lines, four updates.',
    pitfall: 'Expecting the full history in each update. With "updates" you get only the new messages; use stream_mode="values" for the whole state.',
    try: 'Count the printed lines: one per node update. A UI would turn each line into a progress message.',
  },
};

// ---------------------------------------------------------------------------------------------------
const errors = {
  id: 'tool-errors', name: 'When a tool fails', chapter: CH,
  what: 'Return the error as text and the model can read it, fix its arguments and try again.',
  stage: agentGraphStage(['get_weather']),
  src: `
from langchain.agents import create_agent                               @@1
from langchain.tools import tool

WEATHER = {"Rome": "24°C, sunny", "Oslo": "9°C, light rain"}

@tool                                                                   @@2
def get_weather(city: str) -> str:
    """Current weather. \`city\` must be a plain city name, like "Rome"."""
    if city not in WEATHER:                                             @@3
        return f"Error: unknown city {city!r}. Known: {', '.join(WEATHER)}"   @@4
    return WEATHER[city]                                                @@5

agent = create_agent("anthropic:${MODEL}", tools=[get_weather])   @@6
result = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@7
print(result["messages"][-1].content)                                   @@8`,
  inputs: [
    { label: 'self-correction', args: { q: 'Weather in Rome, Italy?', turns: [{ say: '', calls: [['get_weather', { city: 'Rome, Italy' }]] }, { say: 'Let me use the plain name.', calls: [['get_weather', { city: 'Rome' }]] }, { say: 'Rome: 24°C and sunny.' }] }, about: 'The first call fails, the model reads the error and retries with "Rome".' },
    { label: 'cannot be done', args: { q: 'Weather in Atlantis?', turns: [{ say: '', calls: [['get_weather', { city: 'Atlantis' }]] }, { say: "Sorry, I don't have weather data for Atlantis. I can check Rome or Oslo." }] }, about: 'No retry can help: the error lists what exists, so the model explains instead of guessing.' },
  ],
  expect: (a) => [a.turns.at(-1).say],
  run(t) {
    const a = t.args, W = { Rome: '24°C, sunny', Oslo: '9°C, light rain' };
    t.step(1, 'Tools fail: bad arguments, missing records, timeouts. The question is who finds out.');
    t.set('WEATHER', W);
    t.set('get_weather', toolObj('get_weather', 'Current weather. `city` must be a plain city name, like "Rome".', sArgs())); t.step(2, 'The docstring already says what a valid city looks like: the cheapest error is the one never made.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'] }); t.step(6, 'A standard agent.');
    const fn = ({ city }) => (city in W ? W[city] : `Error: unknown city '${city}'. Known: Rome, Oslo`);
    agentRun(t, { line: 7, tools: { get_weather: { body: 3, fn } }, turns: a.turns, user: a.q,
      notes: { 'in0:get_weather': `"${a.turns[0].calls[0][1].city}" is not a key of WEATHER, so the check on line 3 is true and the function returns an error string instead of raising. To the agent this is a normal result.`,
        'back0:get_weather': 'The error becomes an ordinary ToolMessage. The model will read it like any other result: what went wrong and what would work.',
        res1: a.turns.length > 2 ? 'The model read "unknown city \'Rome, Italy\'. Known: Rome, Oslo" and corrected its own argument. No code of yours handled the error.' : 'Nothing sensible to retry: the model tells the user what it can do instead.' } });
    t.print(a.turns.at(-1).say); t.step(8, a.turns.length > 2 ? 'Recovered in one extra round. Had the tool raised an exception, the run would have stopped (or the error would have reached the model as a bare traceback, depending on how errors are handled). An error message written for the model is the most reliable recovery.' : 'A useful refusal instead of an invented forecast: the error text gave the model the facts it needed.');
  },
  doc: {
    intro: '<p>A tool that raises an exception stops the run, unless something catches it. A tool that <b>returns</b> its error as text turns the failure into information the model can act on. Write errors for the model: say what was wrong and what valid input looks like. It will usually fix its arguments, or explain to the user why it cannot.</p>',
    steps: ['Validate inside the tool.', 'On failure, return <code>"Error: ... Valid values: ..."</code> rather than raising.', 'Raise only for failures no model can fix (credentials, a bug), where stopping is right.'],
    worked: '<code>get_weather("Rome, Italy")</code> → “Error: unknown city \'Rome, Italy\'. Known: Rome, Oslo” → <code>get_weather("Rome")</code> → “24°C, sunny”. One extra model call.',
    pitfall: 'Returning an empty string or “None” on failure. The model cannot tell “no data” from “wrong input” and may make up an answer.',
    try: 'Open the ToolMessage after the first call: an error is just content. The agent needed no special code for it.',
  },
};

// ---------------------------------------------------------------------------------------------------
const typed = {
  id: 'agent-structured', name: 'A typed final answer', chapter: CH,
  what: 'response_format makes the agent end with a validated object, after using its tools as usual.',
  stage: agentGraphStage(['get_weather']),
  src: `
from pydantic import BaseModel, Field                                   @@1
from langchain.agents import create_agent
from langchain.agents.structured_output import ToolStrategy
from langchain.tools import tool

class Forecast(BaseModel):                                              @@2
    city: str
    temperature_c: float
    advice: str = Field(description="One short sentence of advice")

@tool                                                                   @@3
def get_weather(city: str) -> str:
    """Get the current weather in a city."""
    return {"Rome": "24°C, sunny", "Oslo": "9°C, light rain"}.get(city, "no data")   @@4

agent = create_agent("anthropic:${MODEL}", tools=[get_weather],   @@5
                     response_format=ToolStrategy(Forecast))
result = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@6
fc = result["structured_response"]                                      @@7
print(fc)                                                               @@8
print(fc.temperature_c > 15)                                            @@9`,
  inputs: [
    { label: 'Oslo', args: { q: 'Should I pack a jacket for Oslo?', city: 'Oslo', f: { city: 'Oslo', temperature_c: 9.0, advice: 'Yes: bring a waterproof jacket.' } }, about: 'Tool first, then the final answer as a Forecast.' },
    { label: 'Rome', args: { q: 'What should I wear in Rome today?', city: 'Rome', f: { city: 'Rome', temperature_c: 24.0, advice: 'Light clothes and sunglasses.' } }, about: 'The same shape every time, whatever the question.' },
  ],
  expect: (a) => [pydStr(a.f), a.f.temperature_c > 15 ? 'True' : 'False'],
  run(t) {
    const a = t.args, W = { Rome: '24°C, sunny', Oslo: '9°C, light rain' };
    t.step(1, 'ToolStrategy is one way to get structured output from an agent: the schema is offered as one more tool.');
    t.set('Forecast', { $: 'ModelMetaclass', name: 'Forecast', fields: { city: 'str', temperature_c: 'float', advice: 'str' } }); t.step(2, 'The shape of the final answer.');
    t.set('get_weather', toolObj('get_weather', 'Get the current weather in a city.', sArgs())); t.step(3, 'The usual tool.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'], response_format: 'ToolStrategy(Forecast)' });
    t.step(5, 'response_format=ToolStrategy(Forecast): besides get_weather, the model gets a tool named Forecast, and is told that calling it ends the run. (Passing Forecast alone lets LangChain choose: the provider\'s native structured output if the model supports it, else this tool strategy.)');
    const { sr } = agentRun(t, { line: 6, tools: { get_weather: { body: 4, fn: ({ city }) => W[city] ?? 'no data' } }, turns: [{ say: '', calls: [['get_weather', { city: a.city }]] }, { say: '', calls: [['Forecast', a.f]] }], user: a.q,
      structured: { name: 'Forecast', parse: (x) => ({ $: 'Forecast', ...x }) }, notes: { req0: 'Two tool schemas: get_weather and Forecast. The model needs data first.', res1: 'This time the model "calls" Forecast: its arguments are the final answer, typed as the schema asks (temperature as a number, not "9°C").' } });
    t.set('fc', sr); t.step(7, 'structured_response sits next to messages in the final state: a Forecast object.');
    t.print(pydStr(a.f)); t.step(8, 'A validated object, built from the model\'s final tool call.');
    t.print(a.f.temperature_c > 15 ? 'True' : 'False'); t.step(9, 'A float you can compute with: no parsing of "24°C" out of a sentence.');
  },
  doc: {
    intro: '<p>An agent usually ends with text. When a program, not a person, reads the answer, ask for an object: <code>response_format=Schema</code>. The agent still uses its tools; only the last step changes. The final answer is validated against the schema and returned as <code>result["structured_response"]</code>.</p>',
    steps: ['Describe the answer as a Pydantic class.', '<code>create_agent(..., response_format=ToolStrategy(Schema))</code>, or just <code>Schema</code> to let LangChain pick a strategy.', 'Read <code>result["structured_response"]</code>.'],
    worked: '“Should I pack a jacket for Oslo?” → get_weather("Oslo") → “9°C, light rain” → Forecast(city=\'Oslo\', temperature_c=9.0, advice=\'Yes: bring a waterproof jacket.\').',
    pitfall: 'Parsing the last message\'s text with regular expressions. Wording changes from run to run; a schema does not.',
    try: 'Open the final state: <code>messages</code> keeps the whole story, <code>structured_response</code> holds the result.',
  },
};

// ---------------------------------------------------------------------------------------------------
const ORDERS = { u1: ['#1042 headphones (shipped)'], u2: ['#2001 kettle (processing)', '#2002 mug (delivered)'] };
const context = {
  id: 'runtime-context', name: 'Runtime context', chapter: CH,
  what: 'Pass data to tools per call (who the user is) without putting it in the prompt or letting the model change it.',
  stage: agentGraphStage(['my_orders'], { extra: [box('ctx', 10, 150, 'context', 'Context(user_id)', { w: 140, h: 40, kind: 'store' })] }),
  src: `
from dataclasses import dataclass                                       @@1
from langchain.agents import create_agent
from langchain.tools import tool, ToolRuntime

@dataclass                                                              @@2
class Context:
    user_id: str

ORDERS = {"u1": ["#1042 headphones (shipped)"],
          "u2": ["#2001 kettle (processing)", "#2002 mug (delivered)"]}

@tool                                                                   @@3
def my_orders(runtime: ToolRuntime[Context]) -> str:
    """List the current user's orders."""
    uid = runtime.context.user_id                                       @@4
    return "; ".join(ORDERS.get(uid, [])) or "no orders"                @@5

agent = create_agent("anthropic:${MODEL}", tools=[my_orders],     @@6
                     context_schema=Context)
result = agent.invoke(                                                  @@7
    {"messages": [{"role": "user", "content": "Where are my orders?"}]},
    context=Context(user_id="{{uid}}"),
)
print(result["messages"][-1].content)                                   @@8`,
  inputs: [
    { label: 'user u1', args: { uid: 'u1', say: 'Your headphones (#1042) have shipped.' }, about: 'The same question and code; the context says who is asking.' },
    { label: 'user u2', args: { uid: 'u2', say: 'Your kettle (#2001) is being processed and your mug (#2002) was delivered.' }, about: 'Another user, another answer, and the model never saw a user id.' },
  ],
  expect: (a) => [a.say],
  run(t) {
    const a = t.args, ctx = { $: 'Context', user_id: a.uid };
    t.step(1, 'ToolRuntime gives a tool access to things the model must not control: the run\'s context, the state, the long-term store.');
    t.set('Context', { $: 'type', name: 'Context', fields: { user_id: 'str' } }); t.step(2, 'Context: per-call data your application knows (user id, permissions, locale), fixed for the whole run.');
    t.set('my_orders', toolObj('my_orders', "List the current user's orders.", {}));
    t.step(3, 'Look at .args: it is EMPTY. A parameter typed ToolRuntime is injected by LangChain and hidden from the schema, so the model cannot pass a user id, not even by accident or by prompt injection.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'], context_schema: 'Context' }); t.step(6, 'context_schema declares what the context looks like.');
    t.set('ctx', ctx);
    agentRun(t, { line: 7, tools: { my_orders: { body: 4, fn: () => ORDERS[a.uid].join('; ') } }, turns: [{ say: '', calls: [['my_orders', {}]] }, { say: a.say }], user: 'Where are my orders?', input: `invoke(..., context=Context("${a.uid}"))`,
      notes: { start: `context=Context(user_id="${a.uid}") travels with the run, outside the state: not a message, never sent to the model.`, res0: 'The model calls my_orders with no arguments: there is nothing for it to fill in.', 'in0:my_orders': `LangChain injects runtime; runtime.context is the Context passed to invoke, so uid = "${a.uid}". The model never had a say in it.`, 'back0:my_orders': `ORDERS["${a.uid}"], joined: the orders of this user and of no one else.` } });
    t.print(a.say); t.step(8, 'Multi-user safety by construction: the identity comes from your code, the model only decides WHETHER to look up orders.');
  },
  doc: {
    intro: '<p>Some data must reach a tool but must not come from the model: who the user is, what they may access. Put it in the prompt and the model could repeat it, or be talked into changing it. <b>Runtime context</b> is a typed object passed to <code>invoke(..., context=...)</code>. Tools read it through a <code>ToolRuntime</code> parameter, which LangChain injects and hides from the tool\'s schema.</p>',
    steps: ['Define <code>Context</code> (a dataclass) and pass <code>context_schema=Context</code>.', 'Add <code>runtime: ToolRuntime[Context]</code> to a tool; read <code>runtime.context</code>.', 'Call <code>agent.invoke(input, context=Context(...))</code>.'],
    worked: 'User u2 asks “Where are my orders?” → <code>my_orders()</code> with no arguments → <code>runtime.context.user_id</code> = "u2" → kettle and mug.',
    pitfall: 'Adding <code>user_id: str</code> as a normal tool argument. The model would fill it in from the conversation, and a user could simply type someone else\'s id.',
    try: 'At line 3, open <code>my_orders → args</code>: empty. The runtime parameter is invisible to the model.',
  },
};

export default [create, stream, streamAgent, errors, typed, context];
