const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const state = {
  tab: "my",
  page: 0,
  me: null,
};

const $cards = document.getElementById("cards");
const $content = document.getElementById("content");
const $pager = document.getElementById("pager");
const $hello = document.getElementById("hello");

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

function card(k, v) {
  return `<article class="card"><div class="k">${k}</div><div class="v">${v}</div></article>`;
}

function renderCards(me) {
  $cards.innerHTML = [
    card("Баланс", `${me.balance} ⭐`),
    card("Объявлений", me.counters.listings),
    card("Опубликовано", me.counters.published),
    card("Избранное", me.counters.favorites),
    card("Подписки", me.counters.subscriptions),
    card("Сделки", me.counters.deals),
  ].join("");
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
  if (hasPrev) $pager.appendChild(mk("◀️ Назад", () => loadTab(state.tab, state.page - 1)));
  if (hasNext) $pager.appendChild(mk("Вперёд ▶️", () => loadTab(state.tab, state.page + 1)));
}

function itemHtml(x) {
  const actions = [];
  if (x.can?.bump) actions.push(`<button class="btn" data-a="bump" data-id="${x.id}">🚀 Поднять</button>`);
  if (x.can?.hide) actions.push(`<button class="btn" data-a="hide" data-id="${x.id}">🙈 Скрыть</button>`);
  if (x.can?.vip) actions.push(`<button class="btn gold" data-a="vip" data-id="${x.id}">⭐ VIP</button>`);
  if (x.can?.delete) actions.push(`<button class="btn warn" data-a="delete" data-id="${x.id}">🗑 Удалить</button>`);
  return `
    <article class="item">
      <div class="title">#${x.id} ${x.title || "-"}</div>
      <div class="meta">${x.price} • ${x.location || "-"} • ${x.statusLabel}</div>
      ${state.tab === "my" ? `<div class="actions">${actions.join("")}</div>` : ""}
    </article>
  `;
}

async function loadMe() {
  const me = await api("/api/me");
  state.me = me;
  $hello.textContent = `ID ${me.id} • уведомления ${me.notificationsEnabled ? "ON" : "OFF"}`;
  renderCards(me);
}

async function loadMySubs() {
  const data = await api("/api/subscriptions");
  const items = data.items || [];
  if (!items.length) {
    $content.innerHTML = `<div class="empty">Подписок пока нет</div>`;
    renderPager(false, false);
    return;
  }
  $content.innerHTML = items
    .map(
      (s) => `
      <article class="item">
        <div class="title">#${s.id} ${s.q || "-"}</div>
        <div class="meta">max: ${s.maxPrice || "-"} • city: ${s.city || "-"}</div>
      </article>`
    )
    .join("");
  renderPager(false, false);
}

async function loadTab(tab, page = 0) {
  state.tab = tab;
  state.page = Math.max(0, page);
  document.querySelectorAll(".tab").forEach((el) => {
    el.classList.toggle("active", el.dataset.tab === tab);
  });
  if (tab === "subs") return loadMySubs();
  const data = await api(`/api/listings?scope=${encodeURIComponent(tab)}&page=${state.page}&limit=8`);
  const items = data.items || [];
  $content.innerHTML = items.length ? items.map(itemHtml).join("") : `<div class="empty">Пусто</div>`;
  renderPager(state.page > 0, !!data.hasNext);
}

async function onAction(e) {
  const btn = e.target.closest("button[data-a]");
  if (!btn) return;
  const action = btn.dataset.a;
  const listingId = Number(btn.dataset.id);
  if (!listingId) return;
  btn.disabled = true;
  try {
    await api("/api/listing/action", {
      method: "POST",
      body: JSON.stringify({ action, listingId }),
    });
    await loadTab(state.tab, state.page);
    await loadMe();
  } catch (err) {
    tg?.showAlert?.(`Ошибка: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
}

async function bootstrap() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => loadTab(tab.dataset.tab, 0));
  });
  document.body.addEventListener("click", onAction);
  try {
    await loadMe();
    await loadTab("my", 0);
  } catch (err) {
    $content.innerHTML = `<div class="empty">Ошибка загрузки: ${err.message}</div>`;
  }
}

bootstrap();

