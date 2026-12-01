export function fitTableHeadings(scroller: HTMLElement) {
  const table = scroller.querySelector("table");
  if (!table) return;
  scroller.dataset.fitHeadings = "true";
  if (table.getBoundingClientRect().width > scroller.clientWidth + 1) {
    delete scroller.dataset.fitHeadings;
  }
}
