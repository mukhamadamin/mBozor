const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const PAGE_SIZE = 20;
const FILTERS_KEY = "mbozor-mini-filters-v1";

const state = {
  tab: "my",
  page: 0,
  me: null,
  loading: false,
  q: "",
  sort: "new",
  status: "all",
  selected: new Set(),
};

const $cards = document.getElementById("cards");
const $content = document.getElementById("content");
const $pager = document.getElementById("pager");
const $hello = document.getElementById("hello");
const $toast = document.getElementById("toast");
const $notifyBtn = document.getElementById("notifyBtn");
const $refreshBtn = document.getElementById("refreshBtn");
const $searchInput = document.getElementById("searchInput");
const $sortSelect = document.getElementById("sortSelect");
const $statusSelect = document.getElementById("statusSelect");
const $resetFiltersBtn = document.getElementById("resetFiltersBtn");
const $exportCsvBtn = document.getElementById("exportCsvBtn");
const $bulkBar = document.getElementById("bulkBar");
const $bulkCount = document.getElementById("bulkCount");
const $bulkClearBtn = document.getElementById("bulkClearBtn");
const $insights = document.getElementById("insights");
const $subComposer = document.getElementById("subComposer");
const $subQ = document.getElementById("subQ");
const $subCity = document.getElementById("subCity");
const $subMaxPrice = document.getElementById("subMaxPrice");
const $addSubBtn = document.getElementById("addSubBtn");
const $templateButtons = document.querySelectorAll("button[data-template]");

let toastTimer = null;
let filterTimer = null;

function headers() {
  return {
    "Content-Type": "application/json",
    "x-telegram-init-data": tg?.initData || "",
  };
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { ...headers(), ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "api_error");
  return data;
}

function loadSavedFilters() {
  try {
    const raw = localStorage.getItem(FILTERS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    state.q = String(saved.q || "");
    state.sort = ["new", "priceDesc", "priceAsc", "hot"].includes(saved.sort) ? saved.sort : "new";
    state.status = ["all", "PUBLISHED", "HIDDEN", "PENDING", "REJECTED", "DELETED"].includes(saved.status) ? saved.status : "all";
  } catch {}
}

function saveFilters() {
  try {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ q: state.q, sort: state.sort, status: state.status }));
  } catch {}
}

function showToast(message) {
  if (!$toast) return;
  $toast.textContent = message;
  $toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove("show"), 2400);
}

function showError(err) {
  const msg = String(err?.message || "Ошибка");
  tg?.showAlert?.(msg);
  showToast(msg);
}

function fmtNum(value) {
  return new Intl.NumberFormat("ru-RU").format(Number(value || 0));
}

function toDate(iso) {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function priceValue(item) {
  if (Number.isFinite(Number(item?.priceRaw))) return Number(item.priceRaw);
  const digits = String(item?.price || "").replace(/[^\d]/g, "");
  return Number(digits || 0);
}

function card(k, v) {
  return `<article class="card"><div class="k">${k}</div><div class="v">${v}</div></article>`;
}

function renderCards(me) {
  $cards.innerHTML = [
    card("Баланс", `${fmtNum(me.balance)} ⭐`),
    card("Объявлений", fmtNum(me.counters.listings)),
    card("Опубликовано", fmtNum(me.counters.published)),
    card("Избранное", fmtNum(me.counters.favorites)),
    card("Подписки", fmtNum(me.counters.subscriptions)),
    card("Сделки", fmtNum(me.counters.deals)),
  ].join("");
}

function setLoading() {
  state.loading = true;
  $content.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`;
}

function renderPager(hasPrev, hasNext) {
  $pager.innerHTML = "";
  const mk = (label, fn) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = label;
    b.onclick = fn;
    return b;
  };
  if (hasPrev) $pager.appendChild(mk("◀ Назад", () => loadTab(state.tab, state.page - 1)));
  if (hasNext) $pager.appendChild(mk("Вперед ▶", () => loadTab(state.tab, state.page + 1)));
}

function updateTabScopedUi() {
  const isMy = state.tab === "my";
  const isSubs = state.tab === "subs";
  $statusSelect.disabled = !isMy;
  $bulkBar.classList.toggle("hidden", !isMy || state.selected.size === 0);
  $subComposer.classList.toggle("hidden", !isSubs);
  if ($bulkCount) $bulkCount.textContent = `Выбрано: ${state.selected.size}`;
}

function badgeForStatus(item) {
  if (item.status === "PUBLISHED") return `<span class="badge live">${item.statusLabel}</span>`;
  if (item.status === "DELETED") return `<span class="badge del">${item.statusLabel}</span>`;
  return `<span class="badge warn">${item.statusLabel}</span>`;
}

function pulseBadge(item) {
  if (!item?.pulseLabel) return "";
  if (item.pulseType === "hot") return `<span class="badge live">${item.pulseLabel}</span>`;
  if (item.pulseType === "cold") return `<span class="badge cold">${item.pulseLabel}</span>`;
  return `<span class="badge neutral">${item.pulseLabel}</span>`;
}

function renderActions(item) {
  const list = [];
  if (state.tab === "my") {
    const selected = state.selected.has(item.id);
    list.push(`<button class="btn ${selected ? "sel" : "ghost"}" data-a="select:toggle" data-id="${item.id}">${selected ? "✓ Выбрано" : "Выбрать"}</button>`);
    if (item.can?.bump) list.push(`<button class="btn" data-a="owner:bump" data-id="${item.id}">🚀 Поднять</button>`);
    if (item.can?.hide) list.push(`<button class="btn" data-a="owner:hide" data-id="${item.id}">🙈 Скрыть</button>`);
    if (item.can?.vip) list.push(`<button class="btn gold" data-a="owner:vip" data-id="${item.id}">⭐ VIP 24ч</button>`);
    if (item.can?.delete) list.push(`<button class="btn warn" data-a="owner:delete" data-id="${item.id}">🗑 Удалить</button>`);
  }

  if (state.tab === "feed" || state.tab === "favorites") {
    if (item.can?.favorite) list.push(`<button class="btn" data-a="interact:favorite" data-id="${item.id}">${item.isFavorite ? "💔 Убрать" : "⭐ В избранное"}</button>`);
    if (item.can?.contact) list.push(`<button class="btn" data-a="interact:contact" data-id="${item.id}">💬 Контакты</button>`);
    if (item.can?.deal) list.push(`<button class="btn ok" data-a="interact:deal" data-id="${item.id}">🛡 Сделка</button>`);
  }

  if (!list.length) return "";
  return `<div class="actions">${list.join("")}</div>`;
}

function itemHtml(item) {
  const stats = item.stats || {};
  const hot = Number(item.hotScore || (Number(stats.contactClicks || 0) + Number(stats.escrowRequests || 0) * 2 + Number(stats.favorites || 0)));
  const promoted = item.promotedUntil ? `<span class="badge live">VIP до ${toDate(item.promotedUntil)}</span>` : "";
  const desc = item.description ? `<div class="desc">${item.description}</div>` : "";
  const selectedClass = state.selected.has(item.id) ? "selected" : "";

  return `
    <article class="item ${selectedClass}">
      <div class="item-head">
        <div>
          <h3 class="title">#${item.id} ${item.title || "Без названия"}</h3>
          <div class="meta">${item.price || "-"} • ${item.location || "-"} • ${toDate(item.createdAt)}</div>
        </div>
      </div>
      ${desc}
      <div class="badges">${badgeForStatus(item)}${pulseBadge(item)}${promoted}</div>
      <div class="stats">
        <span class="stat">👀 ${fmtNum(stats.contactClicks || 0)}</span>
        <span class="stat">⭐ ${fmtNum(stats.favorites || 0)}</span>
        <span class="stat">🛡 ${fmtNum(stats.escrowRequests || 0)}</span>
        <span class="stat">🔥 ${fmtNum(hot.toFixed ? hot.toFixed(1) : hot)}</span>
      </div>
      ${renderActions(item)}
    </article>
  `;
}

function dealActions(deal) {
  const list = [];
  if (deal.can?.accept) list.push(`<button class="btn ok" data-a="deal:accept" data-id="${deal.id}">✅ Принять</button>`);
  if (deal.can?.reject) list.push(`<button class="btn warn" data-a="deal:reject" data-id="${deal.id}">❌ Отклонить</button>`);
  if (deal.can?.paid) list.push(`<button class="btn" data-a="deal:paid" data-id="${deal.id}">💸 Оплатил</button>`);
  if (deal.can?.done) list.push(`<button class="btn ok" data-a="deal:done" data-id="${deal.id}">📦 Передано</button>`);
  return list.length ? `<div class="actions">${list.join("")}</div>` : "";
}

function dealHtml(deal) {
  return `
    <article class="item">
      <h3 class="title">Сделка #${deal.id} • объявление #${deal.listingId}</h3>
      <div class="meta">${deal.listingTitle || "-"} • ${deal.listingPrice || "-"}</div>
      <div class="badges">
        <span class="badge ${deal.status === "COMPLETED" ? "live" : "warn"}">${deal.statusLabel}</span>
        <span class="badge">Роль: ${deal.role === "seller" ? "продавец" : "покупатель"}</span>
      </div>
      <div class="meta">Создано: ${toDate(deal.createdAt)}${deal.completedAt ? ` • Завершено: ${toDate(deal.completedAt)}` : ""}</div>
      ${dealActions(deal)}
    </article>
  `;
}

function applyFilters(items) {
  let result = [...items];
  const q = state.q.trim().toLowerCase();
  if (q) result = result.filter((x) => `${x.title || ""} ${x.description || ""} ${x.location || ""}`.toLowerCase().includes(q));
  if (state.tab === "my" && state.status !== "all") result = result.filter((x) => x.status === state.status);

  if (state.sort === "priceAsc") result.sort((a, b) => priceValue(a) - priceValue(b));
  else if (state.sort === "priceDesc") result.sort((a, b) => priceValue(b) - priceValue(a));
  else if (state.sort === "hot") result.sort((a, b) => Number(b.hotScore || 0) - Number(a.hotScore || 0));
  else result.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  return result;
}

function renderInsights(data) {
  if (!$insights) return;
  const totals = data?.totals || {};
  const top = Array.isArray(data?.top) ? data.top : [];
  const recs = Array.isArray(data?.recommendations) ? data.recommendations : [];
  const topText = top.length ? top.map((x) => `#${x.id} ${x.title || "-"} • ${Number(x.hotScore || 0).toFixed(1)} • ${x.pulseLabel || "-"}`).join("<br>") : "Пока нет данных";
  const recText = recs.length ? recs.join("<br>") : "Рекомендаций пока нет";
  $insights.innerHTML = `
    <div class="insight">Активные: ${fmtNum(totals.published || 0)} • Горячие: ${fmtNum(totals.hot || 0)} • Проседающие: ${fmtNum(totals.cold || 0)}</div>
    <div class="insight"><b>Топ объявлений:</b><br>${topText}</div>
    <div class="insight"><b>Что сделать сейчас:</b><br>${recText}</div>
  `;
}

async function loadInsights() {
  try {
    const data = await api("/api/insights");
    renderInsights(data);
  } catch {
    if ($insights) $insights.innerHTML = `<div class="insight">Аналитика временно недоступна</div>`;
  }
}

async function loadMe() {
  const me = await api("/api/me");
  state.me = me;
  $hello.textContent = `ID ${me.id} • уведомления ${me.notificationsEnabled ? "ON" : "OFF"} • язык ${String(me.lang || "ru").toUpperCase()}`;
  $notifyBtn.textContent = me.notificationsEnabled ? "Уведомления: ON" : "Уведомления: OFF";
  renderCards(me);
  await loadInsights();
}

function renderSubscriptions(items) {
  if (!items.length) {
    $content.innerHTML = `<div class="empty">Подписок пока нет</div>`;
    renderPager(false, false);
    return;
  }

  $content.innerHTML = items
    .map(
      (s) => `
      <article class="item">
        <h3 class="title">Подписка #${s.id}</h3>
        <div class="meta">Поиск: ${s.q || "-"} • Город: ${s.city || "-"} • Макс. цена: ${s.maxPrice || "-"}</div>
        <div class="actions"><button class="btn warn" data-a="sub:remove" data-id="${s.id}">Удалить</button></div>
      </article>`
    )
    .join("");
  renderPager(false, false);
}

function renderListings(data) {
  const filtered = applyFilters(data.items || []);
  if (!filtered.length) {
    $content.innerHTML = `<div class="empty">Ничего не найдено</div>`;
    renderPager(state.page > 0, false);
    updateTabScopedUi();
    return;
  }
  $content.innerHTML = filtered.map(itemHtml).join("");
  renderPager(state.page > 0, !!data.hasNext);
  updateTabScopedUi();
}

async function loadDeals() {
  setLoading();
  const data = await api("/api/deals");
  const items = data.items || [];
  if (!items.length) {
    $content.innerHTML = `<div class="empty">Сделок пока нет</div>`;
    renderPager(false, false);
    return;
  }
  $content.innerHTML = items.map(dealHtml).join("");
  renderPager(false, false);
}

async function loadTab(tab, page = 0) {
  const changedTab = state.tab !== tab;
  state.tab = tab;
  state.page = Math.max(0, page);
  if (changedTab && tab !== "my") state.selected.clear();

  document.querySelectorAll(".tab").forEach((el) => el.classList.toggle("active", el.dataset.tab === tab));
  updateTabScopedUi();
  setLoading();

  if (tab === "subs") {
    const data = await api("/api/subscriptions");
    renderSubscriptions(data.items || []);
    updateTabScopedUi();
    return;
  }

  if (tab === "deals") {
    await loadDeals();
    updateTabScopedUi();
    return;
  }

  const data = await api(`/api/listings?scope=${encodeURIComponent(tab)}&page=${state.page}&limit=${PAGE_SIZE}`);
  renderListings(data);
}

async function handleOwnerAction(action, listingId) {
  await api("/api/listing/action", {
    method: "POST",
    body: JSON.stringify({ action, listingId }),
  });
  showToast("Объявление обновлено");
  await Promise.all([loadTab(state.tab, state.page), loadMe()]);
}

async function handleInteractAction(action, listingId) {
  const data = await api("/api/listing/interact", {
    method: "POST",
    body: JSON.stringify({ action, listingId }),
  });

  if (action === "favorite") showToast(data.isFavorite ? "Добавлено в избранное" : "Убрано из избранного");
  if (action === "contact") tg?.showAlert?.(`Контакты продавца: ${data.contacts || "-"}`);
  if (action === "deal") showToast(`Запрос сделки #${data.dealId} отправлен`);

  await Promise.all([loadTab(state.tab, state.page), loadMe()]);
}

async function handleDealAction(action, dealId) {
  await api("/api/deal/action", {
    method: "POST",
    body: JSON.stringify({ action, dealId }),
  });
  showToast("Статус сделки обновлен");
  await Promise.all([loadTab("deals", 0), loadMe()]);
}

async function handleSubRemove(id) {
  await api("/api/subscription/remove", {
    method: "POST",
    body: JSON.stringify({ id }),
  });
  showToast("Подписка удалена");
  await Promise.all([loadTab("subs", 0), loadMe()]);
}

async function addSubscription() {
  const q = String($subQ.value || "").trim();
  const city = String($subCity.value || "").trim();
  const maxPrice = String($subMaxPrice.value || "").trim();
  if (!q && !city && !maxPrice) {
    showToast("Заполните хотя бы одно поле");
    return;
  }

  $addSubBtn.disabled = true;
  try {
    await api("/api/subscription/add", {
      method: "POST",
      body: JSON.stringify({ q, city, maxPrice }),
    });
    $subQ.value = "";
    $subCity.value = "";
    $subMaxPrice.value = "";
    showToast("Подписка добавлена");
    await Promise.all([loadTab("subs", 0), loadMe()]);
  } catch (err) {
    showError(err);
  } finally {
    $addSubBtn.disabled = false;
  }
}

function applyTemplate(raw) {
  const [q, city, maxPrice] = String(raw || "").split("|");
  $subQ.value = q || "";
  $subCity.value = city || "";
  $subMaxPrice.value = maxPrice || "";
  showToast("Шаблон подставлен");
}

function toggleSelect(listingId) {
  if (state.selected.has(listingId)) state.selected.delete(listingId);
  else state.selected.add(listingId);
  updateTabScopedUi();
  loadTab(state.tab, state.page).catch(showError);
}

async function handleBulkAction(action) {
  if (!state.selected.size) {
    showToast("Ничего не выбрано");
    return;
  }

  const listingIds = Array.from(state.selected.values());
  const data = await api("/api/listing/bulk-action", {
    method: "POST",
    body: JSON.stringify({ action, listingIds }),
  });

  state.selected.clear();
  const failed = Number(data.failed || 0);
  if (failed > 0) showToast(`Готово: ${data.success}, ошибки: ${failed}`);
  else showToast(`Готово: ${data.success}`);

  await Promise.all([loadTab("my", 0), loadMe()]);
}

async function onAction(e) {
  const btn = e.target.closest("button[data-a]");
  if (!btn) return;
  const actionRaw = String(btn.dataset.a || "");
  const id = Number(btn.dataset.id);
  if (!id) return;

  btn.disabled = true;
  try {
    const [domain, action] = actionRaw.split(":");
    if (domain === "select" && action === "toggle") toggleSelect(id);
    else if (domain === "owner") await handleOwnerAction(action, id);
    else if (domain === "interact") await handleInteractAction(action, id);
    else if (domain === "deal") await handleDealAction(action, id);
    else if (domain === "sub" && action === "remove") await handleSubRemove(id);
  } catch (err) {
    showError(err);
  } finally {
    btn.disabled = false;
  }
}

async function toggleNotifications() {
  try {
    const data = await api("/api/notify/toggle", { method: "POST", body: "{}" });
    if (state.me) state.me.notificationsEnabled = data.notificationsEnabled;
    $notifyBtn.textContent = data.notificationsEnabled ? "Уведомления: ON" : "Уведомления: OFF";
    showToast(data.notificationsEnabled ? "Уведомления включены" : "Уведомления выключены");
  } catch (err) {
    showError(err);
  }
}

async function exportCsv() {
  try {
    const res = await fetch("/api/listings/export.csv", {
      method: "GET",
      headers: { "x-telegram-init-data": tg?.initData || "" },
    });
    if (!res.ok) throw new Error("export_failed");
    const csv = await res.text();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mbozor-listings-${state?.me?.id || "me"}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("CSV экспорт готов");
  } catch (err) {
    showError(err);
  }
}

function syncFilterInputs() {
  $searchInput.value = state.q;
  $sortSelect.value = state.sort;
  $statusSelect.value = state.status;
}

function onFilterInput() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    state.q = $searchInput.value || "";
    state.sort = $sortSelect.value || "new";
    state.status = $statusSelect.value || "all";
    saveFilters();
    loadTab(state.tab, 0).catch(showError);
  }, 180);
}

function resetFilters() {
  state.q = "";
  state.sort = "new";
  state.status = "all";
  saveFilters();
  syncFilterInputs();
  loadTab(state.tab, 0).catch(showError);
  showToast("Фильтры сброшены");
}

async function bootstrap() {
  loadSavedFilters();
  syncFilterInputs();

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => loadTab(tab.dataset.tab, 0).catch(showError));
  });

  document.body.addEventListener("click", onAction);
  $notifyBtn.addEventListener("click", toggleNotifications);
  $addSubBtn.addEventListener("click", addSubscription);
  $resetFiltersBtn.addEventListener("click", resetFilters);
  $exportCsvBtn.addEventListener("click", exportCsv);

  $bulkClearBtn.addEventListener("click", () => {
    state.selected.clear();
    updateTabScopedUi();
    loadTab("my", state.page).catch(showError);
  });

  document.querySelectorAll("button[data-bulk]").forEach((btn) => {
    btn.addEventListener("click", () => handleBulkAction(btn.dataset.bulk).catch(showError));
  });

  $templateButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyTemplate(btn.dataset.template));
  });

  $refreshBtn.addEventListener("click", async () => {
    try {
      await Promise.all([loadMe(), loadTab(state.tab, state.page)]);
      showToast("Данные обновлены");
    } catch (err) {
      showError(err);
    }
  });

  $searchInput.addEventListener("input", onFilterInput);
  $sortSelect.addEventListener("change", onFilterInput);
  $statusSelect.addEventListener("change", onFilterInput);

  try {
    await loadMe();
    await loadTab("my", 0);
  } catch (err) {
    $content.innerHTML = `<div class="empty">Ошибка загрузки: ${err.message}</div>`;
  }
}

bootstrap();
