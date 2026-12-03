const comparisonLimit = 3;
const selectionStore = createLocalStore('shopproject.kr4.selections.v1', value => {
  function knownIds(ids) {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids)].filter(id => findProductById(products, id));
  }
  return {favorites: knownIds(value?.favorites), compare: knownIds(value?.compare).slice(0, comparisonLimit)};
});
let selections = selectionStore.read();

function updateSelectionButton(button) {
  const {action, productId} = button.dataset;
  const pressed = selections[action].includes(productId);
  const item = findProductById(products, productId);
  const [unselected, selected] = action === 'favorites' ? ['В избранное', 'В избранном'] : ['Сравнить', 'В сравнении'];
  button.textContent = pressed ? selected : unselected;
  button.setAttribute('aria-pressed', String(pressed));
  button.setAttribute('aria-label', button.textContent + ' — ' + item.title);
}

function selectionActions(item) {
  const group = element('div', 'selection-actions');
  for (const action of ['favorites', 'compare']) {
    const button = actionButton('', action, item.id, 'selection-button');
    updateSelectionButton(button);
    group.append(button);
  }
  const link = element('a', 'compare-link', 'Открыть сравнение');
  link.href = document.getElementById('comparison') ? '#comparison' : 'catalog.html#comparison';
  link.hidden = !selections.compare.includes(item.id);
  group.append(link);
  return group;
}

function renderSelectedComparison() {
  const container = document.getElementById('selected-comparison');
  if (!container) return;
  const items = selections.compare.map(id => findProductById(products, id));
  const focusedId = container.contains(document.activeElement) ? document.activeElement.dataset.productId : null;
  container.hidden = items.length === 0;
  document.getElementById('comparison-hint').hidden = items.length > 0;
  const header = element('tr');
  const field = element('th', '', 'Характеристика');
  field.scope = 'col';
  header.append(field);
  for (const item of items) {
    const cell = element('th');
    cell.scope = 'col';
    const link = element('a', '', item.title);
    link.href = productUrl(item);
    const remove = actionButton('Убрать', 'remove-comparison', item.id, 'text-control');
    remove.setAttribute('aria-label', 'Убрать из сравнения — ' + item.title);
    cell.append(link, remove);
    header.append(cell);
  }
  const specs = items.map(item => new Map(item.specs));
  const labels = new Set(items.flatMap(item => item.specs.map(([label]) => label)));
  const rows = [
    ['Цена', items.map(item => formatPrice(item.price))],
    ['Наличие', items.map(getProductStatus)],
    ['Категория', items.map(item => categories[item.category])],
    ...Array.from(labels, label => [label, specs.map(values => values.get(label) ?? '—')])
  ];
  const body = element('tbody');
  for (const [label, values] of rows) {
    const row = element('tr');
    const heading = element('th', '', label);
    heading.scope = 'row';
    row.append(heading, ...values.map(value => element('td', '', value)));
    body.append(row);
  }
  container.querySelector('thead').replaceChildren(header);
  container.querySelector('tbody').replaceWith(body);
  if (focusedId) {
    const buttons = Array.from(container.querySelectorAll('button'));
    const next = buttons.find(button => button.dataset.productId === focusedId) || buttons[0];
    (next || document.getElementById('comparison-title')).focus({preventScroll: true});
  }
}

function initSelections() {
  function refresh() {
    const before = selections;
    selections = selectionStore.read();
    if (before.favorites.join() !== selections.favorites.join()) {
      document.dispatchEvent(new Event('favoriteschange'));
    }
    document.querySelectorAll('.selection-button').forEach(button => {
      updateSelectionButton(button);
      if (button.dataset.action === 'compare') {
        button.parentElement.querySelector('.compare-link').hidden = !selections.compare.includes(button.dataset.productId);
      }
    });
    document.querySelectorAll('[data-compare-count]').forEach(node => {
      node.textContent = selections.compare.length + '/' + comparisonLimit;
    });
    document.querySelectorAll('.selection-notice').forEach(node => node.remove());
    renderSelectedComparison();
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest('.selection-button, [data-action="remove-comparison"]');
    if (!button) return;
    const {action, productId} = button.dataset;
    const removing = action === 'remove-comparison';
    const key = removing ? 'compare' : action;
    const saved = await selectionStore.update(current => {
      const ids = current[key];
      if (ids.includes(productId)) return {...current, [key]: ids.filter(id => id !== productId)};
      if (removing || (key === 'compare' && ids.length >= comparisonLimit)) return null;
      return {...current, [key]: [...ids, productId]};
    });
    if (!saved && !removing) {
      let note = button.parentElement.querySelector('.selection-notice');
      if (!note) {
        note = element('span', 'selection-notice');
        note.setAttribute('role', 'status');
        const link = element('a', '', 'Открыть сравнение');
        link.href = button.parentElement.querySelector('.compare-link').href;
        note.append('Уже выбраны три модели. Уберите одну, чтобы добавить другую. ', link);
        button.parentElement.append(note);
      }
    }
  });
  selectionStore.subscribe(refresh);
  refresh();
}
