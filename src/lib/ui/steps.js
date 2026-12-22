// Guided steps: a case that is a process declares
//   steps: [{ at, text, loop? }]     at: start on the case's clock (s); text: one line, or (state) => one line
// The clock stops at the end of each step, until the student moves on; a step with loop: true keeps running
// over its own span (the last one, where the student plays with the controls). state.step is the current index.
export const stepAt = (steps, t) => { let i = 0; while (i + 1 < steps.length && t >= steps[i + 1].at) i++; return i; };
export const stepEnd = (steps, i, D) => steps[i + 1]?.at ?? D;
const EPS = 1e-6; // the clock rests just before the next step starts

// move the clock from t by dt without leaving the step: { t, stop }
export function advance(steps, D, t, dt) {
  const i = stepAt(steps, t), a = steps[i].at, end = stepEnd(steps, i, D), n = t + dt;
  if (n < end - EPS) return { t: n, stop: false };
  return steps[i].loop ? { t: a + (n - a) % (end - a), stop: false } : { t: end - EPS, stop: true };
}
export const resting = (steps, D, t) => { const i = stepAt(steps, t); return !steps[i].loop && t >= stepEnd(steps, i, D) - 2 * EPS; };
export const lastFrame = (steps, i, D) => stepEnd(steps, i, D) - EPS;

export function createStepBar(el, onGo) {
  el.innerHTML = '<button class="pb" data-s="back" aria-label="Previous step" title="Previous step (again from its start first)">‹</button><div class="txt" aria-live="polite"><b></b><span></span></div><button class="next"></button>';
  const [back, txt, next] = el.children, [num, line] = txt.children; let cur = 0;
  back.addEventListener('click', () => onGo('back')); next.addEventListener('click', () => onGo(next.dataset.last ? 0 : cur + 1));
  return {
    set({ i, n, text, rest }) {
      cur = i; const last = i === n - 1, label = last ? 'From the start' : 'Next step ›';
      if (num.textContent !== `${i + 1}/${n}`) num.textContent = `${i + 1}/${n}`; if (line.textContent !== text) line.textContent = text;
      if (next.textContent !== label) next.textContent = label; next.dataset.last = last ? '1' : ''; next.classList.toggle('ready', rest && !last);
    },
  };
}
