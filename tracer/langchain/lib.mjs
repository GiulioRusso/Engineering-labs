// Shared pieces of the LangChain programs: message and model objects as a debugger shows them (Python
// classes as { $: 'Class', ...fields }), the two steps of a model call (request, reply), the two steps of a
// tool run, and the stages (the actors drawn above the conversation).
export const MODEL = 'claude-sonnet-5-5';
export const SMALL = 'claude-haiku-5-5';

export const Human = (content) => ({ $: 'HumanMessage', content });
export const System = (content) => ({ $: 'SystemMessage', content });
export const ToolMsg = (content, name, id) => ({ $: 'ToolMessage', content: String(content), name, tool_call_id: id });
export const user = (content) => ({ role: 'user', content });
export const chat = (model = MODEL, extra = {}) => ({ $: 'ChatAnthropic', model, max_tokens: 1024, ...extra });
export const toolObj = (name, description, args) => ({ $: 'StructuredTool', name, description, args });
export const Doc = (page_content, metadata = {}) => ({ $: 'Document', page_content, metadata });

// tool-call ids, deterministic per run
export function idMaker() {
  const tails = ['HzB6', 'Q7kd', 'Vf3m', 'cX9p', 'Ra2T', 'm8Lw', 'Yt5e', 'Kp1s', 'Nd4u', 'Gw7j', 'Ex3b', 'Sz6q'];
  let n = 0; return () => `toolu_01${tails[n++ % tails.length]}`;
}
// a tool call as LangChain parses it: { name, args, id, type }
export const call = (id, name, args) => ({ name, args, id, type: 'tool_call' });
const textOf = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((b) => b.text || '').join(''));
const roughTokens = (s) => Math.max(1, Math.round(String(s).length / 3.8));
export const tokensOf = (msgs, nTools = 0) => 8 + nTools * 96 + msgs.reduce((a, m) => a + 6 + roughTokens(typeof m === 'string' ? m : textOf(m) + JSON.stringify(m.tool_calls || [])), 0);

// an AIMessage as ChatAnthropic returns it: text and tool_use blocks in content, the parsed tool_calls list
export function AI(text, calls = [], model = MODEL) {
  return {
    $: 'AIMessage',
    content: calls.length ? [...(text ? [{ type: 'text', text }] : []), ...calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.args }))] : text,
    tool_calls: calls,
    response_metadata: { model, stop_reason: calls.length ? 'tool_use' : 'end_turn' },
    usage_metadata: null,
  };
}
export const describe = (ai) => (ai.tool_calls.length ? `AIMessage · ${ai.tool_calls.length} tool call${ai.tool_calls.length > 1 ? 's' : ''} · "tool_use"` : 'AIMessage · text · "end_turn"');

// A model call in two steps: the request leaves (what is sent), the reply arrives (stored in `name`).
// sent: the messages the model receives; nTools: tool schemas attached; reply: an AI(...) message.
export function ask(t, { line, sent, reply, nTools = 0, from = 'code', to = 'llm', name = 'ai', req, res, reqLabel, resLabel, structured, onReply }) {
  const n = sent.length, tin = tokensOf(sent, nTools), tout = Math.max(8, roughTokens(textOf(reply) + JSON.stringify(reply.tool_calls || [])) + 4);
  reply.usage_metadata = { input_tokens: tin, output_tokens: tout, total_tokens: tin + tout };
  t.flow(from, to, reqLabel || `request · ${n} message${n === 1 ? '' : 's'}${nTools ? ` + ${nTools} tool${nTools === 1 ? '' : 's'}` : ''}`);
  t.step(line, req);
  const value = structured ?? reply;
  if (name) t.set(name, value);
  if (onReply) onReply(reply);
  t.flow(to, from, resLabel || describe(reply));
  t.step(line, res);
  return reply;
}

// A tool run in two steps: inside the function (its own frame), then the ToolMessage back in the caller.
export function runTool(t, { line, body, c, result, frame = c.args, from = 'code', to = `tool:${c.name}`, inside, back, name = 'tool_msg', wrap = true }) {
  t.flow(from, to, `${c.name}(${Object.values(c.args).map((v) => JSON.stringify(v)).join(', ')})`);
  t.call(`${c.name}(${Object.entries(frame).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')})`);
  for (const [k, v] of Object.entries(frame)) t.set(k, v);
  t.step(body, inside);
  t.ret();
  const msg = wrap ? ToolMsg(result, c.name, c.id) : result;
  if (name) t.set(name, msg);
  t.flow(to, from, wrap ? `ToolMessage · "${String(result).slice(0, 28)}${String(result).length > 28 ? '…' : ''}"` : `return ${JSON.stringify(result).slice(0, 30)}`);
  t.step(line, back);
  return msg;
}

// ---- stages: actors at hand-placed positions (x, y = top left), static links between them ----
export const box = (id, x, y, title, sub = '', o = {}) => ({ id, x, y, w: o.w || 150, h: o.h || (sub ? 50 : 34), title, sub, kind: o.kind || 'node' });
// your code on the left, the model top right, one box per tool below it
export function agentStage(tools = [], o = {}) {
  const H = Math.max(110, 70 + tools.length * 40);
  return {
    actors: [box('code', 10, H / 2 - 30, o.code || 'Your Python code', o.codeSub ?? 'the program', { h: 60, kind: 'code' }), box('llm', 260, 10, 'Chat model', o.llmSub || 'Claude API (remote)', { kind: 'llm' }),
      ...tools.map((n, i) => box(`tool:${n}`, 260, 72 + i * 40, `tool: ${n}`, '', { kind: 'tool' })), ...(o.extra || [])],
    links: o.links || [], caption: tools.length ? 'tools run in your process' : '',
  };
}
// a LangGraph: START / END pills and nodes on a grid (col, row), edges as [from, to, label?, bend?]
export function graphStage(nodes, edges, o = {}) {
  const W = o.w || 128, GX = o.gx || 158, GY = o.gy || 66;
  return {
    actors: nodes.map(([id, c, r, title, sub, kind]) => box(id, 10 + c * GX, 10 + r * GY, title, sub || '', { w: kind === 'term' ? 86 : W, h: kind === 'term' ? 30 : sub ? 46 : 34, kind: kind || 'node' })).map((b) => (b.kind === 'term' ? { ...b, x: b.x + (W - 86) / 2 } : b)),
    links: edges.map(([from, to, label, bend, dashed]) => ({ from, to, label: label || '', bend: bend || 0, dashed: !!dashed })), caption: o.caption || '',
  };
}

// Python repr of a value (for print)
export function py(v) {
  if (v === null || v === undefined) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === 'string') return v.includes("'") && !v.includes('"') ? `"${v}"` : `'${v.replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
  if (Array.isArray(v)) return `[${v.map(py).join(', ')}]`;
  if (v.$) return `${v.$}(${Object.entries(v).filter(([k]) => k !== '$').map(([k, x]) => `${k}=${py(x)}`).join(', ')})`;
  return `{${Object.entries(v).map(([k, x]) => `${py(k)}: ${py(x)}`).join(', ')}}`;
}
// str() of a pydantic model: fields separated by spaces
export const pydStr = (o) => Object.entries(o).filter(([k]) => k !== '$').map(([k, x]) => `${k}=${py(x)}`).join(' ');

// ---- create_agent: the compiled graph START → model ⇄ tools → END, with your code outside ----
export function agentGraphStage(toolNames, o = {}) {
  const x = o.x || 0;
  return {
    actors: [
      box('code', 10, 66, o.code || 'Your Python code', o.codeSub ?? 'agent.invoke(...)', { w: 140, h: 56, kind: 'code' }),
      box('__start__', x + 205, 10, 'START', '', { w: 86, h: 28, kind: 'term' }),
      box('model', x + 185, 70, 'model', 'node', { w: 126, h: 46, kind: 'node' }),
      box('__end__', x + 205, 150, 'END', '', { w: 86, h: 28, kind: 'term' }),
      box('llm', x + 365, 10, 'Chat model', o.llmSub || 'Claude API (remote)', { w: 150, kind: 'llm' }),
      ...(toolNames.length ? [box('tools', x + 365, 112, 'tools', 'node', { w: 150, h: 46, kind: 'node' })] : []),
      ...(o.extra || []),
    ],
    links: [{ from: '__start__', to: 'model' }, { from: 'model', to: '__end__' }, ...(toolNames.length ? [{ from: 'model', to: 'tools', bend: 16 }, { from: 'tools', to: 'model', bend: 16 }] : []), ...(o.links || [])],
    caption: toolNames.length ? `tools: ${toolNames.join(', ')}` : o.caption || '',
  };
}

// agent.invoke(...) replayed node by node. tools: { name: { body: line, fn: (args) => result } };
// turns: scripted replies, each { say, calls: [[name, args], ...] }. Any note can be overridden by key:
// start, req0, res0, in0:<tool>, back0:<tool>, loop0, req1, ..., end, structured.
// structured: { name, parse: (args) => value } for response_format=ToolStrategy(Schema).
export function agentRun(t, o) {
  const { line, tools = {}, turns, user: u, sys, nid = idMaker(), notes = {}, before = [], frame = 'agent.invoke()', resultVar = 'result', structured, input } = o;
  const N = (k, d) => (k in notes ? notes[k] : d);
  const msgs = [...before, Human(u)], nT = Object.keys(tools).length + (structured ? 1 : 0), st = () => (o.extraState ? { messages: msgs, ...o.extraState } : { messages: msgs });
  t.flow('code', '__start__', input || 'invoke({"messages": [user]})');
  t.call(frame); t.set('state', st()); t.conv(msgs, "state['messages']");
  t.step(line, N('start', `invoke starts the compiled graph at START. The input dict becomes the graph state; the {"role": "user", ...} dict is converted into a HumanMessage by the messages reducer.${before.length ? ' The earlier messages of this thread were loaded first.' : ''}`));
  let ai, sr = null;
  for (let k = 0; k < turns.length; k++) {
    const turn = turns[k], calls = (turn.calls || []).map(([n, a]) => call(nid(), n, a)), sent = sys ? [System(sys), ...msgs] : [...msgs];
    t.at('model');
    ai = ask(t, { line, sent, reply: AI(turn.say || '', calls), nTools: nT, from: 'model', to: 'llm', name: null, onReply: o.onReply,
      req: N(`req${k}`, `The model node calls the chat model with ${sys ? 'the system prompt plus ' : ''}state["messages"] (${msgs.length} message${msgs.length > 1 ? 's' : ''}) and ${nT} tool schema${nT === 1 ? '' : 's'}.`),
      res: N(`res${k}`, calls.length ? `The reply asks for ${calls.map((c) => `${c.name}(${Object.values(c.args).map((v) => JSON.stringify(v)).join(', ')})`).join(' and ')}. It is appended to the state; the edge after the model node sees tool_calls and routes to the tools node.` : 'A reply with no tool calls: it is appended to the state and the edge after the model node routes to END.') });
    msgs.push(ai); t.set('state', st()); t.conv(msgs, "state['messages']");
    if (!calls.length) break;
    if (structured && calls[0].name === structured.name) {
      sr = structured.parse(calls[0].args);
      msgs.push(ToolMsg(`Returning structured response: ${pydStr(sr)}`, structured.name, calls[0].id)); o.extraState = { ...(o.extraState || {}), structured_response: sr }; t.set('state', st()); t.conv(msgs, "state['messages']");
      t.at('model'); t.step(line, N('structured', `The model called the hidden ${structured.name} tool: that is its final answer. The agent validates the arguments into a ${structured.name} object, stores it as structured_response, adds a ToolMessage to close the call, and ends.`));
      break;
    }
    calls.forEach((c, j) => {
      const T = tools[c.name], r = T.fn(c.args);
      if (j === 0) t.flow('model', 'tools', `${calls.length} tool call${calls.length > 1 ? 's' : ''}`); else t.at('tools');
      t.call(`${c.name}(${Object.entries(c.args).map(([a, v]) => `${a}=${JSON.stringify(v)}`).join(', ')})`); for (const [a, v] of Object.entries(c.args)) t.set(a, v);
      if (T.hop) t.flow(...T.hop(c.args)); if (T.effect) T.effect(c.args, t);
      t.step(T.body, N(`in${k}:${c.name}`, `The tools node runs ${c.name} with the arguments the model chose. A new frame on the call stack: ordinary Python in your process; the model is not involved.`));
      t.ret();
      msgs.push(ToolMsg(r, c.name, c.id)); t.set('state', st()); t.conv(msgs, "state['messages']"); t.at('tools');
      t.step(line, N(`back${k}:${c.name}`, `The return value "${String(r).slice(0, 60)}" becomes a ToolMessage with tool_call_id ${c.id}, appended to the state.`));
    });
    t.flow('tools', 'model', `${calls.length} ToolMessage${calls.length > 1 ? 's' : ''}`);
    t.step(line, N(`loop${k}`, 'The tools node is done. Its fixed edge leads back to the model node, which will now see the results.'));
  }
  t.flow('model', '__end__', 'no tool calls');
  t.step(line, N('end', `END: the graph stops and invoke returns the final state, a dict with ${msgs.length} messages${sr ? ' and structured_response' : ''}.`));
  t.ret(); const res = st();
  if (resultVar) t.set(resultVar, res);
  t.flow('__end__', 'code', 'final state');
  return { msgs, ai, result: res, sr };
}
