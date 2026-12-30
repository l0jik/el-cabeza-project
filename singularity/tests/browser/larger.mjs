/** What a phone set to larger text does to a page: every font size is multiplied, also those set by the page, and given back multiplied when read. */
export const enlarge = (S, k) => S((k) => {
  const own = new WeakSet(), fixed = (v) => /px|vw|vh|rem|pt/.test(v), rules = (list) => { for (const r of list) { if (r.style?.fontSize && !own.has(r) && fixed(r.style.fontSize)) { own.add(r); set.call(r.style, 'font-size', `calc((${r.style.fontSize}) * ${k})`, r.style.getPropertyPriority('font-size')); } if (r.cssRules) rules(r.cssRules); } };
  const { setProperty: set } = CSSStyleDeclaration.prototype;
  const all = () => { for (const s of document.styleSheets) rules(s.cssRules); };
  Object.defineProperty(CSSStyleDeclaration.prototype, 'fontSize', { configurable: true, get() { return this.getPropertyValue('font-size'); }, set(v) { v && fixed(v) ? set.call(this, 'font-size', `${parseFloat(v) * k}px`) : this.removeProperty('font-size'); } });
  all(); new MutationObserver(all).observe(document.head, { childList: true, subtree: true });
  if (!document.documentElement.style.length || !getComputedStyle(document.documentElement).fontSize.startsWith(String(16 * k))) set.call(document.documentElement.style, 'font-size', `${16 * k}px`);
  dispatchEvent(new Event('resize'));
}, k);
