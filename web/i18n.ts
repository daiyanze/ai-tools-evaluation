/**
 * The language switch. Pages are written in English. With 中文 chosen, everything a page draws is put
 * through the phrase table in zh.ts as it lands in the document, so no page has to know about languages.
 * English stays the default; the choice is remembered. Switching reloads the page, which is the simplest
 * way to get every piece of text drawn again.
 */
import { zh } from "./zh";

export type Lang = "en" | "zh";
export const lang: Lang = (() => { try { return localStorage.getItem("lang") === "zh" ? "zh" : "en"; } catch { return "en"; } })();

/** Attributes that hold words a person reads or hears. */
const ATTRS = ["title", "placeholder", "aria-label", "data-l"];
/** What the scan wrote, and code: never translated, even when a name happens to be a known phrase. */
const DATA = "pre, code, script, style, a.t, .tname a, svg .lbl, a[href^='https://chromewebstore.google.com/detail']:not(.btn), [translate=no]";
/** A paragraph-sized element may be known as a whole (its words wrap tags); bigger ones are walked. */
const WHOLE_MAX = 1200;

function attrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a), to = v && zh(v);
    if (to && to !== v) el.setAttribute(a, to);
  }
}

function walk(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.closest(DATA)) return;
    const v = node.nodeValue ?? "", to = zh(v);
    // keep the spaces around the words: they separate this text from its neighbours
    const next = to === null ? v : v.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a: string, b: string) => a + to + b);
    // only a real change is written: writing the same words back would wake the observer again, for ever
    if (next !== v) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (el.matches(DATA)) return;
  attrs(el);
  if (el.childElementCount && el.innerHTML.length <= WHOLE_MAX) {
    const to = zh(el.innerHTML);
    if (to !== null) return void (to === el.innerHTML ? 0 : (el.innerHTML = to));
  }
  el.childNodes.forEach(walk);
}

/** Start translating, when 中文 is the choice: what is on the page now, and whatever is drawn later. */
export function startI18n() {
  const root = document.documentElement;
  if (lang !== "zh") return;
  root.lang = "zh-CN";
  const title = () => { const to = zh(document.title); if (to && to !== document.title) document.title = to; };
  walk(document.body);
  title();
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(walk);
      else if (m.type === "characterData") walk(m.target);
      else if (m.target instanceof Element) attrs(m.target);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const head = document.querySelector("title");
  if (head) new MutationObserver(title).observe(head, { childList: true, characterData: true, subtree: true });
  root.classList.add("i18n");
}

/** The button in the rail: it names the other language, in that language. */
export function bindLangButton(btn: HTMLElement) {
  btn.textContent = lang === "zh" ? "EN" : "中文";
  btn.setAttribute("lang", lang === "zh" ? "en" : "zh-CN");
  btn.setAttribute("translate", "no");
  btn.setAttribute("aria-label", lang === "zh" ? "Switch to English" : "切换到中文");
  btn.onclick = () => {
    try { localStorage.setItem("lang", lang === "zh" ? "en" : "zh"); } catch { /* private mode: the choice cannot be kept */ }
    location.reload();
  };
}
