// 6 · Production: middleware around the model call, counting tokens and cost with a callback, and
// evaluating an agent against a dataset with an LLM judge.
import { MODEL, Human, AI, ToolMsg, chat, toolObj, idMaker, call, ask, agentGraphStage, agentRun, box, py } from './lib.mjs';

const CH = '6 · Production';

// ---------------------------------------------------------------------------------------------------
const OVERLOAD = "Error code: 529 - {'type': 'error', 'error': {'type': 'overloaded_error', 'message': 'Overloaded'}}";
const middleware = {
  id: 'middleware', name: 'Middleware', chapter: CH,
  what: 'Hooks that run before every model call or wrap it: logging, retries, limits, trimming, without touching the agent loop.',
  stage: { actors: [box('code', 10, 64, 'Your code', 'agent.invoke()', { w: 120, h: 56, kind: 'code' }), box('model', 150, 10, 'model node', '', { w: 120, h: 38 }), box('log', 150, 66, 'log_size', 'before_model', { w: 120, h: 42 }), box('retry', 150, 126, 'retry', 'wrap_model_call', { w: 120, h: 42 }), box('llm', 300, 126, 'Chat model', 'Claude API', { w: 120, h: 42, kind: 'llm' }), box('tools', 300, 10, 'tools node', 'get_weather', { w: 120, h: 38, kind: 'tool' }), box('__end__', 317, 72, 'END', '', { w: 86, h: 28, kind: 'term' })],
    links: [{ from: 'model', to: 'log' }, { from: 'log', to: 'retry' }, { from: 'retry', to: 'llm' }, { from: 'model', to: 'tools', bend: 12 }, { from: 'tools', to: 'model', bend: 12 }, { from: 'model', to: '__end__' }], caption: 'every model call passes through the middleware' },
  src: `
from langchain.agents import create_agent                                         @@1
from langchain.agents.middleware import AgentState, ModelRequest, ModelResponse, before_model, wrap_model_call
from langchain.tools import tool
from langgraph.runtime import Runtime

@before_model                                                                     @@2
def log_size(state: AgentState, runtime: Runtime) -> dict | None:
    print(f"model call with {len(state['messages'])} messages")                  @@3
    return None

@wrap_model_call                                                                  @@4
def retry(request: ModelRequest, handler) -> ModelResponse:
    for attempt in range(1, 4):                                                   @@5
        try:
            return handler(request)                                               @@6
        except Exception as e:                                                    @@7
            print(f"attempt {attempt} failed: {e}")                               @@8
    raise RuntimeError("model unavailable after 3 attempts")

@tool                                                                             @@9
def get_weather(city: str) -> str:
    """Get the current weather in a city."""
    return {"Rome": "24°C, sunny"}.get(city, "no data")                           @@10

agent = create_agent("anthropic:${MODEL}", tools=[get_weather],              @@11
                     middleware=[log_size, retry])
result = agent.invoke({"messages": [{"role": "user", "content": "Weather in Rome?"}]})   @@12
print(result["messages"][-1].content)                                             @@13`,
  inputs: [
    { label: 'smooth run', args: { fail: false }, about: 'Two model calls, each logged by log_size and passed straight through retry.' },
    { label: 'API overloaded once', args: { fail: true }, about: 'The first request fails with a 529; retry catches it and tries again. The agent loop never notices.' },
  ],
  expect: (a) => ['model call with 1 messages', ...(a.fail ? [`attempt 1 failed: ${OVERLOAD}`] : []), 'model call with 3 messages', 'Rome: 24°C and sunny.'],
  run(t) {
    const a = t.args, nid = idMaker(), msgs = [Human('Weather in Rome?')];
    t.step(1, 'Middleware hooks into create_agent\'s loop at fixed points: before_model, after_model, wrap_model_call, wrap_tool_call, and more.');
    t.set('log_size', { $: 'AgentMiddleware', hook: 'before_model', name: 'log_size' }); t.step(2, 'A before_model hook runs before every model call. It may return a state update (for example trimmed messages) or None to change nothing.');
    t.set('retry', { $: 'AgentMiddleware', hook: 'wrap_model_call', name: 'retry' }); t.step(4, 'A wrap_model_call hook gets the request and a handler that performs the call. It decides if, when and how often to call it, and may change the request or the response.');
    t.set('get_weather', toolObj('get_weather', 'Get the current weather in a city.', { city: { title: 'City', type: 'string' } })); t.step(9, 'A tool.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'log_size.before_model', 'model', 'tools'], middleware: ['log_size', 'retry'] }); t.step(11, 'middleware=[...] in order: before hooks run first to last; wrappers nest, the first one outermost.');
    t.flow('code', 'model', 'invoke'); t.call('agent.invoke()'); t.set('state', { messages: msgs }); t.conv(msgs, "state['messages']"); t.step(12, 'The run starts.');
    const modelCall = (k, reply) => {
      t.flow('model', 'log', 'before_model(state)'); t.call('log_size(state, runtime)'); t.print(`model call with ${msgs.length} messages`); t.step(3, `before_model sees the state: ${msgs.length} message${msgs.length > 1 ? 's' : ''}. Returning None changes nothing.`); t.ret();
      t.flow('log', 'retry', 'wrap_model_call(request, handler)'); t.call('retry(request, handler)'); t.set('request', { $: 'ModelRequest', model: 'ChatAnthropic', messages: `[${msgs.length} messages]`, tools: ['get_weather'] });
      t.set('attempt', 1); t.step(5, 'The wrapper receives the request (model, messages, tools, system prompt) and the handler.');
      if (a.fail && k === 0) {
        t.flow('retry', 'llm', 'handler(request)'); t.step(6, 'handler(request) sends the request…');
        t.flow('llm', 'retry', '529 overloaded'); t.cond('handler raised an exception', true); t.step(7, '…and the API answers 529: overloaded, a temporary error. The exception reaches the wrapper, not the agent.');
        t.print(`attempt 1 failed: ${OVERLOAD}`); t.step(8, 'Logged; the for loop goes on to attempt 2. (ChatAnthropic also has its own max_retries; a wrapper is where you add policies of your own, such as a fallback model.)');
        t.set('attempt', 2); t.step(5, 'Attempt 2.');
      }
      ask(t, { line: 6, sent: msgs, reply, nTools: 1, from: 'retry', to: 'llm', name: null, req: 'handler(request): the actual model call.', res: 'Success: return handler(request) hands the ModelResponse back up.' });
      t.ret(); t.flow('retry', 'model', 'ModelResponse');
    };
    const c = call(nid(), 'get_weather', { city: 'Rome' }), r1 = AI('', [c]);
    modelCall(0, r1); msgs.push(r1); t.set('state', { messages: msgs }); t.conv(msgs, "state['messages']"); t.step(12, 'The reply asks for the tool.');
    t.flow('model', 'tools', 'get_weather("Rome")'); t.call('get_weather(city="Rome")'); t.set('city', 'Rome'); t.step(10, 'Tools are not affected by model middleware (wrap_tool_call would wrap them).'); t.ret();
    msgs.push(ToolMsg('24°C, sunny', 'get_weather', c.id)); t.set('state', { messages: msgs }); t.conv(msgs, "state['messages']"); t.flow('tools', 'model', 'ToolMessage'); t.step(12, 'Back to the model node.');
    const r2 = AI('Rome: 24°C and sunny.');
    modelCall(1, r2); msgs.push(r2); t.set('state', { messages: msgs }); t.conv(msgs, "state['messages']"); t.flow('model', '__end__'); t.step(12, 'The second call went through the same hooks. Answer: END.');
    t.ret(); t.set('result', { messages: msgs }); t.flow('__end__', 'code', 'final state');
    t.print('Rome: 24°C and sunny.'); t.step(13, a.fail ? 'The user got an answer despite the outage, and the agent code did not change. Ready-made middleware covers common needs: SummarizationMiddleware, HumanInTheLoopMiddleware, ModelCallLimitMiddleware, PIIMiddleware…' : 'Two logged calls. The same hooks implement summarisation, call limits, PII redaction, dynamic prompts and model fallbacks.');
  },
  doc: {
    intro: '<p>An agent in production needs logging, retries, limits, redaction. Patching the loop for each would be messy. <b>Middleware</b> plugs into <code>create_agent</code> at fixed points. <code>before_model</code> and <code>after_model</code> see and may update the state. <code>wrap_model_call</code> and <code>wrap_tool_call</code> surround each call and control whether and how it happens. Write them with decorators, list them in <code>middleware=[...]</code>, and the agent code stays the same.</p>',
    steps: ['<code>@before_model</code>: <code>(state, runtime) -> dict | None</code>.', '<code>@wrap_model_call</code>: <code>(request, handler) -> ModelResponse</code>; call <code>handler(request)</code> zero or more times.', '<code>create_agent(..., middleware=[a, b])</code>: before-hooks in order; wrappers nested, the first outermost.'],
    worked: 'First request: 529 overloaded → caught in retry → logged → attempt 2 succeeds. The agent sees one normal response.',
    pitfall: 'Retrying errors that will never succeed, such as an invalid request (400) or a bad API key (401): three attempts, three failures, three times the wait. Retry only temporary errors (429, 500, 529).',
    try: 'Run “API overloaded once” and look at the call stack at line 7: the exception is inside retry, the agent frame below it is untouched.',
  },
};

// ---------------------------------------------------------------------------------------------------
const usage = {
  id: 'usage-cost', name: 'Tokens and cost', chapter: CH,
  what: 'A callback handler sees every model call of a run and adds up the tokens; multiply by prices for the cost.',
  stage: agentGraphStage(['get_weather'], { extra: [box('cb', 10, 150, 'callback', 'UsageMetadata…', { w: 140, h: 40, kind: 'store' })] }),
  src: `
from langchain.agents import create_agent                                       @@1
from langchain_core.callbacks import UsageMetadataCallbackHandler
# get_weather: the @tool of the earlier topics

agent = create_agent("anthropic:${MODEL}", tools=[get_weather])            @@2
usage = UsageMetadataCallbackHandler()                                          @@3
result = agent.invoke({"messages": [{"role": "user", "content": "{{q}}"}]},     @@4
                      config={"callbacks": [usage]})
print(usage.usage_metadata)                                                     @@5
PRICE = {"input": 3.00, "output": 15.00}  # example $ per million tokens: check your provider   @@6
m = usage.usage_metadata["${MODEL}"]                                        @@7
cost = (m["input_tokens"] * PRICE["input"] + m["output_tokens"] * PRICE["output"]) / 1e6   @@8
print(f"{m['total_tokens']} tokens, about \${cost:.4f}")                        @@9`,
  inputs: [
    { label: 'with a tool', args: { q: 'Weather in Rome?', turns: [{ say: '', calls: [['get_weather', { city: 'Rome' }]] }, { say: 'Rome: 24°C and sunny.' }] }, about: 'Two model calls; the handler sums both.' },
    { label: 'no tool', args: { q: 'Say hi!', turns: [{ say: 'Hi there!' }] }, about: 'One call: even a greeting carries the tool schemas in its input tokens.' },
  ],
  expect: () => ['{…}', '… tokens, about $…'],
  run(t) {
    const a = t.args, tot = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
    t.step(1, 'Callbacks are LangChain\'s event system: handlers receive events (a model call starts, ends, streams a token, a tool runs) from every component of a run.');
    t.set('agent', { $: 'CompiledStateGraph', nodes: ['__start__', 'model', 'tools'] }); t.step(2, 'Any agent or chain.');
    t.set('usage', { $: 'UsageMetadataCallbackHandler', usage_metadata: {} }); t.step(3, 'A ready-made handler: at the end of every model call it adds the call\'s usage_metadata to a total per model.');
    agentRun(t, { line: 4, tools: { get_weather: { body: 4, fn: () => '24°C, sunny' } }, turns: a.turns, user: a.q, input: 'invoke(…, config={"callbacks": [usage]})',
      onReply: (ai) => { for (const k of Object.keys(tot)) tot[k] += ai.usage_metadata[k]; t.global('usage', { $: 'UsageMetadataCallbackHandler', usage_metadata: { [MODEL]: { ...tot } } }); },
      notes: { start: 'config={"callbacks": [usage]} hands the handler to the run; LangChain passes it down to every model call inside the agent, however deeply nested.', res0: 'When the call ends, on_llm_end fires: the handler adds this reply\'s tokens (watch usage in the globals).', res1: 'Second call, added to the same total.' } });
    t.print(py({ [MODEL]: tot })); t.step(5, 'Totals per model name: a run that uses two models gets two entries.');
    t.set('PRICE', { input: 3.0, output: 15.0 }); t.step(6, 'Prices per million tokens. These are example numbers: take the real ones from your provider\'s pricing page. Output tokens usually cost several times more than input.');
    t.set('m', tot); t.step(7, 'The totals for our model.');
    const cost = (tot.input_tokens * 3 + tot.output_tokens * 15) / 1e6; t.set('cost', cost); t.step(8, `${tot.input_tokens} × 3 + ${tot.output_tokens} × 15, divided by a million.`);
    t.print(`${tot.total_tokens} tokens, about $${cost.toFixed(4)}`); t.step(9, 'Fractions of a cent, but multiply by every user and every day. Most of the input is the tool schemas and the resent history: the usual targets of optimisation (fewer tools, trimming, prompt caching).');
  },
  doc: {
    intro: '<p>Every model call reports its <code>usage_metadata</code>: input, output and total tokens. An agent makes several calls per question, and an app runs many agents. To know what a run cost, attach a <b>callback handler</b> through the config. <code>UsageMetadataCallbackHandler</code> listens to every model call in the run, including those inside sub-agents, and keeps totals per model.</p>',
    steps: ['<code>usage = UsageMetadataCallbackHandler()</code>.', '<code>agent.invoke(input, config={"callbacks": [usage]})</code>.', '<code>usage.usage_metadata[model_name]</code> holds input, output and total tokens.', 'Multiply by your provider\'s current prices.'],
    worked: '“Weather in Rome?”: call 1 about 115 tokens in, call 2 about 140 in (it resends the history). The input dominates: the tool schema is in both calls.',
    pitfall: 'Estimating cost from the text you see. Most tokens are invisible: system prompt, tool schemas, the resent history. Measure them.',
    try: 'Watch <code>usage</code> in the globals: it changes at the exact step each model reply arrives.',
  },
};

// ---------------------------------------------------------------------------------------------------
const DATASET = [
  { q: 'How many vacation days do I get?', ref: '25 days per year', good: 'You get 25 paid vacation days per year.', bad: 'You get 25 paid vacation days per year.' },
  { q: 'Are Tuesdays office days?', ref: 'Yes, for every team', good: 'Yes, Tuesdays are office days for every team.', bad: 'Yes, Tuesdays are office days for every team.' },
  { q: 'What is the meal limit on business trips?', ref: '40 EUR per day', good: 'Meals are covered up to 40 EUR per day.', bad: 'Meals are covered up to 30 EUR per day.' },
];
const evals = {
  id: 'evaluation', name: 'Evaluating with an LLM judge', chapter: CH,
  what: 'Run the agent on a small dataset and let a judge model compare each answer with a reference.',
  stage: { actors: [box('code', 10, 56, 'Your Python code', 'the test loop', { w: 140, h: 56, kind: 'code' }), box('agent', 200, 10, 'agent', 'under test', { w: 140, h: 46, kind: 'agent' }), box('judge', 200, 100, 'judge', 'structured Grade', { w: 140, h: 46, kind: 'llm' })], links: [], caption: 'a regression test for prompts and models' },
  src: `
from pydantic import BaseModel, Field                                          @@1
from langchain.chat_models import init_chat_model
# agent: the handbook agent of "Retrieval as a tool"

class Grade(BaseModel):                                                        @@2
    correct: bool = Field(description="Does the answer agree with the reference?")
    reason: str = Field(description="One short sentence")

judge = init_chat_model("anthropic:${MODEL}", temperature=0).with_structured_output(Grade)   @@3
DATASET = [                                                                    @@4
    {"q": "How many vacation days do I get?", "ref": "25 days per year"},
    {"q": "Are Tuesdays office days?", "ref": "Yes, for every team"},
    {"q": "What is the meal limit on business trips?", "ref": "40 EUR per day"},
]
passed = 0                                                                     @@5
for ex in DATASET:                                                             @@6
    out = agent.invoke({"messages": [{"role": "user", "content": ex["q"]}]})   @@7
    answer = out["messages"][-1].content
    g = judge.invoke(f"Question: {ex['q']}\\nReference: {ex['ref']}\\nAnswer: {answer}")   @@8
    passed += g.correct                                                        @@9
    print("PASS" if g.correct else "FAIL", ex["q"], "-", g.reason)             @@10
print(f"{passed}/{len(DATASET)} passed")                                       @@11`,
  inputs: [
    { label: 'current agent', args: { v: 'good' }, about: 'All three answers agree with the references: 3/3.' },
    { label: 'after a bad change', args: { v: 'bad' }, about: 'Someone edited the prompt or swapped the model; one answer is now wrong, and the test catches it before users do.' },
  ],
  expect: (a) => [...DATASET.map((d) => `${a.v === 'good' || d.good === d.bad ? 'PASS' : 'FAIL'} ${d.q} - …`), `${a.v === 'good' ? 3 : 2}/3 passed`],
  run(t) {
    const a = t.args, nid = idMaker();
    t.step(1, 'An agent\'s behaviour changes whenever its prompt, tools or model change. Like any code, it needs tests; unlike most code, its outputs are worded differently each run.');
    t.set('Grade', { $: 'ModelMetaclass', correct: 'bool', reason: 'str' }); t.step(2, 'The judge returns a verdict and a reason: the reason makes failures easy to read.');
    t.set('judge', { $: 'RunnableSequence', model: MODEL, temperature: 0, output: 'Grade' }); t.step(3, 'Temperature 0 for a stable judge. A strong model judges best.');
    t.set('DATASET', DATASET.map(({ q, ref }) => ({ q, ref }))); t.step(4, 'A small dataset: questions with reference answers written by a person. Start with ten real questions; grow it with every bug you find.');
    let passed = 0; t.set('passed', 0); t.step(5, 'The score.');
    DATASET.forEach((d, i) => {
      const ans = a.v === 'good' ? d.good : d.bad, ok = ans === d.good;
      t.set('ex', { q: d.q, ref: d.ref }); t.step(6, `Example ${i + 1} of ${DATASET.length}.`);
      t.flow('code', 'agent', `invoke("${d.q}")`); t.step(7, 'Run the agent exactly as users would (its own model calls and searches are hidden here).');
      t.flow('agent', 'code', `"${ans}"`); t.set('answer', ans); t.step(7, `The agent says: "${ans}"`);
      const g = { correct: ok, reason: ok ? `States ${d.ref}, matching the reference.` : `Says 30 EUR; the reference is ${d.ref}.` };
      ask(t, { line: 8, sent: [Human(`Question: ${d.q}\nReference: ${d.ref}\nAnswer: ${ans}`)], reply: AI('', [call(nid(), 'Grade', g)]), nTools: 1, from: 'code', to: 'judge', name: 'g', structured: { $: 'Grade', ...g }, req: 'The judge compares meaning, not wording: "25 paid vacation days" matches "25 days per year". A string comparison would fail it.', res: ok ? 'correct=True.' : 'correct=False, with the reason.' });
      passed += ok ? 1 : 0; t.set('passed', passed); t.step(9, 'True counts as 1, False as 0.');
      t.print(`${ok ? 'PASS' : 'FAIL'} ${d.q} - ${g.reason}`); t.step(10, ok ? 'Pass.' : 'A regression, with a readable reason.');
    });
    t.print(`${passed}/${DATASET.length} passed`); t.step(11, passed === 3 ? 'Run this on every change, in CI. LangSmith adds datasets, experiment comparison and traces on top of the same idea.' : 'One failure. The fix is in the prompt or the retrieval; the test will tell you when it is back to 3/3.');
  },
  doc: {
    intro: '<p>You cannot test an agent with <code>assert answer == "..."</code>: the wording changes from run to run. You can test the <b>meaning</b>. Keep a dataset of questions with reference answers, run the agent on each, and let a <b>judge</b> model with structured output decide whether the answer agrees with the reference. The pass rate becomes a number to track across prompt, tool and model changes.</p>',
    steps: ['Write a dataset: question + reference, from real usage.', 'A judge: a strong model, temperature 0, structured <code>Grade(correct, reason)</code>.', 'Loop: agent → answer → judge → count.', 'Run it on every change.'],
    worked: '3 questions. After a bad edit the meal limit comes out as “30 EUR”: judge says correct=False, “Says 30 EUR; the reference is 40 EUR per day.” Score 2/3.',
    pitfall: 'Judging without a reference (“is this answer good?”). The judge will often approve a fluent but wrong answer. Give it the facts to compare against.',
    try: 'Switch to “after a bad change” and watch the third example fail, with its reason.',
  },
};

export default [middleware, usage, evals];
