import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

function stampTables(root: ParentNode) {
  root.querySelectorAll('table').forEach((table) => {
    if (!(table instanceof HTMLTableElement)) return;
    if (table.closest('.hidden')) return;
    table.classList.add('mobile-cards');
    const headers = [...table.querySelectorAll('thead th')].map((cell) => cell.textContent?.trim() ?? '');
    table.querySelectorAll('tbody tr').forEach((row) => {
      [...row.children].forEach((cell, index) => {
        if (!(cell instanceof HTMLTableCellElement)) return;
        if (cell.colSpan > 1) {
          cell.removeAttribute('data-label');
          return;
        }
        if (headers[index]) cell.setAttribute('data-label', headers[index]);
      });
    });
  });
}

export function MobileTableCards() {
  const location = useLocation();

  useEffect(() => {
    const root = document.querySelector('.app-content');
    if (!root) return;
    const run = () => stampTables(root);
    run();
    const observer = new MutationObserver(run);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [location.pathname]);

  return null;
}
