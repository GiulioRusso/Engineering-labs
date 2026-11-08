// 1 · Foundations: chat models and messages, prompt templates and chains, runnables, structured output,
// tools, and the tool-calling loop written by hand.
import { MODEL, SMALL, Human, System, ToolMsg, AI, chat, toolObj, idMaker, call, ask, agentStage, box, py, pydStr, tokensOf } from './lib.mjs';

const CH = '1 · Foundations';

// ---------------------------------------------------------------------------------------------------
const messages = {
  id: 'chat-messages', name: 'Chat models and messages', chapter: CH,
  what: 'A model call is a list of messages in, one AIMessage out; the model remembers nothing you do not resend.',
  stage: agentStage([]),
  src: `
from langchain.chat_models import init_chat_model             @@1
from langchain.messages import SystemMessage, HumanMessage

model = init_chat_model("anthropic:${MODEL}", temperature=0)  @@2

messages = [                                                  @@3
    SystemMessage("{{system}}"),
    HumanMessage("{{q}}"),
]
reply = model.invoke(messages)                                @@4
print(reply.content)                                          @@5
print(reply.usage_metadata)                                   @@6

messages.append(reply)                                        @@7
messages.append(HumanMessage("{{q2}}"))                       @@8
reply = model.invoke(messages)                                @@9
print(reply.content)                                          @@10`,
  inputs: [
    { label: 'concise assistant', args: { system: 'You are a concise assistant.', q: 'What is the capital of Australia?', q2: 'And how many people live there?', a1: 'Canberra.', a2: 'About 470,000 people.' }, about: 'Two questions; the second ("there") only makes sense because the first exchange is resent with it.' },
    { label: 'a persona', args: { system: 'You are a pirate. Answer in one short sentence.', q: 'What is the capital of Australia?', q2: 'And how many people live there?', a1: "Arr, 'tis Canberra, matey!", a2: 'Some 470,000 souls, arr!' }, about: 'Same questions, different system message: the system message sets behaviour for the whole conversation.' },
    { label: 'format by prompt', args: { system: 'Reply only with JSON like {"answer": ...}.', q: 'What is the capital of Australia?', q2: 'And how many people live there?', a1: '{"answer": "Canberra"}', a2: '{"answer": "about 470,000"}' }, about: 'A system message can ask for a format. It usually works, but nothing checks it: see Structured output for a guarantee.' },
  ],
  expect: (a) => [a.a1, '{…}', a.a2],
  run(t) {
    const a = t.args;
    t.step(1, 'init_chat_model builds a chat model for any provider from a "provider:model" string. The message classes are the vocabulary of every conversation: SystemMessage (instructions), HumanMessage (the user), AIMessage (the model), ToolMessage (tool results).');
    t.set('model', chat(MODEL, { temperature: 0 }));
    t.step(2, `A ChatAnthropic object: only configuration (model name, temperature 0 for the most repeatable answers, max_tokens). It needs the langchain-anthropic package and ANTHROPIC_API_KEY in the environment. Nothing is sent yet.`);
    const msgs = [System(a.system), Human(a.q)];
    t.set('messages', msgs);
    t.step(3, 'A conversation is a plain Python list of message objects. The SystemMessage sets the rules; the HumanMessage is the question. Open each item: a message is mostly its content plus a type.');
    let r = ask(t, { line: 4, sent: msgs, reply: AI(a.a1), name: 'reply',
      req: 'invoke converts the list to the provider format (Anthropic takes the system text apart from the user/assistant turns) and sends one HTTPS request. Your program waits for the answer.',
      res: 'The answer is an AIMessage. content is the text; response_metadata says why it stopped ("end_turn": finished normally, as opposed to "max_tokens"); usage_metadata counts the tokens you pay for.' });
    t.print(r.content); t.step(5, 'content holds the text of the reply.');
    t.print(py(r.usage_metadata)); t.step(6, `Tokens: ${r.usage_metadata.input_tokens} in, ${r.usage_metadata.output_tokens} out. The input count includes the system message: it is resent, and paid for, on every call.`);
    msgs.push(r); t.set('messages', msgs);
    t.step(7, 'To continue the conversation, put the reply into the list. The model has no memory between calls: the list IS the memory.');
    msgs.push(Human(a.q2)); t.set('messages', msgs);
    t.step(8, `The follow-up says "there". It only has a meaning together with the previous turns, which is why they are all in the list.`);
    r = ask(t, { line: 9, sent: msgs, reply: AI(a.a2), name: 'reply',
      req: `The whole list goes again: ${msgs.length} messages. Each turn costs more input tokens than the last; long chats are trimmed or summarised (see Memory).`,
      res: 'The model resolved "there" from the history you resent.' });
    t.print(r.content); t.step(10, `Two calls, ${tokensOf([System(a.system), Human(a.q)]) + tokensOf(msgs)} input tokens in total, though the user typed two short lines.`);
  },
  doc: {
    intro: '<p>A chat model is a function from a <b>list of messages</b> to <b>one new message</b>. It keeps no state between calls: to hold a conversation, your program keeps the list and sends all of it every time. LangChain gives every provider the same message classes and the same <code>invoke</code>, so switching from one model to another is one string.</p>',
    steps: ['Build the model: <code>init_chat_model("provider:model")</code>.', 'Build the list: a <code>SystemMessage</code> for the rules, then <code>HumanMessage</code>s and <code>AIMessage</code>s in order.', '<code>model.invoke(messages)</code> returns an <code>AIMessage</code>: <code>.content</code>, <code>.response_metadata</code>, <code>.usage_metadata</code>.', 'Append the reply and the next question, invoke again.'],
    worked: 'With a 7-token system message, a first call of about 25 input tokens and a second of about 45: the second carries the first question and answer again. After 20 turns, each call carries all 40 previous messages.',
    pitfall: 'Expecting the model to remember an earlier <code>invoke</code>. Two separate calls with one message each are two strangers: “And how many people live there?” alone has no answer.',
    try: 'Switch to “a persona”: the same code and questions, only the system message changed. Then watch usage_metadata grow between the two calls.',
  },
};

// ---------------------------------------------------------------------------------------------------
const PROMPT_SYS = 'You translate {source} into {target}. Reply with the translation only.';
const prompts = {
  id: 'prompt-chains', name: 'Prompt templates and chains', chapter: CH,
  what: 'A template fills variables into messages; prompt | model | parser pipes one step into the next.',
  stage: { actors: [box('code', 10, 50, 'Your Python code', 'chain.invoke(...)', { w: 140, h: 56, kind: 'code' }), box('prompt', 190, 10, 'prompt', 'ChatPromptTemplate', { w: 140, h: 46 }), box('llm', 190, 70, 'model', 'Claude API (remote)', { w: 140, h: 46, kind: 'llm' }), box('parser', 190, 130, 'parser', 'StrOutputParser', { w: 140, h: 46 })],
    links: [{ from: 'prompt', to: 'llm' }, { from: 'llm', to: 'parser' }], caption: 'prompt | model | parser' },
  src: `
from langchain.chat_models import init_chat_model                    @@1
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

prompt = ChatPromptTemplate.from_messages([                          @@2
    ("system", "You translate {source} into {target}. Reply with the translation only."),
    ("human", "{text}"),
])
model = init_chat_model("anthropic:${SMALL}")                    @@3
chain = prompt | model | StrOutputParser()                           @@4

inputs = {"source": "English", "target": "{{target}}", "text": "{{text}}"}   @@5
value = prompt.invoke(inputs)                                        @@6
print(value.to_messages())                                           @@7
answer = chain.invoke(inputs)                                        @@8
print(answer)                                                        @@9`,
  inputs: [
    { label: 'into Italian', args: { target: 'Italian', text: 'Good morning, how are you?', out: 'Buongiorno, come stai?' }, about: 'One template, filled with Italian.' },
    { label: 'into French', args: { target: 'French', text: 'The agent is thinking.', out: "L'agent réfléchit." }, about: 'The same chain object, other variables: templates make prompts reusable.' },
    { label: 'into Japanese', args: { target: 'Japanese', text: 'Thank you very much!', out: 'どうもありがとうございます！' }, about: 'Nothing in the code changes with the language; only the dict does.' },
  ],
  expect: (a) => ['[…]', a.out],
  run(t) {
    const a = t.args, sys = PROMPT_SYS.replace('{source}', 'English').replace('{target}', a.target);
    t.step(1, 'ChatPromptTemplate builds messages from text with {placeholders}; StrOutputParser turns an AIMessage into a plain string.');
    const tpl = { $: 'ChatPromptTemplate', input_variables: ['source', 'target', 'text'], messages: [{ $: 'SystemMessagePromptTemplate', template: PROMPT_SYS }, { $: 'HumanMessagePromptTemplate', template: '{text}' }] };
    t.set('prompt', tpl);
    t.step(2, 'A template, not a message: two message templates and the three variables LangChain found in them (input_variables). Each (role, text) pair becomes a message template.');
    t.set('model', chat(SMALL)); t.step(3, `A small, fast model is enough for translation: ${SMALL}.`);
    const seq = { $: 'RunnableSequence', first: 'ChatPromptTemplate', middle: ['ChatAnthropic'], last: 'StrOutputParser' };
    t.set('chain', seq);
    t.step(4, 'The | operator (LCEL, the LangChain Expression Language) chains runnables: the output of each becomes the input of the next. Every piece, the prompt, the model, the parser, is a Runnable with the same invoke / stream / batch methods, and so is the chain.');
    const inputs = { source: 'English', target: a.target, text: a.text };
    t.set('inputs', inputs); t.step(5, 'One dict with a value for every input variable.');
    const value = { $: 'ChatPromptValue', messages: [System(sys), Human(a.text)] };
    t.flow('code', 'prompt', 'prompt.invoke(inputs)'); t.set('value', value);
    t.conv(value.messages, 'value.messages · what the template produced');
    t.step(6, 'Invoking the template alone fills in the placeholders and returns a ChatPromptValue: real messages, ready for a model. No model is called.');
    t.print(`[SystemMessage(content='${sys}', additional_kwargs={}, response_metadata={}), HumanMessage(content='${a.text}', additional_kwargs={}, response_metadata={})]`);
    t.step(7, 'to_messages() shows the two messages. additional_kwargs and response_metadata are empty: they matter only for messages that come back from a model.');
    t.call('chain.invoke(inputs)');
    t.flow('code', 'prompt', 'inputs dict'); t.set('step_input', inputs);
    t.step(8, 'Now the whole chain. A RunnableSequence calls its steps in order; the stack shows it running. Step 1, the prompt: dict → ChatPromptValue.');
    const reply = AI(a.out, [], SMALL);
    ask(t, { line: 8, sent: value.messages, reply, from: 'prompt', to: 'llm', name: 'step_output', reqLabel: 'ChatPromptValue (2 messages)',
      req: 'Step 2, the model: the ChatPromptValue goes to Claude as two messages.', res: 'Out comes an AIMessage, the input of the last step.' });
    t.flow('llm', 'parser', 'AIMessage'); t.set('step_output', a.out);
    t.step(8, 'Step 3, StrOutputParser: AIMessage → its text, a plain str. Downstream code (or the next chain) gets a string, not a message object.');
    t.ret(); t.set('answer', a.out); t.flow('parser', 'code', `"${a.out}"`);
    t.step(8, 'The chain returns the output of its last step.');
    t.print(a.out); t.step(9, 'The translation, as a string.');
  },
  doc: {
    intro: '<p>Hard-coding prompts with f-strings works until you have ten of them. A <b>prompt template</b> keeps the text with named placeholders and fills them from a dict. Templates, models and parsers are all <b>Runnables</b>, objects with the same <code>invoke</code>, <code>stream</code> and <code>batch</code>. The <code>|</code> operator joins them into a chain that is itself a Runnable.</p>',
    steps: ['<code>ChatPromptTemplate.from_messages([("system", ...), ("human", "{text}")])</code>.', '<code>prompt | model | StrOutputParser()</code> builds a <code>RunnableSequence</code>.', '<code>chain.invoke(dict)</code>: dict → messages → AIMessage → str.'],
    worked: '<code>{"source": "English", "target": "Italian", "text": "Good morning, how are you?"}</code> → system “You translate English into Italian…”, human “Good morning…” → “Buongiorno, come stai?”.',
    pitfall: 'A literal brace in a template, such as a JSON example: <code>{"answer": 1}</code> is read as a placeholder. Write it as <code>{{"answer": 1}}</code>.',
    try: 'Step through line 8 and watch the call stack: the chain is one call, but its three steps run one after the other, each output feeding the next.',
  },
};

// ---------------------------------------------------------------------------------------------------
const runnables = {
  id: 'runnables', name: 'Runnables: parallel and lambda', chapter: CH,
  what: 'Run several chains on the same input at once, mix in plain Python functions, merge the results in a dict.',
  stage: { actors: [box('code', 10, 66, 'Your Python code', 'analyse.invoke()', { w: 130, h: 56, kind: 'code' }), box('title', 168, 10, 'title', 'prompt | model | parse', { w: 140, h: 46 }), box('tags', 168, 70, 'tags', 'prompt | model | parse', { w: 140, h: 46 }), box('words', 168, 130, 'words', 'RunnableLambda', { w: 140, h: 46 }), box('llm', 345, 40, 'Chat model', 'Claude API', { w: 110, kind: 'llm' })],
    links: [], caption: 'RunnableParallel: three branches, one input' },
  src: `
from langchain.chat_models import init_chat_model                       @@1
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableLambda, RunnableParallel

model = init_chat_model("anthropic:${SMALL}")                       @@2
parse = StrOutputParser()
title = ChatPromptTemplate.from_template("A 4-word title for: {text}") | model | parse      @@3
tags = ChatPromptTemplate.from_template("3 comma-separated tags for: {text}") | model | parse  @@4
words = RunnableLambda(lambda d: len(d["text"].split()))                @@5

analyse = RunnableParallel(title=title, tags=tags, words=words)         @@6
result = analyse.invoke({"text": "{{text}}"})                           @@7
print(result)                                                           @@8`,
  inputs: [
    { label: 'a news line', args: { text: 'Engineers built an agent that books train tickets and explains every step it takes.', ti: 'Agent Books Train Tickets', tg: 'AI agents, travel, transparency' }, about: 'Two model calls and one Python function, run side by side.' },
    { label: 'a recipe', args: { text: 'Fry the onions slowly until golden, then add tomatoes and simmer for twenty minutes.', ti: 'Slow-Cooked Tomato Onion Sauce', tg: 'cooking, sauce, vegetarian' }, about: 'The same pipeline on another text.' },
  ],
  expect: (a) => [py({ title: a.ti, tags: a.tg, words: a.text.split(' ').length })],
  run(t) {
    const a = t.args, n = a.text.split(' ').length, nid = idMaker();
    t.step(1, 'RunnableLambda wraps any Python function as a Runnable; RunnableParallel runs several Runnables on the same input.');
    t.set('model', chat(SMALL)); t.set('parse', { $: 'StrOutputParser' }); t.step(2, 'One model and one parser, shared by both chains.');
    t.set('title', { $: 'RunnableSequence', first: 'PromptTemplate("A 4-word title for: {text}")', last: 'StrOutputParser' }); t.step(3, 'from_template makes a single human message template. Chain 1 asks for a title.');
    t.set('tags', { $: 'RunnableSequence', first: 'PromptTemplate("3 comma-separated tags for: {text}")', last: 'StrOutputParser' }); t.step(4, 'Chain 2 asks for tags: same model, other prompt.');
    t.set('words', { $: 'RunnableLambda', func: '<lambda>' }); t.step(5, 'No model at all: counting words is a job for Python. Wrapped in RunnableLambda, it can sit in a chain like any other step.');
    t.set('analyse', { $: 'RunnableParallel', steps__: { title: 'RunnableSequence', tags: 'RunnableSequence', words: 'RunnableLambda' } });
    t.step(6, 'RunnableParallel(title=..., tags=..., words=...): each keyword is a branch, and the result will be a dict with the same keys. (Inside a chain, a plain dict {"title": title, ...} means the same thing.)');
    t.call('analyse.invoke({"text": …})'); t.set('input', { text: a.text }); t.at('title', 'tags', 'words');
    t.step(7, 'invoke gives the same input dict to all three branches and starts them together, on a thread pool: the two model calls wait for the network at the same time instead of one after the other.');
    ask(t, { line: 7, sent: [Human(`A 4-word title for: ${a.text}`)], reply: AI(a.ti, [], SMALL), from: 'title', to: 'llm', name: 'title_out', req: 'Branch "title": its prompt filled, sent to the model.', res: 'Its reply, already parsed to a string by the branch\'s parser.', structured: a.ti });
    ask(t, { line: 7, sent: [Human(`3 comma-separated tags for: ${a.text}`)], reply: AI(a.tg, [], SMALL), from: 'tags', to: 'llm', name: 'tags_out', req: 'Branch "tags", in flight at the same time as "title" (shown one after the other here).', res: 'The tags arrive as one string; splitting it into a list would be one more RunnableLambda.', structured: a.tg });
    t.at('words'); t.set('words_out', n); t.step(7, `Branch "words": the lambda receives the dict and returns ${n}. Instant and free: not every step needs a model.`);
    t.ret(); const res = { title: a.ti, tags: a.tg, words: n }; t.set('result', res); t.flow('words', 'code', 'dict of 3 results');
    t.step(7, 'RunnableParallel waits for all branches and returns one dict, one key per branch.');
    t.print(py(res)); t.step(8, `Total time ≈ the slowest branch, not the sum. To run the whole thing on many texts, analyse.batch([...]) does the same in parallel over the inputs.`);
    void nid;
  },
  doc: {
    intro: '<p>Real pipelines branch. <code>RunnableParallel</code> feeds one input to several runnables at once and collects a dict; <code>RunnableLambda</code> lets plain Python take part. Because everything is a Runnable, the result composes again: <code>analyse | next_step</code> is fine.</p>',
    steps: ['Build each branch: a chain, or a function wrapped in <code>RunnableLambda</code>.', '<code>RunnableParallel(a=..., b=...)</code>, or a dict literal inside a chain.', '<code>invoke</code> runs the branches concurrently and returns <code>{"a": ..., "b": ...}</code>.', '<code>batch([...])</code> runs the whole runnable on many inputs in parallel.'],
    worked: 'Two model calls of about 0.6 s each and a lambda of a microsecond: in sequence about 1.2 s, in parallel about 0.6 s.',
    pitfall: 'Passing a branch the wrong shape: every branch gets the same input, here the dict <code>{"text": ...}</code>, so the lambda must read <code>d["text"]</code>, not take a string.',
    try: 'Step through line 7: three branches light up together; the dict appears only when the last one is done.',
  },
};

// ---------------------------------------------------------------------------------------------------
const structured = {
  id: 'structured-output', name: 'Structured output', chapter: CH,
  what: 'Ask for a Pydantic object instead of text: the schema becomes a forced tool call, the reply is validated.',
  stage: { actors: [box('code', 10, 40, 'Your Python code', 'extractor.invoke(...)', { w: 150, h: 56, kind: 'code' }), box('llm', 220, 10, 'Chat model', 'tool "Contact" forced', { w: 160, kind: 'llm' }), box('parser', 220, 80, 'parser', 'PydanticToolsParser', { w: 160, h: 46 })],
    links: [{ from: 'llm', to: 'parser' }] },
  src: `
from pydantic import BaseModel, Field                                @@1
from langchain.chat_models import init_chat_model

class Contact(BaseModel):                                            @@2
    """Contact details found in a text."""
    name: str = Field(description="Full name")
    email: str | None = Field(None, description="Email address, if any")
    company: str | None = Field(None, description="Company, if any")

model = init_chat_model("anthropic:${MODEL}")                    @@3
extractor = model.with_structured_output(Contact)                    @@4
contact = extractor.invoke("{{text}}")                               @@5
print(contact)                                                       @@6
print(contact.email)                                                 @@7`,
  inputs: [
    { label: 'everything present', args: { text: 'Hi, Ada Lovelace here (ada@engines.io) from Analytical Engines Ltd.', c: { name: 'Ada Lovelace', email: 'ada@engines.io', company: 'Analytical Engines Ltd' } }, about: 'All three fields are in the text.' },
    { label: 'missing fields', args: { text: 'Grace Hopper called about the compiler.', c: { name: 'Grace Hopper', email: null, company: null } }, about: 'Nothing to fill in: the optional fields become None instead of invented values.' },
  ],
  expect: (a) => [pydStr(a.c), a.c.email === null ? 'None' : a.c.email],
  run(t) {
    const a = t.args, nid = idMaker(), id = nid();
    t.step(1, 'Pydantic describes data with typed classes; LangChain turns such a class into a JSON schema for the model.');
    const schema = { $: 'ModelMetaclass', name: 'Contact', doc: 'Contact details found in a text.', fields: { name: 'str (required)', email: 'str | None = None', company: 'str | None = None' } };
    t.set('Contact', schema);
    t.step(2, 'The class is the contract. The docstring and each Field description are sent to the model: they are instructions. "str | None = None" means optional; without it the model would have to make something up.');
    t.set('model', chat()); t.step(3, 'An ordinary chat model.');
    t.set('extractor', { $: 'RunnableSequence', first: { $: 'RunnableBinding', bound: 'ChatAnthropic', kwargs: { tools: [{ name: 'Contact', description: 'Contact details found in a text.', input_schema: { type: 'object', properties: { name: { type: 'string', description: 'Full name' }, email: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null, description: 'Email address, if any' }, company: { anyOf: [{ type: 'string' }, { type: 'null' }], default: null, description: 'Company, if any' } }, required: ['name'] } }], tool_choice: { type: 'tool', name: 'Contact' } } }, last: { $: 'PydanticToolsParser', tools: ['Contact'], first_tool_only: true } });
    t.step(4, 'with_structured_output builds a two-step chain. Open first → kwargs: the class became a tool named Contact, and tool_choice forces the model to call it, so it cannot answer in prose. Then a parser turns the call\'s arguments back into a Contact.');
    const c = call(id, 'Contact', Object.fromEntries(Object.entries(a.c).filter(([, v]) => v !== null)));
    ask(t, { line: 5, sent: [Human(a.text)], reply: AI('', [c]), nTools: 1, name: 'raw', req: 'A plain string is accepted as input and wrapped in a HumanMessage. The request carries the Contact schema and the forced tool_choice.',
      res: `The model "calls" Contact with the fields it found${a.c.email ? '' : ', leaving out the ones it did not find'}. Nothing runs: the arguments ARE the answer.` });
    const obj = { $: 'Contact', ...a.c };
    t.flow('llm', 'parser', 'tool_calls[0].args'); t.set('contact', obj);
    t.step(5, `PydanticToolsParser validates the arguments with Contact(**args): types are checked, missing optional fields take their defaults${a.c.email ? '' : ' (None)'}. A wrong type would raise a ValidationError here, not later in your code.`);
    t.del('raw'); t.flow('parser', 'code', 'Contact(...)');
    t.print(pydStr(a.c)); t.step(6, 'A real Python object, not text to parse: str() of a Pydantic model lists its fields.');
    t.print(a.c.email === null ? 'None' : a.c.email); t.step(7, a.c.email ? 'Attribute access, autocompletion, type checking: the rest of your program works with typed data.' : 'None, not "" and not "unknown": your code can test `if contact.email is None`.');
  },
  doc: {
    intro: '<p>Free text is for people; programs need fields. <code>with_structured_output(Schema)</code> makes the model return an instance of a Pydantic class (or a TypedDict, or a JSON schema). With Claude, LangChain sends the schema as a tool and forces the model to call it. The model then has to answer in that shape, and the arguments are validated on the way back.</p>',
    steps: ['Describe the data: a Pydantic class whose docstring and field descriptions explain each field to the model.', 'Make optional what may be missing: <code>str | None = None</code>.', '<code>model.with_structured_output(Schema).invoke(text)</code> returns a <code>Schema</code> instance.'],
    worked: '“Grace Hopper called about the compiler.” → <code>Contact(name=\'Grace Hopper\', email=None, company=None)</code>.',
    pitfall: 'Making every field required. Asked for an email that is not in the text, the model will often invent a plausible one. Optional fields with a default let it say “not found”.',
    try: 'Open <code>extractor → first → kwargs → tools</code> at line 4: that JSON schema, built from your class, is all the model sees.',
  },
};

// ---------------------------------------------------------------------------------------------------
const WTEMP = { Rome: 24, Oslo: 9 };
const tools = {
  id: 'tools', name: 'Tools and their schemas', chapter: CH,
  what: 'The @tool decorator turns a typed, documented function into a name, a description and a JSON schema.',
  stage: agentStage(['get_weather'], { codeSub: 'get_weather.invoke(...)' }),
  src: `
from typing import Literal                                           @@1
from langchain.tools import tool

@tool(parse_docstring=True)                                          @@2
def get_weather(city: str, unit: Literal["celsius", "fahrenheit"] = "celsius") -> str:
    """Get the current weather for a city.

    Args:
        city: City name, e.g. "Rome".
        unit: Temperature unit.
    """
    temp = {"Rome": 24, "Oslo": 9}.get(city, 18)                      @@3
    if unit == "fahrenheit":                                         @@4
        temp = round(temp * 9 / 5 + 32)                              @@5
    return f"{city}: {temp}°{unit[0].upper()}, clear sky"            @@6

print(get_weather.name, "-", get_weather.description)                @@7
print(get_weather.args)                                              @@8
out = get_weather.invoke({{call}})                                   @@9
print(out)                                                           @@10`,
  inputs: [
    { label: 'defaults', args: { call: '{"city": "Rome"}', city: 'Rome', unit: null }, about: 'Only the required argument: unit takes its default.' },
    { label: 'both arguments', args: { call: '{"city": "Oslo", "unit": "fahrenheit"}', city: 'Oslo', unit: 'fahrenheit' }, about: 'The optional argument is given: the branch on line 4 runs.' },
    { label: 'invalid argument', args: { call: '{"city": "Rome", "unit": "kelvin"}', city: 'Rome', unit: 'kelvin' }, about: '"kelvin" is not one of the allowed values: the schema rejects it before your function runs.' },
  ],
  expect: (a) => {
    const head = ['get_weather - Get the current weather for a city.', '{…}'];
    if (a.unit === 'kelvin') return [...head, 'ValidationError: …'];
    const u = a.unit || 'celsius', T = WTEMP[a.city] ?? 18, v = u === 'fahrenheit' ? Math.round(T * 9 / 5 + 32) : T;
    return [...head, `${a.city}: ${v}°${u[0].toUpperCase()}, clear sky`];
  },
  run(t) {
    const a = t.args, ARGS = { city: { description: 'City name, e.g. "Rome".', title: 'City', type: 'string' }, unit: { default: 'celsius', description: 'Temperature unit.', enum: ['celsius', 'fahrenheit'], title: 'Unit', type: 'string' } };
    t.step(1, 'Literal["celsius", "fahrenheit"] is a type with exactly two allowed values; it becomes an enum in the schema.');
    t.set('get_weather', { ...toolObj('get_weather', 'Get the current weather for a city.', ARGS), return_direct: false });
    t.step(2, 'The decorator inspects the function: name → tool name; type hints → argument types; the default → an optional argument; with parse_docstring=True the first line becomes the description and each "Args:" line describes its argument. Your function is kept inside; the object you hold is a StructuredTool.');
    t.print('get_weather - Get the current weather for a city.'); t.step(7, 'The name and description are what a model reads to decide WHEN to call the tool. Name tools like functions you would understand without seeing the code.');
    t.print(py(ARGS)); t.step(8, '.args is the JSON schema of the arguments: types, the enum, the default, the descriptions. A model fills these in to call the tool.');
    const args = { city: a.city, ...(a.unit ? { unit: a.unit } : {}) };
    t.set('call_args', args);
    if (a.unit === 'kelvin') {
      t.cond('unit in ["celsius", "fahrenheit"]  →  "kelvin"', false); t.flow('code', 'tool:get_weather', 'invoke(dict)');
      t.step(9, 'invoke validates the dict against the schema first. "kelvin" is not in the enum, so a pydantic ValidationError is raised and your function never runs. Inside an agent, this error can be sent back to the model as a ToolMessage so it can correct itself.');
      t.print('ValidationError: 1 validation error for get_weather');
      t.step(9, "The full message: 1 validation error for get_weather · unit · Input should be 'celsius' or 'fahrenheit'. The program stops here.");
      return;
    }
    const unit = a.unit || 'celsius';
    t.flow('code', 'tool:get_weather', `invoke(${a.call})`);
    t.call(`get_weather(city=${JSON.stringify(a.city)}, unit=${JSON.stringify(unit)})`); t.set('city', a.city); t.set('unit', unit);
    t.step(9, `The dict passes validation${a.unit ? '' : '; the missing unit gets its default "celsius"'}. invoke calls your function with keyword arguments: a new frame.`);
    let temp = WTEMP[a.city] ?? 18; t.set('temp', temp); t.step(3, `Look up the temperature: ${temp}.`);
    if (t.cond(`unit == "fahrenheit"  →  "${unit}"`, unit === 'fahrenheit')) { t.step(4, 'The optional argument changes what the function does.'); temp = Math.round(temp * 9 / 5 + 32); t.set('temp', temp); t.step(5, `${WTEMP[a.city]} °C = ${temp} °F.`); } else t.step(4, 'Celsius: nothing to convert.');
    const out = `${a.city}: ${temp}°${unit[0].toUpperCase()}, clear sky`;
    t.set('return', out); t.step(6, 'Return a string. Tools usually return text (or something that turns into text), because it goes back to a model.');
    t.ret(); t.set('out', out); t.flow('tool:get_weather', 'code', `"${out}"`);
    t.step(9, 'Invoked with a plain dict, a tool returns the plain result. (Invoked with a whole tool call {name, args, id}, it would wrap it in a ToolMessage: see the next topic.)');
    t.print(out); t.step(10, 'A tool is an ordinary Python function with a machine-readable description. Calling it yourself is the best way to test it before giving it to a model.');
  },
  doc: {
    intro: '<p>A model cannot run code. It can only ask, by name, with arguments. A <b>tool</b> is a function together with what the model needs in order to ask for it: a <b>name</b>, a <b>description</b> and a <b>JSON schema</b> of the arguments. <code>@tool</code> builds all three from the function signature, type hints and docstring. The schema also checks the arguments before your function runs.</p>',
    steps: ['Type every argument; use <code>Literal[...]</code> for a fixed set of values and defaults for optional ones.', 'Write the docstring for the model: what the tool does, when to use it, what each argument means.', 'Inspect <code>tool.name</code>, <code>tool.description</code>, <code>tool.args</code>.', 'Test with <code>tool.invoke({...})</code> before an agent ever sees it.'],
    worked: '<code>{"city": "Oslo", "unit": "fahrenheit"}</code> → 9 °C → round(9 × 9/5 + 32) = 48 → “Oslo: 48°F, clear sky”.',
    pitfall: 'A vague docstring like “weather tool”. The model picks tools by their description. If two tools sound alike, or one says nothing about its arguments, it will guess.',
    try: 'Switch to “invalid argument”: validation stops the call before line 3. Your function never sees bad input.',
  },
};

// ---------------------------------------------------------------------------------------------------
const OPS = { multiply: { doc: 'Multiply two integers.', f: (x, y) => x * y, line: 3 }, add: { doc: 'Add two integers.', f: (x, y) => x + y, line: 5 } };
const loop = {
  id: 'tool-loop', name: 'The tool-calling loop', chapter: CH,
  what: 'A chat model asks for a tool, your code runs it and sends the result back, until the model answers.',
  stage: agentStage(['multiply', 'add'], { codeSub: 'the agent loop' }),
  src: `
from langchain.chat_models import init_chat_model          @@1
from langchain.messages import HumanMessage
from langchain.tools import tool

@tool                                                       @@2
def multiply(a: int, b: int) -> int:
    """Multiply two integers."""
    return a * b                                            @@3

@tool                                                       @@4
def add(a: int, b: int) -> int:
    """Add two integers."""
    return a + b                                            @@5

tools = {"multiply": multiply, "add": add}                  @@6
llm = init_chat_model("anthropic:${MODEL}")             @@7
llm_tools = llm.bind_tools(list(tools.values()))            @@8

messages = [HumanMessage("{{q}}")]                          @@9
ai = llm_tools.invoke(messages)                             @@10
messages.append(ai)                                         @@11

while ai.tool_calls:                                        @@12
    for call in ai.tool_calls:                              @@13
        tool_msg = tools[call["name"]].invoke(call)         @@14
        messages.append(tool_msg)                           @@15
    ai = llm_tools.invoke(messages)                         @@16
    messages.append(ai)                                     @@17

print(ai.content)                                           @@18`,
  inputs: [
    { label: 'one tool call', args: { q: 'What is 12 times 7?', turns: [{ say: "I'll multiply 12 by 7.", calls: [['multiply', 12, 7]] }, { say: '12 times 7 is 84.' }] }, about: 'The model asks for multiply(12, 7), reads “84” and answers. Two model calls, one tool run.' },
    { label: 'no tool needed', args: { q: 'Hi! What can you do?', turns: [{ say: 'Hi! I can multiply and add whole numbers for you. Just ask.' }] }, about: 'A greeting. The first reply has empty <code>tool_calls</code>, so the <code>while</code> body never runs. Having tools does not force the model to use them.' },
    { label: 'two rounds', args: { q: 'What is 12 times 7, plus 5?', turns: [{ say: 'First 12 × 7.', calls: [['multiply', 12, 7]] }, { say: 'Now add 5.', calls: [['add', 84, 5]] }, { say: '12 × 7 = 84, and 84 + 5 = 89.' }] }, about: 'The second call depends on the first result, so the model cannot ask for both at once. The <code>while</code> loop runs twice.' },
    { label: 'two calls at once', args: { q: 'What are 3 times 4 and 5 plus 6?', turns: [{ say: "I'll do both.", calls: [['multiply', 3, 4], ['add', 5, 6]] }, { say: '3 × 4 = 12 and 5 + 6 = 11.' }] }, about: 'Independent calls come in one reply. The <code>for</code> loop runs both before the model is asked again.' },
  ],
  expect: ({ turns }) => [turns.at(-1).say],
  run(t) {
    const { q } = t.args, turns = [...t.args.turns], nid = idMaker();
    t.step(1, 'Three imports. init_chat_model builds a chat model from a "provider:model" string; HumanMessage is the type for what the user says; tool turns a Python function into something a model can call.');
    const args = { a: { title: 'A', type: 'integer' }, b: { title: 'B', type: 'integer' } };
    t.set('multiply', toolObj('multiply', OPS.multiply.doc, args));
    t.step(2, 'The @tool decorator replaces the function with a StructuredTool: name, description (the docstring) and a schema from the type hints. The model never sees your Python code, only these.');
    t.set('add', toolObj('add', OPS.add.doc, args)); t.step(4, 'A second tool, built the same way.');
    t.set('tools', { multiply: toolObj('multiply', OPS.multiply.doc, args), add: toolObj('add', OPS.add.doc, args) });
    t.step(6, 'A dict from tool name to tool. The model will answer with a tool name as a string; this dict is how your code finds the function to run.');
    t.set('llm', chat()); t.step(7, `A ChatAnthropic object: configuration only, no request yet.`);
    const schema = { type: 'object', properties: { a: { type: 'integer' }, b: { type: 'integer' } }, required: ['a', 'b'] };
    t.set('llm_tools', { $: 'RunnableBinding', bound: chat(), kwargs: { tools: ['multiply', 'add'].map((n) => ({ name: n, description: OPS[n].doc, input_schema: schema })) } });
    t.step(8, 'bind_tools does not change llm. It returns a new runnable, a RunnableBinding: the same model plus extra arguments (kwargs) sent with every request. Open kwargs → tools: each tool in the Anthropic API format, name + description + input_schema.');
    const msgs = [Human(q)]; t.set('messages', msgs);
    t.step(9, 'The conversation starts with one HumanMessage. This list is the agent\'s whole memory.');
    let ai;
    const invoke = (line) => {
      const turn = turns.shift(), calls = (turn.calls || []).map(([n, x, y]) => call(nid(), n, { a: x, b: y }));
      ai = ask(t, { line, sent: msgs, reply: AI(turn.say, calls), nTools: 2,
        req: `invoke sends one HTTP request: the ${msgs.length} message${msgs.length > 1 ? 's' : ''} in the list and the two tool schemas. ${msgs.length > 1 ? 'The whole history goes again, tool results included: this is how the model "remembers".' : ''}`,
        res: calls.length ? `The model did not compute anything: it decided it needs ${calls.map((c) => `${c.name}(${c.args.a}, ${c.args.b})`).join(' and ')} and stopped with stop_reason "tool_use". tool_calls is LangChain's provider-neutral list of {name, args, id}, parsed from the tool_use blocks in content.` : 'Plain text and an empty tool_calls list: stop_reason "end_turn" means the model considers itself done.' });
    };
    invoke(10);
    msgs.push(ai); t.set('messages', msgs);
    t.step(11, 'Append the reply. The model must see its own tool request next time, or a tool result would answer a question nobody asked.');
    for (;;) {
      const go = t.cond(`ai.tool_calls  →  ${ai.tool_calls.length ? `[${ai.tool_calls.map((c) => c.name).join(', ')}]` : '[]'}`, ai.tool_calls.length > 0);
      t.step(12, go ? 'The whole agent loop: while the model keeps asking for tools, run them and ask again. A non-empty list is True.' : 'tool_calls is empty: the loop ends. The model decided to stop by not asking for a tool; your code only checks.');
      if (!go) break;
      for (const c of ai.tool_calls) {
        t.set('call', c);
        t.step(13, `One tool call is a dict: name "${c.name}", args ${JSON.stringify(c.args)}, and an id the result must quote back.${ai.tool_calls.length > 1 ? ' Several calls in one reply are independent; the loop runs them one after the other.' : ''}`);
        const T = OPS[c.name], r = T.f(c.args.a, c.args.b);
        t.flow('code', `tool:${c.name}`, `${c.name}.invoke(call)`);
        t.call(`${c.name}(a=${c.args.a}, b=${c.args.b})`); t.set('a', c.args.a); t.set('b', c.args.b);
        t.step(T.line, `tools["${c.name}"].invoke(call) validates the args and calls your function: a new frame with a = ${c.args.a}, b = ${c.args.b}. Ordinary local Python.`);
        t.ret();
        t.set('tool_msg', ToolMsg(r, c.name, c.id)); t.flow(`tool:${c.name}`, 'code', `ToolMessage · "${r}"`);
        t.step(14, `Given a whole tool call, invoke wraps the result in a ToolMessage: content "${r}", tool_call_id ${c.id}. The id pairs each result with its request.`);
        msgs.push(ToolMsg(r, c.name, c.id)); t.set('messages', msgs); t.step(15, 'Append the result.');
      }
      invoke(16);
      msgs.push(ai); t.set('messages', msgs); t.step(17, 'Append the reply, back to the while test.');
    }
    const nAI = msgs.filter((m) => m.$ === 'AIMessage').length, nT = msgs.filter((m) => m.$ === 'ToolMessage').length;
    t.print(ai.content);
    t.step(18, `${nAI} model call${nAI > 1 ? 's' : ''}, ${nT} tool run${nT === 1 ? '' : 's'}, ${msgs.length} messages. This loop, model → tools → model, is exactly what create_agent runs for you (next chapter).`);
  },
  doc: {
    intro: '<p>A chat model only produces text. It cannot multiply, search or read a file. What it <i>can</i> do is say, in a structured way, “I would like <code>multiply</code> to be called with a = 12 and b = 7”. Your code runs the function, sends the result back as a new message, and asks again. Repeat until the model answers without asking for a tool. That loop <b>is</b> an agent: a model choosing the next action, a program carrying it out.</p>',
    steps: ['<code>bind_tools</code> attaches the tool schemas to every request.', '<code>invoke(messages)</code> returns an <code>AIMessage</code> whose <code>tool_calls</code> lists the requested calls.', 'For each call, <code>tool.invoke(call)</code> runs your function and returns a <code>ToolMessage</code> with the same <code>tool_call_id</code>.', 'Append everything and invoke again, until <code>tool_calls</code> is empty.'],
    worked: '“What is 12 times 7, plus 5?” takes three model calls: multiply(12, 7); then, having seen “84”, add(84, 5); then the answer in words. Human, AI, Tool, AI, Tool, AI: six messages, and each request resends all the earlier ones.',
    pitfall: 'Forgetting to append the <code>AIMessage</code> before the tool results: the API rejects a tool result that answers no request. And a loop with no limit: real agents cap the number of rounds.',
    try: 'Switch to “two calls at once”: one AIMessage carries two tool calls, the inner <code>for</code> runs twice, and both results go back in a single request.',
  },
};

export default [messages, prompts, runnables, structured, tools, loop];
