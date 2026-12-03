const historyLimit = 5;
const orderDate = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'medium', timeStyle: 'short'});

function normalizeOrders(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const order of value) {
    if (!order || !Number.isSafeInteger(order.id) || order.id < 1 ||
        typeof order.createdAt !== 'string' || !Number.isFinite(Date.parse(order.createdAt)) ||
        !Number.isFinite(order.total) || order.total < 0 || !Number.isFinite(order.discount) ||
        order.discount < 0 || !Array.isArray(order.items)) continue;
    const items = order.items.filter(line => line && typeof line.id === 'string' && typeof line.title === 'string' &&
      Number.isSafeInteger(line.quantity) && line.quantity >= 1 && line.quantity <= cartLimit)
      .map(({id, title, quantity}) => ({id, title, quantity}));
    if (!items.length || result.some(saved => saved.id === order.id)) continue;
    result.push({id: order.id, createdAt: order.createdAt, items, total: order.total, discount: order.discount});
    if (result.length === historyLimit) break;
  }
  return result;
}

function makeOrder(orders, entries, promo) {
  const {discount, total} = cartTotals(entries, promo);
  const items = entries.map(({id, quantity}) => ({id, title: findProductById(products, id).title, quantity}));
  return {
    id: Math.max(0, ...orders.map(order => order.id)) + 1,
    createdAt: new Date().toISOString(),
    items, discount, total
  };
}

function cartSignature(state) {
  return JSON.stringify([state.items, state.promo]);
}

async function placeCartOrder(expected) {
  let order = null;
  await cartStore.update(state => {
    if (!state.items.length || cartSignature(state) !== expected) return null;
    order = makeOrder(state.orders, state.items, state.promo);
    return {items: [], promo: '', orders: [order, ...state.orders]};
  });
  return order;
}

function placeQuickOrder(item) {
  return cartStore.update(state => {
    const order = makeOrder(state.orders, [{id: item.id, quantity: 1}], '');
    return {...state, orders: [order, ...state.orders]};
  });
}

async function repeatOrder(id) {
  let requested = 0;
  let added = 0;
  await cartStore.update(state => {
    const order = state.orders.find(entry => entry.id === id);
    if (!order) return null;
    requested = order.items.reduce((sum, line) => sum + line.quantity, 0);
    const items = normalizeCart([...state.items, ...order.items]);
    added = cartTotals(items).quantity - cartTotals(state.items).quantity;
    return added ? {...state, items} : null;
  });
  if (!requested) return 'Этот заказ уже исчез из истории.';
  if (!added) return 'Добавить товары не удалось. Проверьте наличие и лимит 99 штук на модель.';
  return 'В корзину добавлено ' + added + ' шт.' +
    (added < requested ? ' Часть товаров недоступна или достигнут лимит количества.' : '');
}

function historyRow(order) {
  const row = element('li', 'history-row');
  const heading = element('div', 'history-heading');
  const date = element('time', 'muted', orderDate.format(new Date(order.createdAt)));
  date.dateTime = order.createdAt;
  heading.append(element('h3', '', 'Заказ №' + order.id), date);
  const lines = element('ul', 'history-items');
  for (const item of order.items) lines.append(element('li', '', item.title + ' × ' + item.quantity));
  const actions = element('div', 'history-actions');
  const button = element('button', 'button button--secondary', 'Повторить');
  button.type = 'button';
  button.dataset.repeatOrder = order.id;
  button.setAttribute('aria-label', 'Повторить заказ №' + order.id);
  actions.append(element('strong', '', formatPrice(order.total)), button);
  row.append(heading, lines);
  if (order.discount) row.append(element('p', 'hint', 'Скидка по промокоду — ' + formatPrice(order.discount)));
  const status = element('p', 'history-status');
  status.setAttribute('role', 'status');
  row.append(actions, status);
  return row;
}

function initOrderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;
  let previous;
  function render() {
    const orders = cartStore.read().orders;
    const saved = JSON.stringify(orders);
    if (saved === previous) return;
    previous = saved;
    list.replaceChildren(...orders.map(historyRow));
    document.getElementById('history-empty').hidden = orders.length > 0;
  }
  list.addEventListener('click', async event => {
    const button = event.target.closest('[data-repeat-order]');
    if (!button) return;
    const message = await repeatOrder(Number(button.dataset.repeatOrder));
    button.closest('.history-row').querySelector('.history-status').textContent = message;
  });
  cartStore.subscribe(render);
  render();
}
