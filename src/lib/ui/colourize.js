// Colour words in captions and readouts ("mean (orange)") are painted in the colour they name, so the
// text doubles as the key of the drawing.
const VAR = { blue: '--c-B', orange: '--c-I', green: '--c-v', red: '--c-north', purple: '--c-F', gold: '--c-E', yellow: '--c-E' };
const RE = /\b(blue|orange|green|red|purple|gold|yellow)\b/gi;

export function colourize(el, text) {
  const out = []; let i = 0;
  for (const m of text.matchAll(RE)) {
    const b = document.createElement('b'); b.className = 'cw'; b.style.color = `var(${VAR[m[0].toLowerCase()]})`; b.textContent = m[0];
    out.push(text.slice(i, m.index), b); i = m.index + m[0].length;
  }
  el.replaceChildren(...out, text.slice(i));
}
