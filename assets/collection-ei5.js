document.addEventListener('click', (event) => {
  const sortOption = event.target.closest('[data-sort-value]');
  if (sortOption) {
    event.preventDefault();
    const sortWrap = sortOption.closest('.figma-sort-wrap');
    const selectEl = sortWrap?.querySelector('[data-figma-sort-select]');
    const detailsEl = sortOption.closest('[data-figma-sort-details]');
    if (selectEl) {
      selectEl.value = sortOption.dataset.sortValue;
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (detailsEl) detailsEl.open = false;
    return;
  }

  document.querySelectorAll('.figma-facet-pill[open], [data-figma-sort-details][open], [data-mobile-browse][open]').forEach((openEl) => {
    if (!openEl.contains(event.target)) {
      openEl.open = false;
    }
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.figma-facet-pill[open], [data-figma-sort-details][open], [data-mobile-browse][open]').forEach((openEl) => {
    openEl.open = false;
  });
});

document.addEventListener('input', (event) => {
  const searchInput = event.target.closest('[data-mobile-filter-search]');
  if (!searchInput) return;

  const query = searchInput.value.trim().toLowerCase();
  const drawer = searchInput.closest('.figma-mobile-drawer');
  if (!drawer) return;

  const items = drawer.querySelectorAll('[data-filter-option-text]');
  items.forEach((item) => {
    const labelText = item.dataset.filterOptionText || '';
    const match = !query || labelText.includes(query);
    item.hidden = !match;
  });

  if (query) {
    drawer.querySelectorAll('.figma-mobile-filter').forEach((detailsEl) => {
      const visibleMatches = detailsEl.querySelectorAll('[data-filter-option-text]:not([hidden])');
      if (visibleMatches.length > 0) detailsEl.open = true;
    });
  }
});
