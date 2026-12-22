import { resolveMoved } from './moved.js';
const eq = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const M = { neuron: 'deep-learning', ppi: '?lab=scan&case=ppi', 'vel/cw': '?lab=vel&case=raid', 'vel/pd': '?lab=vel&case=raid&wf=pd', 'vel/cw/hot': '?lab=vel&case=measure', far: 'physics?lab=waves&case=x' };
export const tests = {
  'another subject, another topic, another case'() {
    eq(resolveMoved('?lab=neuron&w=1', M), { subject: 'deep-learning', search: '?lab=neuron&w=1' });
    eq(resolveMoved('?lab=ppi', M), { subject: '', search: '?lab=scan&case=ppi' });
    eq(resolveMoved('?lab=far', M), { subject: 'physics', search: '?lab=waves&case=x' });
  },
  'the longest key wins, sliders and example are kept, targets are final'() {
    eq(resolveMoved('?lab=vel&case=pd&ex=blind&prfC=9', M), { subject: '', search: '?lab=vel&ex=blind&prfC=9&case=raid&wf=pd' });
    eq(resolveMoved('?lab=vel&case=cw&ex=hot', M), { subject: '', search: '?lab=vel&case=measure' });
    eq(resolveMoved('?lab=vel&case=raid', M), null); eq(resolveMoved('?lab=vel', M), null); eq(resolveMoved('', M), null);
    eq(resolveMoved('?lab=neuron', M, ['neuron']), null);
  },
};
