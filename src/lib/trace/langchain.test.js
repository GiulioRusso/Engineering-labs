// The LangChain agents subject: every traced line is marked in the Python source, every hop joins two
// actors of the stage, and the replay prints what the real program prints ("…" matches anything).
import { PROGRAMS, traceOf } from '../../../tracer/langchain/build.mjs';
import { ok } from '../testing.js';

const like = (want, got) => new RegExp(`^${want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/…/g, '[\\s\\S]*')}$`).test(got);

export const tests = {
  'every traced line is marked; every hop joins two actors'() {
    for (const P of PROGRAMS) {
      const T = traceOf(P), ids = new Set(T.stage.actors.map((a) => a.id));
      for (const inp of T.inputs) for (const s of inp.steps) {
        ok(String(s.line) in T.sources.python.map, `${P.id}: line ${s.line} not marked`);
        if (s.flow) ok(ids.has(s.flow.from) && ids.has(s.flow.to), `${P.id}: hop ${s.flow.from} → ${s.flow.to} has no actor`);
        for (const a of s.at) ok(ids.has(a), `${P.id}: actor ${a} missing`);
      }
    }
    return `${PROGRAMS.length} programs`;
  },
  'each replay prints what the program prints'() {
    for (const P of PROGRAMS) P.inputs.forEach((inp, i) => {
      const T = traceOf(P), got = T.inputs[i].steps.at(-1).out, want = P.expect(inp.args);
      ok(got.length === want.length && want.every((w, k) => like(w, got[k])), `${P.id} ${inp.label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    });
  },
  'every program has a doc and every input an explanation'() { for (const P of PROGRAMS) { ok(P.doc && P.doc.intro && P.doc.steps.length, `${P.id}: doc`); for (const inp of P.inputs) ok(inp.about, `${P.id} ${inp.label}: about`); } },
};
