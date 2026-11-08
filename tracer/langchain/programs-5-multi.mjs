// 5 · Multi-agent patterns: a supervisor calling sub-agents as tools, plan-and-execute, and reflection
// (a writer and a critic in a loop with a cap).
import { MODEL, SMALL, Human, System, AI, ToolMsg, chat, toolObj, idMaker, call, ask, graphStage, box } from './lib.mjs';

const CH = '5 · Multi-agent patterns';

// ---------------------------------------------------------------------------------------------------
const DATA = {
  jwst: {
    q: 'Write a short paragraph about the James Webb Space Telescope.', topic: 'James Webb Space Telescope', query: 'James Webb Space Telescope facts',
    hits: 'Launched 25 Dec 2021 · 6.5 m gold-coated mirror · orbits the Sun near L2, 1.5 million km from Earth · observes in infrared',
    notes: '- Launched on 25 December 2021.\n- 6.5 m segmented, gold-coated mirror.\n- Observes in infrared from near L2, 1.5 million km away.',
    para: 'Launched on Christmas Day 2021, the James Webb Space Telescope watches the universe in infrared through a 6.5-metre gold-coated mirror, from a spot 1.5 million km from Earth.',
  },
  octopus: {
    q: 'Write a short paragraph about octopuses.', topic: 'octopuses', query: 'octopus biology facts',
    hits: 'Three hearts · blue, copper-based blood · about two thirds of neurons are in the arms · can change colour in a fraction of a second',
    notes: '- Three hearts and blue, copper-based blood.\n- Most of their neurons are in their arms.\n- Change colour in a fraction of a second.',
    para: 'Octopuses have three hearts and blue blood, and most of their neurons live in their arms, which is partly why they can change colour in a fraction of a second.',
  },
};
const supervisor = {
  id: 'supervisor', name: 'Supervisor and sub-agents', chapter: CH,
  what: 'A supervisor agent calls other agents through tools; each sub-agent has its own prompt, tools and context.',
  stage: { actors: [box('code', 10, 76, 'Your Python code', 'supervisor.invoke()', { w: 130, h: 56, kind: 'code' }), box('sup', 168, 10, 'supervisor', 'create_agent', { w: 140, h: 46, kind: 'agent' }), box('res', 168, 86, 'researcher', 'create_agent', { w: 140, h: 46, kind: 'agent' }), box('wri', 168, 162, 'writer', 'create_agent', { w: 140, h: 46, kind: 'agent' }), box('llm', 340, 40, 'Chat model', 'Claude API', { w: 120, kind: 'llm' }), box('web', 340, 120, 'web_search', 'tool', { w: 120, h: 40, kind: 'tool' })],
    links: [{ from: 'sup', to: 'res', label: 'research()', dashed: true }, { from: 'sup', to: 'wri', label: '', bend: -40, dashed: true }, { from: 'res', to: 'web' }], caption: 'agents as tools' },
  src: `
from langchain.agents import create_agent                                        @@1
from langchain.tools import tool

@tool                                                                            @@2
def web_search(query: str) -> str:
    """Search the web; returns short snippets."""
    return search_api(query)          # any search provider                      @@3

researcher = create_agent("anthropic:${MODEL}", tools=[web_search],          @@4
    system_prompt="Research the topic with web_search. Reply with 3 short factual notes.")
writer = create_agent("anthropic:${SMALL}", tools=[],                        @@5
    system_prompt="Turn notes into one friendly paragraph.")

@tool                                                                            @@6
def research(topic: str) -> str:
    """Ask the research agent for facts about a topic."""
    r = researcher.invoke({"messages": [{"role": "user", "content": topic}]})    @@7
    return r["messages"][-1].content                                             @@8

@tool                                                                            @@9
def write(notes: str) -> str:
    """Ask the writing agent to turn notes into a paragraph."""
    r = writer.invoke({"messages": [{"role": "user", "content": notes}]})        @@10
    return r["messages"][-1].content                                             @@11

supervisor = create_agent("anthropic:${MODEL}", tools=[research, write],     @@12
    system_prompt="You coordinate a researcher and a writer: research first, then write. Return the paragraph.")
result = supervisor.invoke({"messages": [{"role": "user", "content": "{{q}}"}]})   @@13
print(result["messages"][-1].content)                                            @@14`,
  inputs: [
    { label: 'a telescope', args: { q: DATA.jwst.q, k: 'jwst' }, about: 'Supervisor → researcher (who searches) → supervisor → writer → supervisor.' },
    { label: 'octopuses', args: { q: DATA.octopus.q, k: 'octopus' }, about: 'The same team on another subject. Each agent only ever sees its own short conversation.' },
  ],
  expect: (a) => [DATA[a.k].para],
  run(t) {
    const a = t.args, D = DATA[a.k], nid = idMaker(), SUP = 'You coordinate a researcher and a writer: research first, then write. Return the paragraph.';
    t.step(1, 'Three agents, one program. The trick: an agent can be called from inside a tool.');
    t.set('web_search', toolObj('web_search', 'Search the web; returns short snippets.', { query: { title: 'Query', type: 'string' } })); t.step(2, 'The only "real" tool, used by the researcher.');
    t.set('researcher', { $: 'CompiledStateGraph', tools: ['web_search'], system_prompt: 'Research the topic…' }); t.step(4, 'A specialist: its own prompt and its own tools.');
    t.set('writer', { $: 'CompiledStateGraph', tools: [], model: SMALL }); t.step(5, 'Another specialist, on a cheaper model: writing a paragraph from notes needs no tools and no large model.');
    t.set('research', toolObj('research', 'Ask the research agent for facts about a topic.', { topic: { title: 'Topic', type: 'string' } }));
    t.step(6, 'Wrap the researcher as a tool: call its invoke, return only its final message. To the supervisor it looks like any other tool.');
    t.set('write', toolObj('write', 'Ask the writing agent to turn notes into a paragraph.', { notes: { title: 'Notes', type: 'string' } })); t.step(9, 'Same for the writer.');
    t.set('supervisor', { $: 'CompiledStateGraph', tools: ['research', 'write'] }); t.step(12, 'The supervisor: an agent whose tools are other agents.');
    const sm = [Human(a.q)];
    t.flow('code', 'sup', 'invoke'); t.call('supervisor.invoke()'); t.set('state', { messages: sm }); t.conv(sm, "supervisor · state['messages']"); t.step(13, 'The request goes to the supervisor only.');
    const c1 = call(nid(), 'research', { topic: D.topic });
    ask(t, { line: 13, sent: [System(SUP), ...sm], reply: AI('', [c1]), nTools: 2, from: 'sup', to: 'llm', name: null, req: 'The supervisor\'s model sees its prompt, the request and two tools: research, write.', res: `It delegates: research(topic="${D.topic}").` });
    sm.push(AI('', [c1])); t.set('state', { messages: sm }); t.conv(sm, "supervisor · state['messages']");
    t.flow('sup', 'res', `research("${D.topic}")`); t.call(`research(topic="${D.topic}")`); t.set('topic', D.topic);
    t.step(7, 'The research tool runs: it starts a SECOND agent. Look at the call stack: supervisor → research tool → researcher.');
    const rm = [Human(D.topic)]; t.call('researcher.invoke()'); t.set('state', { messages: rm }); t.conv(rm, "researcher · its own state['messages']");
    t.step(7, `A fresh conversation with one message, "${D.topic}". The researcher never sees the user's request or the supervisor's reasoning: a clean, small context.`);
    const c2 = call(nid(), 'web_search', { query: D.query });
    ask(t, { line: 7, sent: [System('Research the topic with web_search. Reply with 3 short factual notes.'), ...rm], reply: AI('', [c2]), nTools: 1, from: 'res', to: 'llm', name: null, req: 'The researcher\'s own model call.', res: `It searches: web_search("${D.query}").` });
    rm.push(AI('', [c2])); t.conv(rm, "researcher · its own state['messages']");
    t.flow('res', 'web', `web_search("${D.query}")`); t.call(`web_search(query="${D.query}")`); t.set('query', D.query); t.step(3, 'Three levels deep in the call stack now.'); t.ret();
    rm.push(ToolMsg(D.hits, 'web_search', c2.id)); t.set('state', { messages: rm }); t.conv(rm, "researcher · its own state['messages']"); t.flow('web', 'res', 'snippets'); t.step(7, 'The snippets go into the researcher\'s context.');
    ask(t, { line: 7, sent: [System('…'), ...rm], reply: AI(D.notes), nTools: 1, from: 'res', to: 'llm', name: null, req: 'The researcher reads the snippets.', res: 'Three notes, as its prompt asked.' });
    rm.push(AI(D.notes)); t.set('state', { messages: rm }); t.conv(rm, "researcher · its own state['messages']"); t.step(7, 'The researcher is done: 4 messages in its own state.');
    t.ret(); t.set('r', { messages: rm }); t.step(8, 'Back in the research tool: keep only the last message. The search snippets and intermediate steps stay inside the researcher.');
    t.ret(); sm.push(ToolMsg(D.notes, 'research', c1.id)); t.set('state', { messages: sm }); t.conv(sm, "supervisor · state['messages']"); t.flow('res', 'sup', 'notes (a ToolMessage)');
    t.step(13, 'The supervisor receives the notes as an ordinary ToolMessage.');
    const c3 = call(nid(), 'write', { notes: D.notes });
    ask(t, { line: 13, sent: [System(SUP), ...sm], reply: AI('', [c3]), nTools: 2, from: 'sup', to: 'llm', name: null, req: 'Supervisor, second turn.', res: 'Now: write(notes=…).' });
    sm.push(AI('', [c3])); t.conv(sm, "supervisor · state['messages']");
    t.flow('sup', 'wri', 'write(notes)'); t.call('write(notes=…)'); t.call('writer.invoke()'); const wm = [Human(D.notes)]; t.set('state', { messages: wm }); t.conv(wm, "writer · its own state['messages']");
    t.step(10, 'The writer gets only the notes.');
    ask(t, { line: 10, sent: [System('Turn notes into one friendly paragraph.'), ...wm], reply: AI(D.para, [], SMALL), from: 'wri', to: 'llm', name: null, req: `The writer's model (${SMALL}).`, res: 'The paragraph.' });
    t.ret(); t.ret(); sm.push(ToolMsg(D.para, 'write', c3.id)); t.set('state', { messages: sm }); t.conv(sm, "supervisor · state['messages']"); t.flow('wri', 'sup', 'paragraph'); t.step(11, 'Returned through the write tool.');
    ask(t, { line: 13, sent: [System(SUP), ...sm], reply: AI(D.para), nTools: 2, from: 'sup', to: 'llm', name: null, req: 'Supervisor, third turn.', res: 'It returns the paragraph, as instructed. Done.' });
    sm.push(AI(D.para)); t.ret(); t.set('result', { messages: sm }); t.flow('sup', 'code', 'final state');
    t.print(D.para); t.step(14, '7 model calls across 3 agents. The supervisor\'s context holds 6 short messages; the raw search results never entered it. That isolation is the main reason to split work across agents.');
  },
  doc: {
    intro: '<p>One agent with twenty tools and a long prompt gets confused. Several <b>specialised agents</b>, each with a few tools and a focused prompt, work better. The simplest way to combine them: wrap each sub-agent in a tool that calls <code>invoke</code> and returns the final message. A <b>supervisor</b> agent then delegates through ordinary tool calls. Each agent keeps its own context, so the supervisor sees results, not the work behind them.</p>',
    steps: ['Build each specialist with <code>create_agent</code>.', 'Wrap each in a <code>@tool</code> whose docstring says what it is good at.', 'Give those tools to a supervisor agent.', 'Return only what the caller needs (here the last message) to keep contexts small.'],
    worked: 'Supervisor → research("octopuses") → researcher → web_search → notes → supervisor → write(notes) → writer → paragraph → supervisor → answer. 7 model calls; the supervisor\'s context stays at 6 short messages.',
    pitfall: 'Passing the whole sub-agent transcript back as the tool result. The supervisor\'s context fills with snippets and steps it does not need, which is exactly what splitting was meant to avoid.',
    try: 'Watch the conversation title change: supervisor, researcher, writer. Three separate message lists, and the call stack shows who called whom.',
  },
};

// ---------------------------------------------------------------------------------------------------
const PLANS = {
  oslo: { goal: 'Is a 3-night trip to Oslo possible on 900 EUR?', plan: ['Find the average hotel price per night in Oslo', 'Find the average daily food cost in Oslo', 'Compute the 3-night total and compare with 900 EUR'],
    exec: [['web_search', { query: 'average hotel price per night Oslo' }, 'Mid-range hotels in Oslo: about 160 EUR per night.', 'About 160 EUR per night.'], ['web_search', { query: 'average daily food cost Oslo' }, 'Eating out in Oslo: about 60 EUR per day.', 'About 60 EUR per day.'], ['calculator', { expression: '3*160 + 3*60' }, '660', '660 EUR, under the 900 EUR budget.']],
    answer: 'Yes: hotel and food come to about 660 EUR (3 × 160 + 3 × 60), leaving about 240 EUR for travel and extras.' },
  tokyo: { goal: 'Can I fly Rome to Tokyo and back for under 700 EUR?', plan: ['Find typical round-trip fares from Rome to Tokyo', 'Compare the cheapest typical fare with 700 EUR'],
    exec: [['web_search', { query: 'round trip fare Rome Tokyo' }, 'Rome–Tokyo round trips: usually 750–1,100 EUR.', 'Usually 750 to 1,100 EUR.'], [null, null, null, 'No: even the cheapest typical fare, 750 EUR, is above 700 EUR.']],
    answer: 'Unlikely: typical round trips cost 750–1,100 EUR, above your 700 EUR budget. Look for sales or flexible dates.' },
};
const planExec = {
  id: 'plan-execute', name: 'Plan and execute', chapter: CH,
  what: 'One call writes a plan; an executor agent carries out each step; a final call answers from the results.',
  stage: graphStage([['__start__', 1, 0, 'START', '', 'term'], ['plan', 1, 1, 'plan', 'structured output'], ['execute', 1, 2, 'execute', 'one step per run'], ['answer', 1, 3, 'answer'], ['__end__', 1, 4, 'END', '', 'term'], ['code', 0, 2, 'Your Python code', 'graph.invoke()', 'code'], ['llm', 2, 1, 'Chat model', 'Claude API', 'llm'], ['tools', 2, 3, 'tools', 'web_search, calculator', 'tool']],
    [['__start__', 'plan'], ['plan', 'execute'], ['execute', 'answer', 'all done', 0, true], ['answer', '__end__']], { caption: 'execute loops while steps remain' }),
  src: `
import operator                                                                  @@1
from typing import Annotated, TypedDict
from pydantic import BaseModel, Field
from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END
# web_search, calculator: @tool functions

class Plan(BaseModel):                                                           @@2
    steps: list[str] = Field(description="2 to 4 short, concrete steps")

class State(TypedDict):                                                          @@3
    goal: str
    plan: list[str]
    done: Annotated[list[str], operator.add]
    answer: str

model = init_chat_model("anthropic:${MODEL}")                                @@4
planner = model.with_structured_output(Plan)
executor = create_agent(model, tools=[web_search, calculator])                   @@5

def plan(state: State) -> dict:                                                  @@6
    return {"plan": planner.invoke(f"Plan how to answer: {state['goal']}").steps}   @@7

def execute(state: State) -> dict:                                               @@8
    step = state["plan"][len(state["done"])]                                     @@9
    task = f"Goal: {state['goal']}\\nDone: {state['done']}\\nNow do: {step}"
    r = executor.invoke({"messages": [{"role": "user", "content": task}]})       @@10
    return {"done": [f"{step} → {r['messages'][-1].content}"]}                    @@11

def next_step(state: State) -> str:                                              @@12
    return "execute" if len(state["done"]) < len(state["plan"]) else "answer"    @@13

def answer(state: State) -> dict:                                                @@14
    results = "\\n".join(state["done"])
    return {"answer": model.invoke(f"Goal: {state['goal']}\\n{results}\\nAnswer briefly.").content}   @@15

builder = StateGraph(State)                                                      @@16
builder.add_node("plan", plan)
builder.add_node("execute", execute)
builder.add_node("answer", answer)
builder.add_edge(START, "plan")
builder.add_edge("plan", "execute")
builder.add_conditional_edges("execute", next_step, ["execute", "answer"])       @@17
builder.add_edge("answer", END)
graph = builder.compile()                                                        @@18
print(graph.invoke({"goal": "{{goal}}"})["answer"])                              @@19`,
  inputs: [
    { label: 'a budget check', args: { goal: PLANS.oslo.goal, k: 'oslo' }, about: 'Three planned steps: two searches and a calculation.' },
    { label: 'a short plan', args: { goal: PLANS.tokyo.goal, k: 'tokyo' }, about: 'Two steps; the second needs no tool at all.' },
  ],
  expect: (a) => [PLANS[a.k].answer],
  run(t) {
    const a = t.args, P = PLANS[a.k], nid = idMaker();
    t.step(1, 'Plan-and-execute separates thinking ahead from doing: a plan is written once, then followed step by step.');
    t.set('Plan', { $: 'ModelMetaclass', steps: 'list[str]' }); t.step(2, 'The plan is structured output: a list of steps the program can iterate over.');
    t.set('State', { $: 'TypedDict', goal: 'str', plan: 'list[str]', done: 'Annotated[list[str], operator.add]', answer: 'str' }); t.step(3, 'done grows by one result per executed step.');
    t.set('planner', { $: 'RunnableSequence', output: 'Plan' }); t.set('executor', { $: 'CompiledStateGraph', tools: ['web_search', 'calculator'] }); t.step(5, 'The executor is a small agent with tools; the planner and the final answer are plain calls.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'plan', 'execute', 'answer'] }); t.step(18, 'plan → execute ⟲ → answer.');
    t.flow('code', '__start__', 'invoke({"goal": …})'); t.call('graph.invoke()'); let st = { goal: a.goal, done: [] }; t.set('state', st); t.step(19, 'The goal enters the graph.');
    t.flow('__start__', 'plan'); t.call('plan(state)');
    ask(t, { line: 7, sent: [Human(`Plan how to answer: ${a.goal}`)], reply: AI('', [call(nid(), 'Plan', { steps: P.plan })]), nTools: 1, from: 'plan', to: 'llm', name: null, req: 'One call to plan, with the Plan schema forced.', res: `${P.plan.length} steps.` });
    t.ret(); st = { ...st, plan: P.plan }; t.set('state', st); t.at('plan'); t.step(7, 'The plan is now data in the state: inspectable, loggable, even editable by a person before execution.');
    P.exec.forEach(([tool, args, raw, res], i) => {
      if (i === 0) t.flow('plan', 'execute'); else t.at('execute'); t.call('execute(state)');
      t.set('step', P.plan[i]); t.step(9, `len(done) = ${i}, so step ${i + 1}: "${P.plan[i]}".`);
      const task = `Goal: ${a.goal}\nDone: ${JSON.stringify(st.done)}\nNow do: ${P.plan[i]}`;
      t.call('executor.invoke()'); const em = [Human(task)]; t.conv(em, `executor · step ${i + 1}`);
      if (tool) {
        const c = call(nid(), tool, args);
        ask(t, { line: 10, sent: em, reply: AI('', [c]), nTools: 2, from: 'execute', to: 'llm', name: null, req: 'The executor gets ONE step, plus the goal and what is done so far.', res: `It calls ${tool}(${JSON.stringify(Object.values(args)[0])}).` });
        em.push(AI('', [c])); t.flow('execute', 'tools', `${tool}(…)`); em.push(ToolMsg(raw, tool, c.id)); t.conv(em, `executor · step ${i + 1}`); t.step(10, `${tool} → "${raw}"`);
        ask(t, { line: 10, sent: em, reply: AI(res), nTools: 2, from: 'execute', to: 'llm', name: null, req: 'The executor reads the result.', res: `"${res}"` });
      } else ask(t, { line: 10, sent: em, reply: AI(res), nTools: 2, from: 'execute', to: 'llm', name: null, req: 'This step needs no tool: the earlier results are in the task text.', res: `"${res}"` });
      t.ret(); t.ret();
      st = { ...st, done: [...st.done, `${P.plan[i]} → ${res}`] }; t.set('state', st); t.at('execute'); t.step(11, `done has ${st.done.length} of ${P.plan.length} results.`);
      t.call('next_step(state)'); t.cond(`len(done) < len(plan)  →  ${st.done.length} < ${P.plan.length}`, st.done.length < P.plan.length); t.step(13, st.done.length < P.plan.length ? 'Steps remain: back to execute.' : 'All steps done: on to answer.'); t.ret();
    });
    t.flow('execute', 'answer', 'next_step → "answer"'); t.call('answer(state)');
    ask(t, { line: 15, sent: [Human(`Goal: ${a.goal}\n${st.done.join('\n')}\nAnswer briefly.`)], reply: AI(P.answer), from: 'answer', to: 'llm', name: null, req: 'The final call sees only the goal and the step results, not every tool message.', res: 'The answer.' });
    t.ret(); st = { ...st, answer: P.answer }; t.set('state', st); t.flow('answer', '__end__'); t.step(19, 'END.');
    t.ret(); t.flow('__end__', 'code', '["answer"]'); t.print(P.answer); t.step(19, 'Plans make long tasks predictable and visible. A refinement, "replan", adds a node that may change the remaining steps after each result.');
  },
  doc: {
    intro: '<p>For a task with several stages, a single agent loop can wander. <b>Plan-and-execute</b> writes the plan first, as structured output. An <b>executor</b> then handles one step at a time, with tools, seeing only what that step needs, and the results accumulate in the state. A final call composes the answer. The plan is ordinary data, so you can show it to a person, store it or test it.</p>',
    steps: ['<code>planner = model.with_structured_output(Plan)</code>.', 'An <code>execute</code> node runs the next step with an executor agent and appends the result.', 'A conditional edge loops on <code>execute</code> while steps remain.', 'An <code>answer</code> node summarises.'],
    worked: '900 EUR for 3 nights in Oslo? Plan: hotel price, food cost, total. Execute: 160 EUR/night, 60 EUR/day, 3·160 + 3·60 = 660. Answer: yes, with about 240 EUR to spare.',
    pitfall: 'A plan that cannot adapt. If step 1 shows the goal is impossible, a fixed plan still runs steps 2 and 3. Add a replan node, or let execute mark the goal as done early.',
    try: 'Watch <code>state["done"]</code> grow one entry per loop, and the condition at line 13 decide when to stop.',
  },
};

// ---------------------------------------------------------------------------------------------------
const ROUNDS = {
  slogan: { task: 'A slogan for a bike-sharing app in Paris, under 6 words, naming the city.', r: [['Ride more, worry less!', 'It does not name the city.'], ['Pedal Paris, your way!', 'OK']] },
  rhyme: { task: 'A one-line poem that rhymes "orange" with "door hinge".', r: [['An orange sat on a door.', 'No rhyme with "door hinge".'], ['The orange door hinge sang.', 'Both words appear, but they do not rhyme.'], ['I ate an orange, then fixed a door hinge.', 'The rhyme is still missing.']] },
};
const reflection = {
  id: 'reflection', name: 'Reflection: write, critique, revise', chapter: CH,
  what: 'A critic reviews the draft and the writer revises, in a loop that stops when the critic approves or after 3 rounds.',
  stage: graphStage([['__start__', 1, 0, 'START', '', 'term'], ['write', 1, 1, 'write', 'writer model'], ['critique', 1, 2, 'critique', 'critic model'], ['__end__', 1, 3, 'END', '', 'term'], ['code', 0, 1.5, 'Your Python code', 'graph.invoke()', 'code'], ['llm', 2, 1, 'Chat model', 'Claude API', 'llm']],
    [['__start__', 'write'], ['write', 'critique'], ['critique', 'write', 'revise', 40, true], ['critique', '__end__', 'OK or 3 rounds', 0, true]]),
  src: `
from typing import TypedDict                                                   @@1
from pydantic import BaseModel, Field
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END

class Review(BaseModel):                                                       @@2
    ok: bool = Field(description="True if the draft fully meets the task")
    feedback: str = Field(description="What to fix, if anything")

class State(TypedDict):                                                        @@3
    task: str
    draft: str
    feedback: str
    rounds: int

writer = init_chat_model("anthropic:${SMALL}")                             @@4
critic = init_chat_model("anthropic:${MODEL}").with_structured_output(Review)

def write(state: State) -> dict:                                               @@5
    prompt = f"Task: {state['task']}"
    if state.get("draft"):
        prompt += f"\\nRevise: {state['draft']}\\nFeedback: {state['feedback']}"
    return {"draft": writer.invoke(prompt).content, "rounds": state.get("rounds", 0) + 1}   @@6

def critique(state: State) -> dict:                                            @@7
    r = critic.invoke(f"Task: {state['task']}\\nDraft: {state['draft']}")       @@8
    return {"feedback": "OK" if r.ok else r.feedback}                          @@9

def again(state: State) -> str:                                                @@10
    return END if state["feedback"] == "OK" or state["rounds"] >= 3 else "write"   @@11

builder = StateGraph(State)                                                    @@12
builder.add_node("write", write)
builder.add_node("critique", critique)
builder.add_edge(START, "write")
builder.add_edge("write", "critique")
builder.add_conditional_edges("critique", again, ["write", END])               @@13
graph = builder.compile()                                                      @@14
out = graph.invoke({"task": "{{task}}"})                                       @@15
print(out["rounds"], "round(s)")                                               @@16
print(out["draft"])                                                            @@17`,
  inputs: [
    { label: 'approved in round 2', args: { task: ROUNDS.slogan.task, k: 'slogan' }, about: 'The first draft misses a requirement; the critic says which; the second draft passes.' },
    { label: 'stopped by the cap', args: { task: ROUNDS.rhyme.task, k: 'rhyme' }, about: 'The critic never approves; the loop stops after 3 rounds with the last draft.' },
  ],
  expect: (a) => [`${ROUNDS[a.k].r.length} round(s)`, ROUNDS[a.k].r.at(-1)[0]],
  run(t) {
    const a = t.args, R = ROUNDS[a.k], nid = idMaker();
    t.step(1, 'Reflection: a second model checks the first one\'s work, and the feedback goes back into a revision.');
    t.set('Review', { $: 'ModelMetaclass', ok: 'bool', feedback: 'str' }); t.step(2, 'The critic answers with structure: a verdict the graph can branch on, and feedback the writer can use.');
    t.set('State', { $: 'TypedDict', task: 'str', draft: 'str', feedback: 'str', rounds: 'int' }); t.step(3, 'rounds counts revisions: the loop needs a limit.');
    t.set('writer', chat(SMALL)); t.set('critic', { $: 'RunnableSequence', model: MODEL, output: 'Review' }); t.step(4, 'A cheap writer and a stronger critic: judging is often easier than writing, and worth the better model.');
    t.set('graph', { $: 'CompiledStateGraph', nodes: ['__start__', 'write', 'critique'] }); t.step(14, 'write → critique → (write again | END).');
    t.flow('code', '__start__', 'invoke({"task": …})'); t.call('graph.invoke()'); let st = { task: a.task }; t.set('state', st); t.step(15, 'The task.');
    R.r.forEach(([draft, fb], i) => {
      t.flow(i === 0 ? '__start__' : 'critique', 'write', i === 0 ? '' : 'again → "write"'); t.call('write(state)');
      const prompt = i === 0 ? `Task: ${a.task}` : `Task: ${a.task}\nRevise: ${st.draft}\nFeedback: ${st.feedback}`;
      ask(t, { line: 6, sent: [Human(prompt)], reply: AI(draft, [], SMALL), from: 'write', to: 'llm', name: null, req: i === 0 ? 'First draft: just the task.' : 'A revision: the task, the previous draft and the critic\'s feedback.', res: `Draft ${i + 1}: "${draft}"` });
      t.ret(); st = { ...st, draft, rounds: i + 1 }; t.set('state', st); t.at('write'); t.step(6, `rounds = ${i + 1}.`);
      t.flow('write', 'critique'); t.call('critique(state)');
      const ok = fb === 'OK';
      ask(t, { line: 8, sent: [Human(`Task: ${a.task}\nDraft: ${draft}`)], reply: AI('', [call(nid(), 'Review', { ok, feedback: ok ? '' : fb })]), nTools: 1, from: 'critique', to: 'llm', name: null, req: 'The critic sees the task and the draft, nothing else: an independent check.', res: ok ? 'Review(ok=True): approved.' : `Review(ok=False, feedback="${fb}")` });
      t.ret(); st = { ...st, feedback: fb }; t.set('state', st); t.at('critique'); t.step(9, ok ? 'feedback = "OK".' : 'The feedback goes into the state for the next revision.');
      t.call('again(state)'); const stop = ok || i + 1 >= 3;
      t.cond(`feedback == "OK" or rounds >= 3  →  ${ok ? 'OK' : `"${fb.slice(0, 18)}…"`}, ${i + 1}`, stop);
      t.step(11, stop ? (ok ? 'Approved: END.' : 'Not approved, but 3 rounds are done: END anyway. Without this cap the loop could run (and bill) forever.') : 'Not approved and rounds remain: write again.'); t.ret();
    });
    t.flow('critique', '__end__'); t.ret(); t.set('out', st);
    t.print(`${R.r.length} round(s)`); t.step(16, `${R.r.length * 2} model calls.`);
    t.print(R.r.at(-1)[0]); t.step(17, R.r.at(-1)[1] === 'OK' ? 'The approved draft.' : 'The last draft, not approved. A real app would flag it for a person, or return the best-scored draft.');
  },
  doc: {
    intro: '<p>Models often do better when they get to fix their own work. In <b>reflection</b>, a writer drafts and a critic checks the draft against the task, returning a verdict and feedback. A conditional edge sends the draft back for revision until the critic approves. A <b>round limit</b> guarantees the loop ends.</p>',
    steps: ['A critic with structured output: <code>Review(ok: bool, feedback: str)</code>.', 'write → critique; a conditional edge back to write or to END.', 'Count rounds in the state and stop at a cap.'],
    worked: '“Ride more, worry less!” → “It does not name the city.” → “Pedal Paris, your way!” → OK. 2 rounds, 4 calls.',
    pitfall: 'A loop with no cap. Some tasks the critic will never approve; without <code>rounds >= 3</code> the graph only stops at LangGraph\'s recursion limit, with an error, after many paid calls.',
    try: 'Run “stopped by the cap” and watch the condition at line 11: true only because of the round count.',
  },
};

export default [supervisor, planExec, reflection];
