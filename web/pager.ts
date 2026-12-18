/**
 * Paging for the data tables: a table shows one page of rows, with a bar under it to move between pages
 * and choose how many rows a page holds. The choice is remembered and shared by every table.
 */
import { pageOf, PAGE_SIZES } from "./model";

let size: number = PAGE_SIZES[0];
try {
  const saved = Number(localStorage.getItem("pageSize"));
  if ((PAGE_SIZES as readonly number[]).includes(saved)) size = saved;
} catch { /* private mode: the default size */ }

/**
 * Ties a <tbody> to the bar under it. `set(rows)` shows new rows from page 1; `set(rows, true)` keeps the
 * current page (for a redraw that does not change which rows match). `after` runs each time rows are drawn.
 */
export function pager(tbody: HTMLElement, bar: HTMLElement, after?: () => void) {
  let rows: string[] = [], page = 0;
  bar.className = "pager";
  function render() {
    const p = pageOf(rows.length, page, size);
    page = p.page;
    tbody.innerHTML = rows.slice(p.from, p.to).join("");
    // Nothing to page through: no bar.
    bar.hidden = rows.length <= PAGE_SIZES[0];
    bar.innerHTML = bar.hidden ? "" : `<span class="meta" aria-live="polite">${p.from + 1}–${p.to} of ${rows.length}</span>
<span class="right"><label class="meta">Rows <select data-size aria-label="Rows per page">${PAGE_SIZES.map((s) => `<option${s === size ? " selected" : ""}>${s}</option>`).join("")}</select></label>
<button type="button" data-go="0"${p.page ? "" : " disabled"} aria-label="First page">«</button>
<button type="button" data-go="${p.page - 1}"${p.page ? "" : " disabled"}>‹ Prev</button>
<span class="meta mono">${p.page + 1} / ${p.pages}</span>
<button type="button" data-go="${p.page + 1}"${p.page < p.pages - 1 ? "" : " disabled"}>Next ›</button>
<button type="button" data-go="${p.pages - 1}"${p.page < p.pages - 1 ? "" : " disabled"} aria-label="Last page">»</button></span>`;
    bar.querySelectorAll<HTMLButtonElement>("[data-go]").forEach((b, i) => (b.onclick = () => {
      page = Number(b.dataset.go);
      render();
      // The bar was redrawn: put the keyboard back on the same button, or on one that still works.
      const again = [...bar.querySelectorAll<HTMLButtonElement>("[data-go]")];
      (again[i]?.disabled ? again.find((x) => !x.disabled) : again[i])?.focus();
    }));
    const sel = bar.querySelector<HTMLSelectElement>("[data-size]");
    if (sel) sel.onchange = () => {
      const first = page * size;
      size = Number(sel.value);
      try { localStorage.setItem("pageSize", String(size)); } catch { /* lasts for this visit */ }
      page = Math.floor(first / size);
      render();
      bar.querySelector<HTMLSelectElement>("[data-size]")?.focus();
    };
    after?.();
  }
  return {
    set(next: string[], keepPage = false) {
      rows = next;
      if (!keepPage) page = 0;
      render();
    },
  };
}
