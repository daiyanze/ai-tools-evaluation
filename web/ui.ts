/**
 * Small shared page parts.
 *
 * Pages explain themselves through layout, numbers and labels, not paragraphs. What a page still needs to
 * say in words (a definition, a caveat) goes behind this "?" button next to the heading: one click away
 * for the person who wants it, out of the way for everyone else.
 */
export const help = (html: string) => `<details class="help"><summary aria-label="About this page" title="About this page">?</summary><div>${html}</div></details>`;
