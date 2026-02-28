require("dotenv").config();
const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { URL } = require("url");
const { Bot, InlineKeyboard, Keyboard } = require("grammy");

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;
const MODERATOR_CHAT_ID = process.env.MODERATOR_CHAT_ID || null;
const AUTO_APPROVE_MODE = (process.env.AUTO_APPROVE_MODE || "smart").toLowerCase();
const VIP_PRICE = Number(process.env.VIP_PRICE || 10000);
const WEBAPP_URL = process.env.WEBAPP_URL || "";
const MINIAPP_PORT = Number(process.env.MINIAPP_PORT || 3000);

function isHttpsUrl(value) {
  if (!value) return false;
  try {
    const u = new URL(String(value));
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

const WEBAPP_URL_SAFE = isHttpsUrl(WEBAPP_URL) ? WEBAPP_URL : "";

if (!BOT_TOKEN) throw new Error("Missing BOT_TOKEN in .env");
if (!CHANNEL_ID) throw new Error("Missing CHANNEL_ID in .env");

const bot = new Bot(BOT_TOKEN);
if (WEBAPP_URL && !WEBAPP_URL_SAFE) {
  console.warn(`WEBAPP_URL "${WEBAPP_URL}" is not HTTPS. Telegram Web App button will be disabled.`);
}
const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const LISTINGS_FILE = path.join(DATA_DIR, "listings.json");
const ESCROWS_FILE = path.join(DATA_DIR, "escrows.json");

const LISTING_STATUSES = {
  DRAFT: "DRAFT",
  PENDING: "PENDING",
  PUBLISHED: "PUBLISHED",
  REJECTED: "REJECTED",
  HIDDEN: "HIDDEN",
  DELETED: "DELETED",
};

const FLOW = ["TITLE", "DESCRIPTION", "CATEGORY", "PRICE", "CONDITION", "LOCATION", "DELIVERY", "CONTACTS", "PHOTO", "PREVIEW"];

const CATEGORIES = [
  { id: "electronics", ru: "Электроника", uz: "Elektronika" },
  { id: "phones", ru: "Телефоны и гаджеты", uz: "Telefon va gadjetlar" },
  { id: "computers", ru: "Компьютеры", uz: "Kompyuterlar" },
  { id: "home_appliances", ru: "Бытовая техника", uz: "Maishiy texnika" },
  { id: "fashion", ru: "Одежда и обувь", uz: "Kiyim va poyabzal" },
  { id: "beauty", ru: "Красота и здоровье", uz: "Go'zallik va salomatlik" },
  { id: "kids", ru: "Детские товары", uz: "Bolalar tovarlari" },
  { id: "furniture", ru: "Мебель", uz: "Mebel" },
  { id: "home", ru: "Дом и сад", uz: "Uy va bog'" },
  { id: "construction", ru: "Стройматериалы", uz: "Qurilish materiallari" },
  { id: "auto", ru: "Авто", uz: "Avto" },
  { id: "auto_parts", ru: "Автозапчасти", uz: "Avto ehtiyot qismlar" },
  { id: "motorcycles", ru: "Мото", uz: "Moto" },
  { id: "realty_rent", ru: "Аренда недвижимости", uz: "Ko'chmas mulk ijarasi" },
  { id: "realty_sale", ru: "Продажа недвижимости", uz: "Ko'chmas mulk savdosi" },
  { id: "services", ru: "Услуги", uz: "Xizmatlar" },
  { id: "jobs", ru: "Работа", uz: "Ish" },
  { id: "hobby", ru: "Хобби и спорт", uz: "Hobbi va sport" },
  { id: "pets", ru: "Животные", uz: "Hayvonlar" },
  { id: "other", ru: "Другое", uz: "Boshqa" },
];

const CONDITIONS = [
  { id: "new", ru: "Новое", uz: "Yangi" },
  { id: "like_new", ru: "Как новое", uz: "Yangi holatga yaqin" },
  { id: "used", ru: "Б/у", uz: "Ishlatilgan" },
];

const DELIVERIES = [
  { id: "pickup", ru: "Самовывоз", uz: "O'zi olib ketish" },
  { id: "delivery", ru: "Доставка", uz: "Yetkazib berish" },
  { id: "both", ru: "Оба варианта", uz: "Ikkalasi ham" },
];

const BANNED_PATTERNS = [
  /наркот/i,
  /оруж/i,
  /порн/i,
  /казино/i,
  /betting/i,
  /giyohvand/i,
  /qurol/i,
  /porn/i,
];

const M = {
  ru: {
    btn_new: "➕ Новое объявление",
    btn_continue: "📝 Продолжить черновик",
    btn_drafts: "🗂 Черновики",
    btn_my: "📦 Мои объявления",
    btn_help: "ℹ️ Помощь",
    btn_lang: "🌐 Язык",
    btn_menu: "🧭 Меню",
    btn_app: "✨ Mini App",
    btn_favorites: "⭐ Избранное",
    btn_subscriptions: "🔔 Подписки",
    btn_wallet: "💳 Кошелек",
    btn_deals: "🛡 Сделки",
    btn_feed: "📰 Лента",
    btn_profile: "👤 Профиль",
    btn_notify: "🔕 Уведомления",
    btn_contact: "💬 Связаться с продавцом",
    btn_submit: "✅ Отправить",
    btn_restart: "✏️ Заполнить заново",
    btn_cancel: "❌ Отменить",
    btn_skip_photo: "⏭ Пропустить фото",
    btn_done_photo: "✅ Готово",
    btn_approve: "✅ Одобрить",
    btn_reject: "❌ Отклонить",
    btn_bump: "🚀 Поднять",
    btn_hide: "🙈 Скрыть",
    btn_delete: "🗑 Удалить",
    btn_repost: "♻️ Повторить",
    btn_delete_yes: "✅ Да, удалить",
    btn_back: "↩️ Назад",
    lang_select: "Выберите язык:",
    lang_switched_ru: "Язык переключен: Русский",
    lang_switched_uz: "Til o'zgartirildi: O'zbekcha",
    welcome:
      "Добро пожаловать в маркет-бот.\n\n1) Создайте объявление\n2) Бот проверит его автоматически\n3) Если нужно, отправит модератору\n4) Одобренные объявления публикуются в канале",
    help:
      "Команды:\n/menu\n/new\n/continue\n/drafts\n/my\n/feed\n/favorites\n/profile\n/notify\n/stats\n/subscribe\n/subscriptions\n/unsubscribe\n/deals\n/wallet\n/buyvip\n/topup\n/lang\n/cancel\n/skipphoto",
    menu_text:
      "Пользовательское меню:\n• Подать и управлять объявлениями\n• Смотреть ленту\n• Избранное и подписки\n• Кошелек и VIP\n• Безопасные сделки\n• Профиль и статистика",
    creating: "Начинаем создание объявления.",
    cancelled: "Создание объявления отменено.",
    continued: "Продолжаем черновик #{id}.",
    no_draft_to_continue: "Активных черновиков нет. Используйте /new.",
    draft_exists_prompt: "У вас уже есть активный черновик #{id}. Продолжить его или создать новый?",
    btn_continue_current: "▶️ Продолжить",
    btn_create_new: "➕ Новый черновик",
    drafts_header: "Ваши черновики:",
    drafts_empty: "Черновиков нет.",
    draft_deleted: "Черновик удален.",
    nothing_to_skip: "Сейчас нечего пропускать.",
    draft_missing: "Черновик не найден.",
    no_listings: "У вас пока нет объявлений.",
    my_header: "Ваши последние объявления:",
    preview_title: "Предпросмотр",
    submitted_auto: "Объявление прошло автопроверку и опубликовано в канале ✅",
    submitted_pending: "Объявление отправлено в очередь модерации. Обычно это занимает несколько минут.",
    rejected_auto: "Объявление отклонено автопроверкой: {reason}",
    reject_user: "Ваше объявление #{id} отклонено: {reason}",
    approved_user: "Ваше объявление #{id} опубликовано в канале ✅",
    mod_done: "Объявление обработано.",
    already_processed: "Уже обработано",
    start_over: "Перезапускаем заполнение карточки.",
    removed: "Черновик отменен.",
    my_manage_header: "Управление объявлениями:",
    my_item: "#{id} | {title}\nСтатус: {status} | Дата: {date}",
    my_deleted_item: "#{id} | {title} | {status} | {date}",
    my_nothing_manage: "Для этого объявления нет доступных действий.",
    action_done_bump: "Объявление поднято и снова отображается в канале.",
    action_done_hide: "Объявление скрыто из канала.",
    action_done_delete: "Объявление удалено.",
    action_done_repost: "Создан новый черновик по этому объявлению.",
    action_not_allowed: "Это действие недоступно для текущего статуса.",
    confirm_delete_line: "⚠️ Подтвердите удаление объявления.",
    photo_added: "Фото добавлено: {count}. Можете отправить еще или нажать «Готово».",
    photo_limit: "Можно добавить максимум 10 фото.",
    photo_empty_done: "Добавьте хотя бы 1 фото или нажмите «Пропустить фото».",
    notifications_on: "Уведомления включены.",
    notifications_off: "Уведомления выключены.",
    feed_empty: "Пока нет опубликованных объявлений.",
    feed_header: "Последние объявления:",
    prompts: {
      TITLE: "1/9 Введите название товара (5-80 символов).",
      DESCRIPTION: "2/9 Опишите товар (30-1000 символов): состояние, комплект, недостатки.",
      CATEGORY: "3/9 Выберите категорию:",
      PRICE: "4/9 Укажите цену цифрами, например: 350000",
      CONDITION: "5/9 Выберите состояние:",
      LOCATION: "6/9 Укажите город/район, например: Ташкент, Юнусабад",
      DELIVERY: "7/9 Выберите вариант передачи:",
      CONTACTS: "8/9 Оставьте контакт: телефон или @username",
      PHOTO: "9/9 Отправьте фото товара или нажмите «Пропустить фото».",
    },
    validation: {
      title: "Название должно быть от 5 до 80 символов.",
      description: "Описание должно быть от 30 до 1000 символов.",
      price: "Цена должна быть числом, например 350000.",
      location: "Локация должна быть от 2 до 80 символов.",
      contacts: "Контакты должны быть от 3 до 120 символов.",
    },
    listing: {
      price: "Цена",
      category: "Категория",
      condition: "Состояние",
      delivery: "Доставка",
      location: "Локация",
      contacts: "Контакты",
      description: "Описание",
      listing_id: "ID объявления",
      seller: "Продавец",
      tg_id: "Telegram ID",
      no_name: "Без имени",
      status: {
        DRAFT: "Черновик",
        PENDING: "На проверке",
        PUBLISHED: "Опубликовано",
        REJECTED: "Отклонено",
        HIDDEN: "Скрыто",
        DELETED: "Удалено",
      },
    },
  },
  uz: {
    btn_new: "➕ Yangi e'lon",
    btn_continue: "📝 Qoralamani davom ettirish",
    btn_drafts: "🗂 Qoralamalar",
    btn_my: "📦 Mening e'lonlarim",
    btn_help: "ℹ️ Yordam",
    btn_lang: "🌐 Til",
    btn_menu: "🧭 Menu",
    btn_app: "✨ Mini App",
    btn_favorites: "⭐ Saralangan",
    btn_subscriptions: "🔔 Obunalar",
    btn_wallet: "💳 Hamyon",
    btn_deals: "🛡 Bitimlar",
    btn_feed: "📰 Lenta",
    btn_profile: "👤 Profil",
    btn_notify: "🔕 Bildirishnomalar",
    btn_contact: "💬 Sotuvchi bilan bog'lanish",
    btn_submit: "✅ Yuborish",
    btn_restart: "✏️ Qayta to'ldirish",
    btn_cancel: "❌ Bekor qilish",
    btn_skip_photo: "⏭ Rasmni o'tkazib yuborish",
    btn_done_photo: "✅ Tayyor",
    btn_approve: "✅ Tasdiqlash",
    btn_reject: "❌ Rad etish",
    btn_bump: "🚀 Ko'tarish",
    btn_hide: "🙈 Yashirish",
    btn_delete: "🗑 O'chirish",
    btn_repost: "♻️ Qayta joylash",
    btn_delete_yes: "✅ Ha, o'chirish",
    btn_back: "↩️ Orqaga",
    lang_select: "Tilni tanlang:",
    lang_switched_ru: "Язык переключен: Русский",
    lang_switched_uz: "Til o'zgartirildi: O'zbekcha",
    welcome:
      "Market botga xush kelibsiz.\n\n1) E'lon yarating\n2) Bot avtomatik tekshiradi\n3) Zarur bo'lsa moderatsiyaga yuboradi\n4) Tasdiqlangan e'lon kanalga chiqadi",
    help:
      "Buyruqlar:\n/menu\n/new\n/continue\n/drafts\n/my\n/feed\n/favorites\n/profile\n/notify\n/stats\n/subscribe\n/subscriptions\n/unsubscribe\n/deals\n/wallet\n/buyvip\n/topup\n/lang\n/cancel\n/skipphoto",
    menu_text:
      "Foydalanuvchi menyusi:\n• E'lon berish va boshqarish\n• Lentani ko'rish\n• Saralangan va obunalar\n• Hamyon va VIP\n• Xavfsiz bitimlar\n• Profil va statistika",
    creating: "E'lon yaratishni boshlaymiz.",
    cancelled: "E'lon yaratish bekor qilindi.",
    continued: "#{id} qoralama davom ettirilmoqda.",
    no_draft_to_continue: "Faol qoralama yo'q. /new dan foydalaning.",
    draft_exists_prompt: "Sizda faol #{id} qoralama bor. Uni davom ettirasizmi yoki yangisini yaratasizmi?",
    btn_continue_current: "▶️ Davom ettirish",
    btn_create_new: "➕ Yangi qoralama",
    drafts_header: "Qoralamalaringiz:",
    drafts_empty: "Qoralamalar yo'q.",
    draft_deleted: "Qoralama o'chirildi.",
    nothing_to_skip: "Hozir o'tkazib yuboradigan bosqich yo'q.",
    draft_missing: "Qoralama topilmadi.",
    no_listings: "Sizda hali e'lonlar yo'q.",
    my_header: "So'nggi e'lonlaringiz:",
    preview_title: "Ko'rib chiqish",
    submitted_auto: "E'lon avtomatik tekshiruvdan o'tdi va kanalga joylandi ✅",
    submitted_pending: "E'lon moderatsiya navbatiga yuborildi. Odatda bir necha daqiqa davom etadi.",
    rejected_auto: "E'lon avtomatik tekshiruvda rad etildi: {reason}",
    reject_user: "Sizning #{id} e'loningiz rad etildi: {reason}",
    approved_user: "Sizning #{id} e'loningiz kanalga joylandi ✅",
    mod_done: "E'lon qayta ishlatildi.",
    already_processed: "Allaqachon qayta ishlangan",
    start_over: "Kartochkani qayta to'ldirishni boshlaymiz.",
    removed: "Qoralama bekor qilindi.",
    my_manage_header: "E'lonlarni boshqarish:",
    my_item: "#{id} | {title}\nHolat: {status} | Sana: {date}",
    my_deleted_item: "#{id} | {title} | {status} | {date}",
    my_nothing_manage: "Bu e'lon uchun amal mavjud emas.",
    action_done_bump: "E'lon ko'tarildi va kanalga qayta joylandi.",
    action_done_hide: "E'lon kanaldan yashirildi.",
    action_done_delete: "E'lon o'chirildi.",
    action_done_repost: "Ushbu e'lon asosida yangi qoralama yaratildi.",
    action_not_allowed: "Bu amal joriy holatda mavjud emas.",
    confirm_delete_line: "⚠️ E'lonni o'chirishni tasdiqlang.",
    photo_added: "Rasm qo'shildi: {count}. Yana yuboring yoki «Tayyor» ni bosing.",
    photo_limit: "Maksimum 10 ta rasm qo'shish mumkin.",
    photo_empty_done: "Kamida 1 ta rasm qo'shing yoki «Rasmni o'tkazib yuborish» ni bosing.",
    notifications_on: "Bildirishnomalar yoqildi.",
    notifications_off: "Bildirishnomalar o'chirildi.",
    feed_empty: "Hozircha e'lonlar yo'q.",
    feed_header: "So'nggi e'lonlar:",
    prompts: {
      TITLE: "1/9 Mahsulot nomini kiriting (5-80 belgi).",
      DESCRIPTION: "2/9 Mahsulotni tasvirlang (30-1000 belgi): holati, komplekt, kamchiliklar.",
      CATEGORY: "3/9 Kategoriyani tanlang:",
      PRICE: "4/9 Narxni raqamlarda kiriting, masalan: 350000",
      CONDITION: "5/9 Holatini tanlang:",
      LOCATION: "6/9 Shahar/tuman kiriting, masalan: Toshkent, Yunusobod",
      DELIVERY: "7/9 Topshirish usulini tanlang:",
      CONTACTS: "8/9 Aloqa qoldiring: telefon yoki @username",
      PHOTO: "9/9 Mahsulot rasmini yuboring yoki «Rasmni o'tkazib yuborish» tugmasini bosing.",
    },
    validation: {
      title: "Nomi 5 dan 80 belgigacha bo'lishi kerak.",
      description: "Tavsif 30 dan 1000 belgigacha bo'lishi kerak.",
      price: "Narx raqam bo'lishi kerak, masalan 350000.",
      location: "Manzil 2 dan 80 belgigacha bo'lishi kerak.",
      contacts: "Kontakt 3 dan 120 belgigacha bo'lishi kerak.",
    },
    listing: {
      price: "Narx",
      category: "Kategoriya",
      condition: "Holat",
      delivery: "Yetkazish",
      location: "Manzil",
      contacts: "Kontakt",
      description: "Tavsif",
      listing_id: "E'lon ID",
      seller: "Sotuvchi",
      tg_id: "Telegram ID",
      no_name: "Nomsiz",
      status: {
        DRAFT: "Qoralama",
        PENDING: "Tekshiruvda",
        PUBLISHED: "Joylangan",
        REJECTED: "Rad etilgan",
        HIDDEN: "Yashirilgan",
        DELETED: "O'chirilgan",
      },
    },
  },
};

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, JSON.stringify({}, null, 2));
  if (!fs.existsSync(LISTINGS_FILE)) fs.writeFileSync(LISTINGS_FILE, JSON.stringify({ seq: 1, items: [] }, null, 2));
  if (!fs.existsSync(ESCROWS_FILE)) fs.writeFileSync(ESCROWS_FILE, JSON.stringify({ seq: 1, items: [] }, null, 2));
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function loadUsers() {
  return readJson(USERS_FILE, {});
}

function saveUsers(users) {
  writeJson(USERS_FILE, users);
}

function loadListings() {
  return readJson(LISTINGS_FILE, { seq: 1, items: [] });
}

function saveListings(payload) {
  writeJson(LISTINGS_FILE, payload);
}

function loadEscrows() {
  return readJson(ESCROWS_FILE, { seq: 1, items: [] });
}

function saveEscrows(payload) {
  writeJson(ESCROWS_FILE, payload);
}

function safeLang(raw) {
  return raw === "uz" ? "uz" : "ru";
}

function detectLang(code) {
  return String(code || "").toLowerCase().startsWith("uz") ? "uz" : "ru";
}

function t(lang, key, vars = {}) {
  const keys = key.split(".");
  let cur = M[safeLang(lang)];
  for (const k of keys) cur = cur?.[k];
  if (typeof cur !== "string") return key;
  let out = cur;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

function ensureUserState(user) {
  const users = loadUsers();
  if (!users[user.id]) {
    users[user.id] = {
      id: user.id,
      username: user.username || null,
      fullName: `${user.first_name || ""} ${user.last_name || ""}`.trim(),
      lang: detectLang(user.language_code),
      state: { step: null, draftId: null },
      favorites: [],
      subscriptions: [],
      subSeq: 1,
      balance: 0,
      notificationsEnabled: true,
      createdAt: new Date().toISOString(),
    };
    saveUsers(users);
  }
  return users[user.id];
}

function updateUserState(userId, partial) {
  const users = loadUsers();
  users[userId] = users[userId] || { state: {} };
  users[userId].state = { ...(users[userId].state || {}), ...partial };
  saveUsers(users);
}

function setUserLang(userId, lang) {
  const users = loadUsers();
  users[userId] = users[userId] || {};
  users[userId].lang = safeLang(lang);
  saveUsers(users);
}

function userLangById(userId) {
  const users = loadUsers();
  return safeLang(users[userId]?.lang);
}

function findListingById(id) {
  return loadListings().items.find((x) => x.id === id);
}

function updateListing(id, mutateFn) {
  const listings = loadListings();
  const idx = listings.items.findIndex((x) => x.id === id);
  if (idx === -1) return null;
  listings.items[idx] = mutateFn(listings.items[idx]);
  saveListings(listings);
  return listings.items[idx];
}

function createDraft(owner) {
  const listings = loadListings();
  const nextId = listings.seq++;
  const draft = {
    id: nextId,
    ownerId: owner.id,
    ownerUsername: owner.username || null,
    ownerFullName: `${owner.first_name || ""} ${owner.last_name || ""}`.trim(),
    ownerLang: detectLang(owner.language_code),
    title: null,
    description: null,
    categoryId: null,
    price: null,
    conditionId: null,
    location: null,
    deliveryId: null,
    contacts: null,
    photoFileIds: [],
    photoFileId: null,
    status: LISTING_STATUSES.DRAFT,
    moderatorComment: null,
    channelMessageIds: [],
    channelMessageId: null,
    moderationMeta: null,
    ctaVariant: Math.random() < 0.5 ? "A" : "B",
    stats: { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0 },
    promotedUntil: null,
    vipPinnedMessageId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  listings.items.push(draft);
  saveListings(listings);
  return draft;
}

function latestDraftByOwner(ownerId) {
  const drafts = loadListings()
    .items.filter((x) => Number(x.ownerId) === Number(ownerId) && x.status === LISTING_STATUSES.DRAFT)
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));
  return drafts[0] || null;
}

function getPhotoIds(listing) {
  if (Array.isArray(listing.photoFileIds)) return listing.photoFileIds.filter(Boolean);
  if (listing.photoFileId) return [listing.photoFileId];
  return [];
}

function draftStepFromListing(listing) {
  if (!listing?.title) return "TITLE";
  if (!listing?.description) return "DESCRIPTION";
  if (!(listing?.categoryId || listing?.category)) return "CATEGORY";
  if (!listing?.price) return "PRICE";
  if (!(listing?.conditionId || listing?.condition)) return "CONDITION";
  if (!listing?.location) return "LOCATION";
  if (!(listing?.deliveryId || listing?.delivery)) return "DELIVERY";
  if (!listing?.contacts) return "CONTACTS";
  return "PREVIEW";
}

function draftStepLabel(step, lang) {
  const l = safeLang(lang);
  if (l === "uz") {
    const map = {
      TITLE: "sarlavha",
      DESCRIPTION: "tavsif",
      CATEGORY: "kategoriya",
      PRICE: "narx",
      CONDITION: "holat",
      LOCATION: "joylashuv",
      DELIVERY: "yetkazish",
      CONTACTS: "kontakt",
      PHOTO: "rasm",
      PREVIEW: "ko'rib chiqish",
    };
    return map[step] || step;
  }
  const map = {
    TITLE: "название",
    DESCRIPTION: "описание",
    CATEGORY: "категория",
    PRICE: "цена",
    CONDITION: "состояние",
    LOCATION: "локация",
    DELIVERY: "доставка",
    CONTACTS: "контакты",
    PHOTO: "фото",
    PREVIEW: "предпросмотр",
  };
  return map[step] || step;
}

function getChannelMessageIds(listing) {
  if (Array.isArray(listing.channelMessageIds)) return listing.channelMessageIds.filter((x) => Number.isFinite(Number(x)));
  if (Number.isFinite(Number(listing.channelMessageId))) return [listing.channelMessageId];
  return [];
}

function updateUser(userId, mutateFn) {
  const users = loadUsers();
  users[userId] = users[userId] || {};
  users[userId] = mutateFn(users[userId]);
  saveUsers(users);
  return users[userId];
}

function isFavorite(userId, listingId) {
  const users = loadUsers();
  const fav = users[userId]?.favorites || [];
  return fav.includes(listingId);
}

function toggleFavorite(userId, listingId) {
  return updateUser(userId, (u) => {
    const favorites = Array.isArray(u.favorites) ? [...u.favorites] : [];
    const idx = favorites.indexOf(listingId);
    if (idx >= 0) favorites.splice(idx, 1);
    else favorites.push(listingId);
    return { ...u, favorites };
  });
}

function incrementListingStats(listingId, key, by = 1) {
  return updateListing(listingId, (item) => {
    const stats = { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0, ...(item.stats || {}) };
    stats[key] = (stats[key] || 0) + by;
    return { ...item, stats, updatedAt: new Date().toISOString() };
  });
}

function matchesSubscription(listing, sub) {
  const q = String(sub.q || "").toLowerCase();
  const hay = `${listing.title || ""} ${listing.description || ""}`.toLowerCase();
  if (q && !hay.includes(q)) return false;
  if (sub.city && !String(listing.location || "").toLowerCase().includes(String(sub.city).toLowerCase())) return false;
  const price = Number(listing.price || 0);
  if (Number.isFinite(sub.maxPrice) && price > sub.maxPrice) return false;
  return true;
}

async function notifySubscribers(listing) {
  const users = loadUsers();
  for (const id of Object.keys(users)) {
    const uid = Number(id);
    if (uid === listing.ownerId) continue;
    if (users[id]?.notificationsEnabled === false) continue;
    const subs = Array.isArray(users[id]?.subscriptions) ? users[id].subscriptions : [];
    const hit = subs.find((s) => matchesSubscription(listing, s));
    if (!hit) continue;
    const lang = safeLang(users[id]?.lang);
    try {
      await bot.api.sendMessage(uid, `${t(lang, "btn_new")} 🔔\n#${listing.id} ${listing.title}\n${formatMoney(listing.price, lang)} | ${listing.location}`);
    } catch {}
  }
}

function labelById(list, id, lang) {
  return list.find((x) => x.id === id)?.[safeLang(lang)] || id || "-";
}

function sanitizeTag(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-zа-я0-9_]/gi, "");
}

function formatMoney(value, lang) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value || "-");
  return safeLang(lang) === "uz"
    ? `${new Intl.NumberFormat("uz-UZ").format(num)} so'm`
    : `${new Intl.NumberFormat("ru-RU").format(num)} сум`;
}

function listingText(listing, lang, opts = { withModeration: false }) {
  const category = labelById(CATEGORIES, listing.categoryId || listing.category, lang);
  const condition = labelById(CONDITIONS, listing.conditionId || listing.condition, lang);
  const delivery = labelById(DELIVERIES, listing.deliveryId || listing.delivery, lang);
  const lines = [
    `🛍 <b>${listing.title}</b>`,
    "",
    `💰 <b>${t(lang, "listing.price")}:</b> ${formatMoney(listing.price, lang)}`,
    `📂 <b>${t(lang, "listing.category")}:</b> ${category}`,
    `📦 <b>${t(lang, "listing.condition")}:</b> ${condition}`,
    `🚚 <b>${t(lang, "listing.delivery")}:</b> ${delivery}`,
    `📍 <b>${t(lang, "listing.location")}:</b> ${listing.location}`,
    `📞 <b>${t(lang, "listing.contacts")}:</b> ${listing.contacts}`,
    "",
    `<b>${t(lang, "listing.description")}:</b>`,
    listing.description,
    "",
    `#market #${sanitizeTag(category)} #${sanitizeTag(condition)} #${sanitizeTag(listing.location)}`,
  ];

  if (opts.withModeration) {
    lines.push("");
    lines.push(`<b>${t("ru", "listing.listing_id")}:</b> #${listing.id}`);
    lines.push(`<b>${t("ru", "listing.seller")}:</b> ${listing.ownerFullName || t(lang, "listing.no_name")} (@${listing.ownerUsername || "-"})`);
    lines.push(`<b>${t("ru", "listing.tg_id")}:</b> <code>${listing.ownerId}</code>`);
    lines.push(`<b>AutoCheck:</b> ${listing.moderationMeta?.action || "-"}`);
    if (listing.moderationMeta?.reason) lines.push(`<b>Reason:</b> ${listing.moderationMeta.reason}`);
  }
  return lines.join("\n");
}

function mainKeyboard(lang) {
  const kb = new Keyboard()
    .text(t(lang, "btn_new"))
    .text(t(lang, "btn_continue"))
    .text(t(lang, "btn_drafts"))
    .row()
    .text(t(lang, "btn_my"))
    .row()
    .text(t(lang, "btn_feed"))
    .text(t(lang, "btn_favorites"))
    .row()
    .text(t(lang, "btn_subscriptions"))
    .text(t(lang, "btn_deals"))
    .row()
    .text(t(lang, "btn_wallet"))
    .text(t(lang, "btn_profile"))
    .row()
    .text(t(lang, "btn_notify"))
    .text(t(lang, "btn_lang"))
    .row()
    .text(t(lang, "btn_help"))
    .text(t(lang, "btn_menu"))
    .resized();
  if (WEBAPP_URL_SAFE) kb.row().webApp(t(lang, "btn_app"), WEBAPP_URL_SAFE);
  return kb;
}

function languageKeyboard() {
  return new InlineKeyboard().text("Русский", "lang:ru").text("O'zbekcha", "lang:uz");
}

function buildGridKeyboard(prefix, options, lang, perRow) {
  const kb = new InlineKeyboard();
  options.forEach((item, i) => {
    kb.text(item[lang], `${prefix}:${item.id}`);
    if ((i + 1) % perRow === 0) kb.row();
  });
  return kb;
}

function categoryKeyboard(lang) {
  return buildGridKeyboard("cat", CATEGORIES, safeLang(lang), 2);
}

function conditionKeyboard(lang) {
  return buildGridKeyboard("cond", CONDITIONS, safeLang(lang), 2);
}

function deliveryKeyboard(lang) {
  return buildGridKeyboard("del", DELIVERIES, safeLang(lang), 1);
}

const EDITABLE_STEPS = ["TITLE", "DESCRIPTION", "CATEGORY", "PRICE", "CONDITION", "LOCATION", "DELIVERY", "CONTACTS", "PHOTO"];

const EDIT_STEP_LABELS = {
  ru: {
    TITLE: "Название",
    DESCRIPTION: "Описание",
    CATEGORY: "Категория",
    PRICE: "Цена",
    CONDITION: "Состояние",
    LOCATION: "Локация",
    DELIVERY: "Доставка",
    CONTACTS: "Контакты",
    PHOTO: "Фото",
  },
  uz: {
    TITLE: "Sarlavha",
    DESCRIPTION: "Tavsif",
    CATEGORY: "Kategoriya",
    PRICE: "Narx",
    CONDITION: "Holat",
    LOCATION: "Joylashuv",
    DELIVERY: "Yetkazish",
    CONTACTS: "Kontakt",
    PHOTO: "Rasm",
  },
};

function editStepLabel(step, lang) {
  const l = safeLang(lang);
  return EDIT_STEP_LABELS[l]?.[step] || step;
}

function previewActionKeyboard(listing, lang) {
  const kb = new InlineKeyboard().text(t(lang, "btn_submit"), `submit:${listing.id}`).row();
  EDITABLE_STEPS.forEach((step, i) => {
    kb.text(`✏️ ${editStepLabel(step, lang)}`, `edit:${listing.id}:${step}`);
    if ((i + 1) % 2 === 0) kb.row();
  });
  kb.row().text(t(lang, "btn_restart"), `restart:${listing.id}`).text(t(lang, "btn_cancel"), `cancel:${listing.id}`);
  return kb;
}

function nextStep(step) {
  const i = FLOW.indexOf(step);
  if (i === -1 || i === FLOW.length - 1) return null;
  return FLOW[i + 1];
}

function statusLabel(status, lang) {
  return t(lang, `listing.status.${status}`) || status;
}

async function promptByStep(ctx, lang, step) {
  if (step === "CATEGORY") return ctx.reply(t(lang, "prompts.CATEGORY"), { reply_markup: categoryKeyboard(lang) });
  if (step === "CONDITION") return ctx.reply(t(lang, "prompts.CONDITION"), { reply_markup: conditionKeyboard(lang) });
  if (step === "DELIVERY") return ctx.reply(t(lang, "prompts.DELIVERY"), { reply_markup: deliveryKeyboard(lang) });
  if (step === "PHOTO") {
    return ctx.reply(t(lang, "prompts.PHOTO"), {
      reply_markup: new InlineKeyboard()
        .text(t(lang, "btn_skip_photo"), "skip_photo")
        .text(t(lang, "btn_done_photo"), "done_photo"),
    });
  }
  return ctx.reply(t(lang, `prompts.${step}`));
}

function evaluateAutoModeration(listing) {
  const combined = `${listing.title || ""}\n${listing.description || ""}`;
  if (BANNED_PATTERNS.some((re) => re.test(combined))) {
    return { action: "reject", reason: "Запрещенный контент / Taqiqlangan kontent" };
  }

  const price = Number(listing.price);
  if (!Number.isFinite(price) || price < 100) return { action: "manual", reason: "Сомнительная цена" };
  if (price > 5000000000) return { action: "manual", reason: "Высокая цена, нужна проверка" };
  if ((listing.title || "").replace(/\s/g, "").length < 5) return { action: "reject", reason: "Слишком короткий заголовок" };
  if (getPhotoIds(listing).length === 0) return { action: "manual", reason: "Без фото" };

  const listings = loadListings().items;
  const recentCount = listings.filter((x) => x.ownerId === listing.ownerId && Date.now() - Date.parse(x.createdAt) < 15 * 60 * 1000).length;
  if (recentCount > 5) return { action: "manual", reason: "Частая публикация" };
  const duplicate = listings.find(
    (x) =>
      x.id !== listing.id &&
      x.ownerId === listing.ownerId &&
      String(x.title || "").trim().toLowerCase() === String(listing.title || "").trim().toLowerCase() &&
      String(x.price || "") === String(listing.price || "") &&
      Date.now() - Date.parse(x.createdAt) < 24 * 60 * 60 * 1000
  );
  if (duplicate) return { action: "manual", reason: "Похоже на дубликат" };

  return { action: "approve", reason: "Автопроверка пройдена" };
}

async function sendPreview(ctx, listing, lang) {
  const kb = previewActionKeyboard(listing, lang);
  const caption = `${t(lang, "preview_title")}:\n\n${listingText(listing, lang)}`;
  const photos = getPhotoIds(listing);
  if (photos.length > 1) {
    await ctx.replyWithMediaGroup(
      photos.map((id, i) => ({
        type: "photo",
        media: id,
        caption: i === 0 ? caption : undefined,
        parse_mode: i === 0 ? "HTML" : undefined,
      }))
    );
    await ctx.reply(t(lang, "preview_title"), { reply_markup: kb });
  } else if (photos.length === 1) {
    await ctx.replyWithPhoto(photos[0], { caption, parse_mode: "HTML", reply_markup: kb });
  } else {
    await ctx.reply(caption, { parse_mode: "HTML", reply_markup: kb });
  }
}

async function pushToModeration(listing) {
  if (!MODERATOR_CHAT_ID) return false;
  const kb = new InlineKeyboard()
    .text(t("ru", "btn_approve"), `mod:approve:${listing.id}`)
    .row()
    .text("🚫 Спам", `mod:reject:${listing.id}:spam`)
    .text("🧪 Фейк", `mod:reject:${listing.id}:fake`)
    .row()
    .text("⛔ Запрещено", `mod:reject:${listing.id}:forbidden`);
  const text = listingText(listing, "ru", { withModeration: true });
  const photos = getPhotoIds(listing);
  if (photos.length > 1) {
    await bot.api.sendMediaGroup(
      MODERATOR_CHAT_ID,
      photos.map((id, i) => ({
        type: "photo",
        media: id,
        caption: i === 0 ? text : undefined,
        parse_mode: i === 0 ? "HTML" : undefined,
      }))
    );
    await bot.api.sendMessage(MODERATOR_CHAT_ID, `Модерация #${listing.id}`, { reply_markup: kb });
  } else if (photos.length === 1) {
    await bot.api.sendPhoto(MODERATOR_CHAT_ID, photos[0], { caption: text, parse_mode: "HTML", reply_markup: kb });
  } else {
    await bot.api.sendMessage(MODERATOR_CHAT_ID, text, { parse_mode: "HTML", reply_markup: kb });
  }
  return true;
}

async function publishToChannel(listing, lang) {
  const cta = listing.ctaVariant === "B" ? "⚡ Быстрый отклик" : t(lang, "btn_contact");
  const kb = new InlineKeyboard()
    .text(cta, `post:contact:${listing.id}`)
    .text("⭐", `post:fav:${listing.id}`)
    .row()
    .text("🛡 Сделка", `post:deal:${listing.id}`);
  const text = listingText(listing, lang);
  const photos = getPhotoIds(listing);
  if (photos.length > 1) {
    const album = await bot.api.sendMediaGroup(
      CHANNEL_ID,
      photos.map((id, i) => ({
        type: "photo",
        media: id,
        caption: i === 0 ? text : undefined,
        parse_mode: i === 0 ? "HTML" : undefined,
      }))
    );
    const contact = await bot.api.sendMessage(CHANNEL_ID, t(lang, "btn_contact"), { reply_markup: kb });
    return { message_ids: [...album.map((x) => x.message_id), contact.message_id] };
  }
  if (photos.length === 1) {
    const msg = await bot.api.sendPhoto(CHANNEL_ID, photos[0], { caption: text, parse_mode: "HTML", reply_markup: kb });
    return { message_ids: [msg.message_id] };
  }
  const msg = await bot.api.sendMessage(CHANNEL_ID, text, { parse_mode: "HTML", reply_markup: kb });
  return { message_ids: [msg.message_id] };
}

async function safeDeleteFromChannel(messageIds) {
  const ids = Array.isArray(messageIds) ? messageIds : [messageIds];
  if (!ids.filter(Boolean).length) return true;
  let ok = true;
  for (const id of ids) {
    try {
      await bot.api.deleteMessage(CHANNEL_ID, id);
    } catch {
      ok = false;
    }
  }
  return ok;
}

async function safePinInChannel(messageId) {
  if (!messageId) return false;
  try {
    await bot.api.pinChatMessage(CHANNEL_ID, messageId, { disable_notification: true });
    return true;
  } catch {
    return false;
  }
}

async function safeUnpinInChannel(messageId) {
  if (!messageId) return false;
  try {
    await bot.api.unpinChatMessage(CHANNEL_ID, messageId);
    return true;
  } catch {
    return false;
  }
}

function isVipActive(listing) {
  if (!listing?.promotedUntil) return false;
  return Date.parse(listing.promotedUntil) > Date.now();
}

async function runVipExpirySweep() {
  const listings = loadListings();
  let changed = false;
  for (let i = 0; i < listings.items.length; i++) {
    const item = listings.items[i];
    if (!item.promotedUntil) continue;
    if (Date.parse(item.promotedUntil) > Date.now()) continue;
    await safeUnpinInChannel(item.vipPinnedMessageId || item.channelMessageId);
    listings.items[i] = {
      ...item,
      promotedUntil: null,
      vipPinnedMessageId: null,
      updatedAt: new Date().toISOString(),
    };
    changed = true;
  }
  if (changed) saveListings(listings);
}

function startVipWatcher() {
  setInterval(() => {
    runVipExpirySweep().catch(() => {});
  }, 60 * 1000);
}

function listingManageKeyboard(listing, lang) {
  if (listing.status === LISTING_STATUSES.DELETED) return null;
  const kb = new InlineKeyboard();

  if (listing.status === LISTING_STATUSES.PUBLISHED) {
    kb.text(t(lang, "btn_bump"), `my:bump:${listing.id}`)
      .text(t(lang, "btn_hide"), `my:hide:${listing.id}`)
      .row()
      .text("⭐ VIP 24h", `my:vip:${listing.id}`)
      .row()
      .text(t(lang, "btn_repost"), `my:repost:${listing.id}`)
      .row()
      .text(t(lang, "btn_delete"), `my:delete:${listing.id}`);
    return kb;
  }

  if (listing.status === LISTING_STATUSES.HIDDEN) {
    kb.text(t(lang, "btn_bump"), `my:bump:${listing.id}`)
      .text("⭐ VIP 24h", `my:vip:${listing.id}`)
      .row()
      .text(t(lang, "btn_repost"), `my:repost:${listing.id}`)
      .row()
      .text(t(lang, "btn_delete"), `my:delete:${listing.id}`);
    return kb;
  }

  if (listing.status === LISTING_STATUSES.REJECTED) {
    kb.text("🔁 На повторную модерацию", `my:resubmit:${listing.id}`)
      .row()
      .text(t(lang, "btn_repost"), `my:repost:${listing.id}`)
      .row()
      .text(t(lang, "btn_delete"), `my:delete:${listing.id}`);
    return kb;
  }

  kb.text(t(lang, "btn_delete"), `my:delete:${listing.id}`);
  return kb;
}

function listingDeleteConfirmKeyboard(listing, lang) {
  return new InlineKeyboard()
    .text(t(lang, "btn_delete_yes"), `my:delete_confirm:${listing.id}`)
    .row()
    .text(t(lang, "btn_back"), `my:delete_back:${listing.id}`);
}

function listingCardText(listing, lang, confirmDelete = false) {
  const key = listing.status === LISTING_STATUSES.DELETED ? "my_deleted_item" : "my_item";
  const base = t(lang, key, {
    id: listing.id,
    title: listing.title || "-",
    status: statusLabel(listing.status, lang),
    date: listing.createdAt.slice(0, 10),
  });
  if (!confirmDelete) return base;
  return `${base}\n\n${t(lang, "confirm_delete_line")}`;
}

async function refreshListingCard(ctx, listing, lang, confirmDelete = false) {
  const text = listingCardText(listing, lang, confirmDelete);
  const replyMarkup = confirmDelete ? listingDeleteConfirmKeyboard(listing, lang) : listingManageKeyboard(listing, lang);
  try {
    await ctx.editMessageText(text, { reply_markup: replyMarkup || undefined });
  } catch {
    // Ignore message editing errors (e.g. old message not editable) and continue silently.
  }
}

function cloneListingToDraft(owner, source) {
  const sourcePhotos = getPhotoIds(source);
  const draft = createDraft(owner);
  return updateListing(draft.id, (item) => ({
    ...item,
    title: source.title,
    description: source.description,
    categoryId: source.categoryId || source.category || null,
    price: source.price,
    conditionId: source.conditionId || source.condition || null,
    location: source.location,
    deliveryId: source.deliveryId || source.delivery || null,
    contacts: source.contacts,
    photoFileIds: sourcePhotos,
    photoFileId: sourcePhotos[0] || null,
    status: LISTING_STATUSES.DRAFT,
    moderatorComment: null,
    channelMessageIds: [],
    channelMessageId: null,
    moderationMeta: null,
    updatedAt: new Date().toISOString(),
  }));
}

async function processSubmission(ctx, listing) {
  const lang = userLangById(listing.ownerId);
  const mode = AUTO_APPROVE_MODE;
  let moderation = { action: "manual", reason: "manual mode" };

  if (mode === "auto") moderation = { action: "approve", reason: "AUTO_APPROVE_MODE=auto" };
  else if (mode === "manual") moderation = { action: "manual", reason: "AUTO_APPROVE_MODE=manual" };
  else moderation = evaluateAutoModeration(listing);

  const pending = updateListing(listing.id, (item) => ({
    ...item,
    status: LISTING_STATUSES.PENDING,
    moderationMeta: moderation,
    updatedAt: new Date().toISOString(),
  }));
  if (!pending) return;

  if (moderation.action === "approve") {
    const posted = await publishToChannel(pending, lang);
    const published = updateListing(listing.id, (item) => ({
      ...item,
      status: LISTING_STATUSES.PUBLISHED,
      channelMessageIds: posted.message_ids,
      channelMessageId: posted.message_ids[0] || null,
      stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
      updatedAt: new Date().toISOString(),
    }));
    if (published) await notifySubscribers(published);
    await ctx.reply(t(lang, "submitted_auto"), { reply_markup: mainKeyboard(lang) });
    return;
  }

  if (moderation.action === "reject") {
    updateListing(listing.id, (item) => ({
      ...item,
      status: LISTING_STATUSES.REJECTED,
      moderatorComment: moderation.reason,
      updatedAt: new Date().toISOString(),
    }));
    await ctx.reply(t(lang, "rejected_auto", { reason: moderation.reason }), { reply_markup: mainKeyboard(lang) });
    return;
  }

  const sent = await pushToModeration(pending);
  if (sent) {
    await ctx.reply(t(lang, "submitted_pending"), { reply_markup: mainKeyboard(lang) });
    return;
  }

  const posted = await publishToChannel(pending, lang);
  const published = updateListing(listing.id, (item) => ({
    ...item,
    status: LISTING_STATUSES.PUBLISHED,
    channelMessageIds: posted.message_ids,
    channelMessageId: posted.message_ids[0] || null,
    stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
    updatedAt: new Date().toISOString(),
  }));
  if (published) await notifySubscribers(published);
  await ctx.reply(t(lang, "submitted_auto"), { reply_markup: mainKeyboard(lang) });
}

async function startNewDraftCreation(ctx, user) {
  const lang = user.lang;
  const draft = createDraft(ctx.from);
  updateUserState(user.id, { step: "TITLE", draftId: draft.id });
  await ctx.reply(t(lang, "creating"), { reply_markup: mainKeyboard(lang) });
  await promptByStep(ctx, lang, "TITLE");
}

async function beginCreation(ctx, user) {
  const lang = user.lang;
  const draft = latestDraftByOwner(user.id);
  if (!draft) return startNewDraftCreation(ctx, user);
  const kb = new InlineKeyboard()
    .text(t(lang, "btn_continue_current"), `new:continue:${draft.id}`)
    .row()
    .text(t(lang, "btn_create_new"), "new:create");
  await ctx.reply(t(lang, "draft_exists_prompt", { id: draft.id }), { reply_markup: kb });
}

async function continueCreation(ctx, user) {
  const lang = user.lang;
  const draft = latestDraftByOwner(user.id);
  if (!draft) return ctx.reply(t(lang, "no_draft_to_continue"));
  const step = draftStepFromListing(draft);
  updateUserState(user.id, { step, draftId: draft.id });
  await ctx.reply(t(lang, "continued", { id: draft.id }), { reply_markup: mainKeyboard(lang) });
  if (step === "PREVIEW") {
    await sendPreview(ctx, draft, lang);
    return;
  }
  await promptByStep(ctx, lang, step);
}

async function continueCreationById(ctx, user, draftId) {
  const lang = user.lang;
  const draft = findListingById(Number(draftId));
  if (!draft || Number(draft.ownerId) !== Number(user.id) || draft.status !== LISTING_STATUSES.DRAFT) {
    return ctx.reply(t(lang, "draft_missing"));
  }
  const step = draftStepFromListing(draft);
  updateUserState(user.id, { step, draftId: draft.id });
  await ctx.reply(t(lang, "continued", { id: draft.id }), { reply_markup: mainKeyboard(lang) });
  if (step === "PREVIEW") {
    await sendPreview(ctx, draft, lang);
    return;
  }
  await promptByStep(ctx, lang, step);
}

function draftSummaryText(draft, lang) {
  const step = draftStepFromListing(draft);
  const stepText = step === "PREVIEW" ? (safeLang(lang) === "uz" ? "Yuborishga tayyor" : "Готов к отправке") : `${safeLang(lang) === "uz" ? "Keyingi qadam" : "Следующий шаг"}: ${draftStepLabel(step, lang)}`;
  const title = String(draft.title || (safeLang(lang) === "uz" ? "Nomsiz" : "Без названия"));
  const price = draft.price ? formatMoney(draft.price, lang) : "-";
  const updated = String(draft.updatedAt || draft.createdAt || "").replace("T", " ").slice(0, 16);
  return `#${draft.id} | ${title}\n${stepText}\n${safeLang(lang) === "uz" ? "Narx" : "Цена"}: ${price} | ${safeLang(lang) === "uz" ? "Yangilangan" : "Обновлен"}: ${updated}`;
}

async function sendDrafts(ctx, user) {
  const lang = user.lang;
  const drafts = loadListings()
    .items.filter((x) => Number(x.ownerId) === Number(user.id) && x.status === LISTING_STATUSES.DRAFT)
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0));

  if (!drafts.length) return ctx.reply(t(lang, "drafts_empty"));
  await ctx.reply(t(lang, "drafts_header"));
  for (const draft of drafts.slice(0, 12)) {
    const kb = new InlineKeyboard().text("▶️ Открыть", `dr:open:${draft.id}`).text("🗑", `dr:del:${draft.id}`);
    await ctx.reply(draftSummaryText(draft, lang), { reply_markup: kb });
  }
}

async function sendMyListings(ctx, user) {
  const lang = user.lang;
  const listings = loadListings().items.filter((x) => x.ownerId === user.id);
  if (!listings.length) return ctx.reply(t(lang, "no_listings"));
  const items = listings.slice(-10).reverse();
  await ctx.reply(t(lang, "my_manage_header"));
  for (const x of items) {
    const text = listingCardText(x, lang, false);
    const kb = listingManageKeyboard(x, lang);
    await ctx.reply(text, kb ? { reply_markup: kb } : undefined);
  }
}

async function sendFavorites(ctx, user) {
  return sendFavoritesPage(ctx, user, 0, false);
}

function parseSub(text) {
  const [q, maxPriceRaw, city] = String(text || "").split("|").map((x) => x.trim());
  const maxPrice = Number(maxPriceRaw);
  return { q: q || "", maxPrice: Number.isFinite(maxPrice) ? maxPrice : null, city: city || "" };
}

function favoritesView(user, page = 0, pageSize = 5) {
  const lang = user.lang;
  const favIds = Array.isArray(user.favorites) ? user.favorites : [];
  const all = loadListings().items;
  const items = all.filter((x) => favIds.includes(x.id) && x.status === LISTING_STATUSES.PUBLISHED).reverse();
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const p = Math.max(0, Math.min(page, totalPages - 1));
  const slice = items.slice(p * pageSize, p * pageSize + pageSize);
  const text = slice.length
    ? slice.map((x) => `#${x.id} | ${x.title} | ${formatMoney(x.price, lang)} | ${x.location}`).join("\n")
    : "Избранное пусто";
  const kb = new InlineKeyboard();
  kb.text("◀️", `favp:${Math.max(0, p - 1)}`).text(`${p + 1}/${totalPages}`, "noop").text("▶️", `favp:${Math.min(totalPages - 1, p + 1)}`);
  return { text, kb, page: p, totalPages };
}

async function sendFavoritesPage(ctx, user, page = 0, edit = false) {
  const view = favoritesView(user, page, 5);
  if (edit) {
    try {
      await ctx.editMessageText(view.text, { reply_markup: view.kb });
      return;
    } catch {}
  }
  await ctx.reply(view.text, { reply_markup: view.kb });
}

function subscriptionsView(user, page = 0, pageSize = 5) {
  const subs = Array.isArray(user.subscriptions) ? user.subscriptions : [];
  const totalPages = Math.max(1, Math.ceil(subs.length / pageSize));
  const p = Math.max(0, Math.min(page, totalPages - 1));
  const slice = subs.slice(p * pageSize, p * pageSize + pageSize);
  const text = slice.length
    ? slice.map((s) => `#${s.id} q=${s.q || "-"} max=${s.maxPrice || "-"} city=${s.city || "-"}`).join("\n")
    : "Подписок нет";
  const kb = new InlineKeyboard();
  for (const s of slice) kb.text(`🗑 #${s.id}`, `subrm:${s.id}`).row();
  kb.text("◀️", `subp:${Math.max(0, p - 1)}`).text(`${p + 1}/${totalPages}`, "noop").text("▶️", `subp:${Math.min(totalPages - 1, p + 1)}`);
  return { text, kb, page: p, totalPages };
}

async function sendSubscriptionsPage(ctx, user, page = 0, edit = false) {
  const view = subscriptionsView(user, page, 5);
  if (edit) {
    try {
      await ctx.editMessageText(view.text, { reply_markup: view.kb });
      return;
    } catch {}
  }
  await ctx.reply(view.text, { reply_markup: view.kb });
}

async function sendFeed(ctx, user) {
  const lang = user.lang;
  const items = loadListings().items.filter((x) => x.status === LISTING_STATUSES.PUBLISHED).slice(-10).reverse();
  if (!items.length) return ctx.reply(t(lang, "feed_empty"));
  const rows = items.map((x) => `#${x.id} | ${x.title} | ${formatMoney(x.price, lang)} | ${x.location}`);
  return ctx.reply([t(lang, "feed_header"), ...rows].join("\n"));
}

async function sendProfile(ctx, user) {
  const listings = loadListings().items.filter((x) => x.ownerId === user.id);
  const published = listings.filter((x) => x.status === LISTING_STATUSES.PUBLISHED).length;
  const favorites = Array.isArray(user.favorites) ? user.favorites.length : 0;
  const subs = Array.isArray(user.subscriptions) ? user.subscriptions.length : 0;
  const deals = loadEscrows().items.filter((x) => x.buyerId === user.id || x.sellerId === user.id).length;
  const notify = user.notificationsEnabled === false ? "OFF" : "ON";
  return ctx.reply(
    `ID: ${user.id}\nБаланс: ${Number(user.balance || 0)} ⭐\nОбъявлений: ${listings.length}\nОпубликовано: ${published}\nИзбранное: ${favorites}\nПодписки: ${subs}\nСделки: ${deals}\nУведомления: ${notify}`
  );
}

async function sendDeals(ctx, user) {
  const escrows = loadEscrows().items.filter((x) => x.buyerId === user.id || x.sellerId === user.id).slice(-20).reverse();
  if (!escrows.length) return ctx.reply("Сделок пока нет");
  const rows = escrows.map((d) => `#${d.id} listing:${d.listingId} status:${d.status}`);
  return ctx.reply(rows.join("\n"));
}

async function sendWallet(ctx, user) {
  return ctx.reply(`Баланс: ${Number(user.balance || 0)} ⭐\nVIP 24h закреп: ${VIP_PRICE} ⭐\n/buyvip - пополнить через Telegram Stars`);
}

bot.command("start", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await ctx.reply(t(user.lang, "welcome"), { reply_markup: mainKeyboard(user.lang) });
});

bot.command("help", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await ctx.reply(t(user.lang, "help"));
});

bot.command("menu", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await ctx.reply(t(user.lang, "menu_text"), { reply_markup: mainKeyboard(user.lang) });
});

bot.command("app", async (ctx) => {
  const user = ensureUserState(ctx.from);
  if (!WEBAPP_URL_SAFE) return ctx.reply("Mini App URL должен быть HTTPS. Для локалки используйте туннель (например, ngrok).");
  const kb = new InlineKeyboard().webApp(t(user.lang, "btn_app"), WEBAPP_URL_SAFE);
  await ctx.reply(t(user.lang, "menu_text"), { reply_markup: kb });
});

bot.command("lang", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await ctx.reply(t(user.lang, "lang_select"), { reply_markup: languageKeyboard() });
});

bot.command("new", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await beginCreation(ctx, user);
});

bot.command("continue", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await continueCreation(ctx, user);
});

bot.command("drafts", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendDrafts(ctx, user);
});

bot.command("cancel", async (ctx) => {
  const user = ensureUserState(ctx.from);
  updateUserState(user.id, { step: null, draftId: null });
  await ctx.reply(t(user.lang, "cancelled"), { reply_markup: mainKeyboard(user.lang) });
});

bot.command("skipphoto", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const lang = user.lang;
  if (user.state?.step !== "PHOTO" || !user.state?.draftId) return ctx.reply(t(lang, "nothing_to_skip"));
  const listing = updateListing(user.state.draftId, (item) => ({
    ...item,
    photoFileIds: [],
    photoFileId: null,
    updatedAt: new Date().toISOString(),
  }));
  if (!listing) return ctx.reply(t(lang, "draft_missing"));
  updateUserState(user.id, { step: "PREVIEW" });
  await sendPreview(ctx, listing, lang);
});

bot.command("my", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendMyListings(ctx, user);
});

bot.command("favorites", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendFavorites(ctx, user);
});

bot.command("feed", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendFeed(ctx, user);
});

bot.command("profile", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendProfile(ctx, user);
});

bot.command("notify", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const updated = updateUser(user.id, (u) => ({ ...u, notificationsEnabled: u.notificationsEnabled === false ? true : false }));
  const lang = safeLang(updated.lang);
  await ctx.reply(updated.notificationsEnabled === false ? t(lang, "notifications_off") : t(lang, "notifications_on"));
});

bot.command("stats", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const listings = loadListings().items.filter((x) => x.ownerId === user.id);
  if (!listings.length) return ctx.reply("Нет объявлений");
  const rows = listings
    .slice(-10)
    .reverse()
    .map((x) => `#${x.id} ${x.title || "-"} | posts:${x.stats?.posts || 0} clicks:${x.stats?.contactClicks || 0} fav:${x.stats?.favorites || 0} escrow:${x.stats?.escrowRequests || 0}`);
  await ctx.reply(rows.join("\n"));
});

bot.command("subscribe", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const arg = String(ctx.message?.text || "").replace(/^\/subscribe(@\w+)?\s*/i, "").trim();
  if (!arg) return ctx.reply("Формат: /subscribe запрос|maxЦена|город\nПример: /subscribe iphone|5000000|ташкент");
  const sub = parseSub(arg);
  const updated = updateUser(user.id, (u) => {
    const seq = Number(u.subSeq || 1);
    const list = Array.isArray(u.subscriptions) ? [...u.subscriptions] : [];
    list.push({ id: seq, ...sub, createdAt: new Date().toISOString() });
    return { ...u, subSeq: seq + 1, subscriptions: list };
  });
  await ctx.reply(`Подписка добавлена #${(updated.subSeq || 2) - 1}`);
});

bot.command("subscriptions", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendSubscriptionsPage(ctx, user, 0, false);
});

bot.command("unsubscribe", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const id = Number(String(ctx.message?.text || "").replace(/^\/unsubscribe(@\w+)?\s*/i, "").trim());
  if (!Number.isFinite(id)) return ctx.reply("Формат: /unsubscribe <id>");
  updateUser(user.id, (u) => ({
    ...u,
    subscriptions: (Array.isArray(u.subscriptions) ? u.subscriptions : []).filter((x) => x.id !== id),
  }));
  await ctx.reply("Подписка удалена");
});

bot.command("deals", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendDeals(ctx, user);
});

bot.command("wallet", async (ctx) => {
  const user = ensureUserState(ctx.from);
  await sendWallet(ctx, user);
});

bot.command("topup", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const amount = Number(String(ctx.message?.text || "").replace(/^\/topup(@\w+)?\s*/i, "").trim());
  if (!Number.isFinite(amount) || amount <= 0) return ctx.reply("Формат: /topup 500");
  const updated = updateUser(user.id, (u) => ({ ...u, balance: Number(u.balance || 0) + amount }));
  await ctx.reply(`Баланс пополнен. Сейчас: ${updated.balance} ⭐`);
});

bot.command("buyvip", async (ctx) => {
  const raw = Number(String(ctx.message?.text || "").replace(/^\/buyvip(@\w+)?\s*/i, "").trim());
  const stars = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : VIP_PRICE;
  await ctx.api.raw.sendInvoice({
    chat_id: ctx.chat.id,
    title: "Пополнение баланса",
    description: `Пополнение на ${stars} ⭐`,
    payload: `topup_xtr:${ctx.from.id}:${stars}:${Date.now()}`,
    currency: "XTR",
    prices: [{ label: "Telegram Stars", amount: stars }],
  });
});

bot.on("callback_query:data", async (ctx) => {
  const data = ctx.callbackQuery.data;
  const user = ensureUserState(ctx.from);
  const lang = user.lang;

  if (data === "lang:ru" || data === "lang:uz") {
    const to = data.split(":")[1];
    setUserLang(user.id, to);
    await ctx.answerCallbackQuery();
    await ctx.reply(t(to, to === "ru" ? "lang_switched_ru" : "lang_switched_uz"), { reply_markup: mainKeyboard(to) });
    return;
  }

  if (data === "skip_photo") {
    await ctx.answerCallbackQuery();
    if (user.state?.step !== "PHOTO" || !user.state?.draftId) return;
    const listing = updateListing(user.state.draftId, (item) => ({
      ...item,
      photoFileIds: [],
      photoFileId: null,
      updatedAt: new Date().toISOString(),
    }));
    if (!listing) return ctx.reply(t(lang, "draft_missing"));
    updateUserState(user.id, { step: "PREVIEW" });
    await sendPreview(ctx, listing, lang);
    return;
  }

  if (data === "done_photo") {
    await ctx.answerCallbackQuery();
    if (user.state?.step !== "PHOTO" || !user.state?.draftId) return;
    const listing = findListingById(user.state.draftId);
    if (!listing) return ctx.reply(t(lang, "draft_missing"));
    if (getPhotoIds(listing).length === 0) return ctx.reply(t(lang, "photo_empty_done"));
    updateUserState(user.id, { step: "PREVIEW" });
    await sendPreview(ctx, listing, lang);
    return;
  }

  if (data.startsWith("favp:")) {
    await ctx.answerCallbackQuery();
    const page = Number(data.split(":")[1] || "0");
    const latestUser = ensureUserState(ctx.from);
    await sendFavoritesPage(ctx, latestUser, page, true);
    return;
  }

  if (data.startsWith("subp:")) {
    await ctx.answerCallbackQuery();
    const page = Number(data.split(":")[1] || "0");
    const latestUser = ensureUserState(ctx.from);
    await sendSubscriptionsPage(ctx, latestUser, page, true);
    return;
  }

  if (data.startsWith("subrm:")) {
    const id = Number(data.split(":")[1] || "0");
    updateUser(user.id, (u) => ({
      ...u,
      subscriptions: (Array.isArray(u.subscriptions) ? u.subscriptions : []).filter((x) => x.id !== id),
    }));
    const latestUser = ensureUserState(ctx.from);
    await ctx.answerCallbackQuery("Удалено");
    await sendSubscriptionsPage(ctx, latestUser, 0, true);
    return;
  }

  if (data === "noop") {
    await ctx.answerCallbackQuery();
    return;
  }

  if (data.startsWith("new:")) {
    const [, action, rawId] = data.split(":");
    if (action === "continue") {
      const id = Number(rawId);
      await ctx.answerCallbackQuery();
      await continueCreationById(ctx, user, id);
      return;
    }
    if (action === "create") {
      await ctx.answerCallbackQuery();
      await startNewDraftCreation(ctx, user);
      return;
    }
  }

  if (data.startsWith("dr:")) {
    const [, action, rawId] = data.split(":");
    const id = Number(rawId);
    const draft = findListingById(id);
    if (!draft || Number(draft.ownerId) !== Number(user.id) || draft.status !== LISTING_STATUSES.DRAFT) {
      await ctx.answerCallbackQuery(t(lang, "draft_missing"));
      return;
    }

    if (action === "open") {
      await ctx.answerCallbackQuery();
      await continueCreationById(ctx, user, id);
      return;
    }

    if (action === "del") {
      updateListing(id, (item) => ({
        ...item,
        status: LISTING_STATUSES.REJECTED,
        moderatorComment: "Draft deleted by owner",
        updatedAt: new Date().toISOString(),
      }));
      await ctx.answerCallbackQuery(t(lang, "draft_deleted"));
      try {
        await ctx.editMessageText(`${draftSummaryText(draft, lang)}\n\n${t(lang, "draft_deleted")}`);
      } catch {}
      return;
    }
  }

  if (data.startsWith("post:")) {
    const [, action, rawId] = data.split(":");
    const listingId = Number(rawId);
    const listing = findListingById(listingId);
    if (!listing || listing.status !== LISTING_STATUSES.PUBLISHED) return ctx.answerCallbackQuery("Объявление неактивно");

    if (action === "contact") {
      incrementListingStats(listingId, "contactClicks", 1);
      await ctx.answerCallbackQuery(`Контакты: ${listing.contacts}`, { show_alert: true });
      return;
    }

    if (action === "fav") {
      const updatedUser = toggleFavorite(user.id, listingId);
      const liked = (updatedUser.favorites || []).includes(listingId);
      incrementListingStats(listingId, "favorites", liked ? 1 : -1);
      await ctx.answerCallbackQuery(liked ? "Добавлено в избранное" : "Удалено из избранного");
      return;
    }

    if (action === "deal") {
      const escrows = loadEscrows();
      const eid = escrows.seq++;
      escrows.items.push({
        id: eid,
        listingId,
        buyerId: user.id,
        sellerId: listing.ownerId,
        status: "REQUESTED",
        createdAt: new Date().toISOString(),
      });
      saveEscrows(escrows);
      incrementListingStats(listingId, "escrowRequests", 1);
      const kb = new InlineKeyboard().text("✅ Принять", `esc:accept:${eid}`).text("❌ Отклонить", `esc:reject:${eid}`);
      try {
        await bot.api.sendMessage(listing.ownerId, `Запрос безопасной сделки #${eid} по объявлению #${listingId}`, { reply_markup: kb });
      } catch {}
      await ctx.answerCallbackQuery("Запрос сделки отправлен продавцу");
      return;
    }
  }

  if (data.startsWith("cat:")) {
    if (!user.state?.draftId || user.state?.step !== "CATEGORY") return ctx.answerCallbackQuery();
    const categoryId = data.split(":")[1];
    updateListing(user.state.draftId, (item) => ({ ...item, categoryId, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: "PRICE" });
    await ctx.answerCallbackQuery();
    await promptByStep(ctx, lang, "PRICE");
    return;
  }

  if (data.startsWith("cond:")) {
    if (!user.state?.draftId || user.state?.step !== "CONDITION") return ctx.answerCallbackQuery();
    const conditionId = data.split(":")[1];
    updateListing(user.state.draftId, (item) => ({ ...item, conditionId, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: "LOCATION" });
    await ctx.answerCallbackQuery();
    await promptByStep(ctx, lang, "LOCATION");
    return;
  }

  if (data.startsWith("del:")) {
    if (!user.state?.draftId || user.state?.step !== "DELIVERY") return ctx.answerCallbackQuery();
    const deliveryId = data.split(":")[1];
    updateListing(user.state.draftId, (item) => ({ ...item, deliveryId, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: "CONTACTS" });
    await ctx.answerCallbackQuery();
    await promptByStep(ctx, lang, "CONTACTS");
    return;
  }

  if (data.startsWith("my:")) {
    const [, action, rawId] = data.split(":");
    const listingId = Number(rawId);
    const listing = findListingById(listingId);
    if (!listing || listing.ownerId !== user.id) return ctx.answerCallbackQuery(t(lang, "draft_missing"));

    if (action === "bump") {
      if (listing.status !== LISTING_STATUSES.PUBLISHED && listing.status !== LISTING_STATUSES.HIDDEN) {
        return ctx.answerCallbackQuery(t(lang, "action_not_allowed"));
      }
      await safeDeleteFromChannel(getChannelMessageIds(listing));
      const ownerLang = userLangById(listing.ownerId);
      const posted = await publishToChannel(listing, ownerLang);
      const updated = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.PUBLISHED,
        channelMessageIds: posted.message_ids,
        channelMessageId: posted.message_ids[0] || null,
        vipPinnedMessageId: isVipActive(item) ? posted.message_ids[0] || null : item.vipPinnedMessageId || null,
        stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
        updatedAt: new Date().toISOString(),
      }));
      if (updated && isVipActive(updated)) await safePinInChannel(updated.vipPinnedMessageId || updated.channelMessageId);
      await ctx.answerCallbackQuery(t(lang, "action_done_bump"));
      if (updated) await refreshListingCard(ctx, updated, lang, false);
      return;
    }

    if (action === "hide") {
      if (listing.status !== LISTING_STATUSES.PUBLISHED) {
        return ctx.answerCallbackQuery(t(lang, "action_not_allowed"));
      }
      await safeDeleteFromChannel(getChannelMessageIds(listing));
      if (listing.vipPinnedMessageId) await safeUnpinInChannel(listing.vipPinnedMessageId);
      const updated = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.HIDDEN,
        channelMessageIds: [],
        channelMessageId: null,
        promotedUntil: null,
        vipPinnedMessageId: null,
        updatedAt: new Date().toISOString(),
      }));
      await ctx.answerCallbackQuery(t(lang, "action_done_hide"));
      if (updated) await refreshListingCard(ctx, updated, lang, false);
      return;
    }

    if (action === "delete") {
      await ctx.answerCallbackQuery();
      await refreshListingCard(ctx, listing, lang, true);
      return;
    }

    if (action === "delete_back") {
      await ctx.answerCallbackQuery();
      await refreshListingCard(ctx, listing, lang, false);
      return;
    }

    if (action === "delete_confirm") {
      if (listing.status === LISTING_STATUSES.DELETED) {
        return ctx.answerCallbackQuery(t(lang, "already_processed"));
      }
      await safeDeleteFromChannel(getChannelMessageIds(listing));
      if (listing.vipPinnedMessageId) await safeUnpinInChannel(listing.vipPinnedMessageId);
      const updated = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.DELETED,
        channelMessageIds: [],
        channelMessageId: null,
        promotedUntil: null,
        vipPinnedMessageId: null,
        moderatorComment: "Deleted by owner",
        updatedAt: new Date().toISOString(),
      }));
      await ctx.answerCallbackQuery(t(lang, "action_done_delete"));
      if (updated) await refreshListingCard(ctx, updated, lang, false);
      return;
    }

    if (action === "repost") {
      if (listing.status === LISTING_STATUSES.DELETED) {
        return ctx.answerCallbackQuery(t(lang, "action_not_allowed"));
      }
      const cloned = cloneListingToDraft(ctx.from, listing);
      if (!cloned) {
        return ctx.answerCallbackQuery(t(lang, "draft_missing"));
      }
      updateUserState(user.id, { step: "PREVIEW", draftId: cloned.id });
      await ctx.answerCallbackQuery(t(lang, "action_done_repost"));
      await sendPreview(ctx, cloned, lang);
      return;
    }

    if (action === "vip") {
      if (listing.status !== LISTING_STATUSES.PUBLISHED && listing.status !== LISTING_STATUSES.HIDDEN) {
        return ctx.answerCallbackQuery(t(lang, "action_not_allowed"));
      }
      const freshUser = ensureUserState(ctx.from);
      if (Number(freshUser.balance || 0) < VIP_PRICE) {
        return ctx.answerCallbackQuery(`Недостаточно средств. Нужно ${VIP_PRICE}`, { show_alert: true });
      }
      updateUser(user.id, (u) => ({ ...u, balance: Number(u.balance || 0) - VIP_PRICE }));
      const vipUpdated = updateListing(listingId, (item) => ({
        ...item,
        promotedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date().toISOString(),
      }));
      const latest = vipUpdated || listing;
      let updated = latest;
      if (latest.status === LISTING_STATUSES.HIDDEN || getChannelMessageIds(latest).length === 0) {
        const ownerLang = userLangById(latest.ownerId);
        const posted = await publishToChannel(latest, ownerLang);
        updated = updateListing(listingId, (item) => ({
          ...item,
          status: LISTING_STATUSES.PUBLISHED,
          channelMessageIds: posted.message_ids,
          channelMessageId: posted.message_ids[0] || null,
          stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
          updatedAt: new Date().toISOString(),
        }));
      }
      const pinMessageId = (updated && (updated.channelMessageIds?.[0] || updated.channelMessageId)) || null;
      if (pinMessageId) await safePinInChannel(pinMessageId);
      updated = updateListing(listingId, (item) => ({
        ...item,
        vipPinnedMessageId: pinMessageId,
        updatedAt: new Date().toISOString(),
      }));
      await ctx.answerCallbackQuery("VIP активирован на 24ч");
      if (updated) await refreshListingCard(ctx, updated, lang, false);
      return;
    }

    if (action === "resubmit") {
      if (listing.status !== LISTING_STATUSES.REJECTED) return ctx.answerCallbackQuery(t(lang, "action_not_allowed"));
      const pending = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.PENDING,
        moderatorComment: null,
        updatedAt: new Date().toISOString(),
      }));
      if (pending) {
        await pushToModeration(pending);
        await refreshListingCard(ctx, pending, lang, false);
      }
      await ctx.answerCallbackQuery("Отправлено повторно");
      return;
    }
  }

  if (data.startsWith("esc:")) {
    const [, action, rawId] = data.split(":");
    const dealId = Number(rawId);
    const escrows = loadEscrows();
    const idx = escrows.items.findIndex((x) => x.id === dealId);
    if (idx === -1) return ctx.answerCallbackQuery("Сделка не найдена");
    const deal = escrows.items[idx];

    if (action === "accept") {
      if (ctx.from.id !== deal.sellerId) return ctx.answerCallbackQuery("Только продавец");
      deal.status = "ACCEPTED";
      saveEscrows(escrows);
      const kb = new InlineKeyboard().text("✅ Оплатил", `esc:paid:${deal.id}`);
      await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} принята продавцом`, { reply_markup: kb });
      await ctx.answerCallbackQuery("Принято");
      return;
    }

    if (action === "reject") {
      if (ctx.from.id !== deal.sellerId) return ctx.answerCallbackQuery("Только продавец");
      deal.status = "REJECTED";
      saveEscrows(escrows);
      await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} отклонена продавцом`);
      await ctx.answerCallbackQuery("Отклонено");
      return;
    }

    if (action === "paid") {
      if (ctx.from.id !== deal.buyerId) return ctx.answerCallbackQuery("Только покупатель");
      deal.status = "PAID";
      saveEscrows(escrows);
      const kb = new InlineKeyboard().text("✅ Товар передан", `esc:done:${deal.id}`);
      await bot.api.sendMessage(deal.sellerId, `Покупатель отметил оплату по сделке #${deal.id}`, { reply_markup: kb });
      await ctx.answerCallbackQuery("Оплата отмечена");
      return;
    }

    if (action === "done") {
      if (ctx.from.id !== deal.sellerId) return ctx.answerCallbackQuery("Только продавец");
      deal.status = "COMPLETED";
      deal.completedAt = new Date().toISOString();
      saveEscrows(escrows);
      await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} завершена ✅`);
      await ctx.answerCallbackQuery("Сделка завершена");
      return;
    }
  }

  if (data.startsWith("submit:")) {
    const id = Number(data.split(":")[1]);
    const listing = findListingById(id);
    if (!listing || listing.ownerId !== user.id) return ctx.answerCallbackQuery(t(lang, "draft_missing"));
    if (listing.status !== LISTING_STATUSES.DRAFT) return ctx.answerCallbackQuery(t(lang, "already_processed"));
    updateUserState(user.id, { step: null, draftId: null });
    await ctx.answerCallbackQuery();
    await processSubmission(ctx, listing);
    return;
  }

  if (data.startsWith("edit:")) {
    const [, rawId, rawStep] = data.split(":");
    const id = Number(rawId);
    const step = String(rawStep || "");
    const listing = findListingById(id);
    if (!listing || listing.ownerId !== user.id) return ctx.answerCallbackQuery(t(lang, "draft_missing"));
    if (listing.status !== LISTING_STATUSES.DRAFT) return ctx.answerCallbackQuery(t(lang, "already_processed"));
    if (!EDITABLE_STEPS.includes(step)) return ctx.answerCallbackQuery();
    updateUserState(user.id, { step, draftId: id });
    await ctx.answerCallbackQuery();
    await promptByStep(ctx, lang, step);
    return;
  }

  if (data.startsWith("restart:")) {
    const id = Number(data.split(":")[1]);
    const listing = findListingById(id);
    if (!listing || listing.ownerId !== user.id) return ctx.answerCallbackQuery(t(lang, "draft_missing"));
    updateListing(id, (item) => ({
      ...item,
      title: null,
      description: null,
      categoryId: null,
      price: null,
      conditionId: null,
      location: null,
      deliveryId: null,
      contacts: null,
      photoFileIds: [],
      photoFileId: null,
      status: LISTING_STATUSES.DRAFT,
      updatedAt: new Date().toISOString(),
    }));
    updateUserState(user.id, { step: "TITLE", draftId: id });
    await ctx.answerCallbackQuery();
    await ctx.reply(t(lang, "start_over"));
    await promptByStep(ctx, lang, "TITLE");
    return;
  }

  if (data.startsWith("cancel:")) {
    const id = Number(data.split(":")[1]);
    const listing = findListingById(id);
    if (!listing || listing.ownerId !== user.id) return ctx.answerCallbackQuery(t(lang, "draft_missing"));
    updateListing(id, (item) => ({
      ...item,
      status: LISTING_STATUSES.REJECTED,
      moderatorComment: "Canceled by owner",
      updatedAt: new Date().toISOString(),
    }));
    updateUserState(user.id, { step: null, draftId: null });
    await ctx.answerCallbackQuery();
    await ctx.reply(t(lang, "removed"), { reply_markup: mainKeyboard(lang) });
    return;
  }

  if (data.startsWith("mod:")) {
    const [, action, rawId, reasonRaw] = data.split(":");
    const listingId = Number(rawId);
    const listing = findListingById(listingId);
    if (!listing || listing.status !== LISTING_STATUSES.PENDING) return ctx.answerCallbackQuery(t(lang, "already_processed"));

    const ownerLang = userLangById(listing.ownerId);
    if (action === "approve") {
      const posted = await publishToChannel(listing, ownerLang);
      const updated = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.PUBLISHED,
        channelMessageIds: posted.message_ids,
        channelMessageId: posted.message_ids[0] || null,
        stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
        updatedAt: new Date().toISOString(),
      }));
      if (updated) await notifySubscribers(updated);
      await bot.api.sendMessage(listing.ownerId, t(ownerLang, "approved_user", { id: listingId }));
      await ctx.answerCallbackQuery();
      await ctx.reply(t(lang, "mod_done"));
      return;
    }

    if (action === "reject") {
      const reasonMap = { spam: "Спам", fake: "Фейк/некорректное объявление", forbidden: "Запрещенный товар" };
      const reason = reasonMap[reasonRaw] || "Rejected by moderator";
      updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.REJECTED,
        moderatorComment: reason,
        updatedAt: new Date().toISOString(),
      }));
      await bot.api.sendMessage(listing.ownerId, t(ownerLang, "reject_user", { id: listingId, reason }));
      await ctx.answerCallbackQuery();
      await ctx.reply(t(lang, "mod_done"));
      return;
    }
  }

  await ctx.answerCallbackQuery();
});

bot.on("message:text", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const lang = user.lang;
  const text = (ctx.message.text || "").trim();

  if (text === t(lang, "btn_new")) return beginCreation(ctx, user);
  if (text === t(lang, "btn_continue")) return continueCreation(ctx, user);
  if (text === t(lang, "btn_drafts")) return sendDrafts(ctx, user);
  if (text === t(lang, "btn_my")) return sendMyListings(ctx, user);
  if (text === t(lang, "btn_feed")) return sendFeed(ctx, user);
  if (text === t(lang, "btn_favorites")) return sendFavorites(ctx, user);
  if (text === t(lang, "btn_subscriptions")) return sendSubscriptionsPage(ctx, user, 0, false);
  if (text === t(lang, "btn_deals")) return sendDeals(ctx, user);
  if (text === t(lang, "btn_wallet")) return sendWallet(ctx, user);
  if (text === t(lang, "btn_profile")) return sendProfile(ctx, user);
  if (text === t(lang, "btn_notify")) {
    const updated = updateUser(user.id, (u) => ({ ...u, notificationsEnabled: u.notificationsEnabled === false ? true : false }));
    const l = safeLang(updated.lang);
    return ctx.reply(updated.notificationsEnabled === false ? t(l, "notifications_off") : t(l, "notifications_on"));
  }
  if (text === t(lang, "btn_app")) {
    if (!WEBAPP_URL_SAFE) return ctx.reply("Mini App URL должен быть HTTPS. Для локалки используйте туннель (например, ngrok).");
    const kb = new InlineKeyboard().webApp(t(lang, "btn_app"), WEBAPP_URL_SAFE);
    return ctx.reply(t(lang, "menu_text"), { reply_markup: kb });
  }
  if (text === t(lang, "btn_menu")) return ctx.reply(t(lang, "menu_text"), { reply_markup: mainKeyboard(lang) });
  if (text === t(lang, "btn_help")) return ctx.reply(t(lang, "help"));
  if (text === t(lang, "btn_lang")) return ctx.reply(t(lang, "lang_select"), { reply_markup: languageKeyboard() });

  const step = user.state?.step;
  const draftId = user.state?.draftId;
  if (!step || !draftId || step === "PREVIEW") return;

  if (step === "TITLE") {
    if (text.length < 5 || text.length > 80) return ctx.reply(t(lang, "validation.title"));
    updateListing(draftId, (item) => ({ ...item, title: text, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: nextStep("TITLE") });
    return promptByStep(ctx, lang, "DESCRIPTION");
  }

  if (step === "DESCRIPTION") {
    if (text.length < 30 || text.length > 1000) return ctx.reply(t(lang, "validation.description"));
    updateListing(draftId, (item) => ({ ...item, description: text, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: nextStep("DESCRIPTION") });
    return promptByStep(ctx, lang, "CATEGORY");
  }

  if (step === "PRICE") {
    const normalized = text.replace(/\s+/g, "");
    if (!/^\d{2,12}$/.test(normalized)) return ctx.reply(t(lang, "validation.price"));
    updateListing(draftId, (item) => ({ ...item, price: normalized, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: nextStep("PRICE") });
    return promptByStep(ctx, lang, "CONDITION");
  }

  if (step === "LOCATION") {
    if (text.length < 2 || text.length > 80) return ctx.reply(t(lang, "validation.location"));
    updateListing(draftId, (item) => ({ ...item, location: text, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: nextStep("LOCATION") });
    return promptByStep(ctx, lang, "DELIVERY");
  }

  if (step === "CONTACTS") {
    if (text.length < 3 || text.length > 120) return ctx.reply(t(lang, "validation.contacts"));
    const updated = updateListing(draftId, (item) => ({ ...item, contacts: text, updatedAt: new Date().toISOString() }));
    updateUserState(user.id, { step: nextStep("CONTACTS") });
    if (!updated) return ctx.reply(t(lang, "draft_missing"));
    return promptByStep(ctx, lang, "PHOTO");
  }
});

bot.on("message:photo", async (ctx) => {
  const user = ensureUserState(ctx.from);
  const lang = user.lang;
  if (user.state?.step !== "PHOTO" || !user.state?.draftId) {
    const caption = String(ctx.message.caption || "").trim();
    if (!caption) return;
    const lines = caption.split("\n").map((x) => x.trim()).filter(Boolean);
    const draft = createDraft(ctx.from);
    const priceGuess = lines.join(" ").match(/\b\d{3,12}\b/);
    const photo = (ctx.message.photo || []).at(-1);
    const prepared = updateListing(draft.id, (item) => ({
      ...item,
      title: lines[0]?.slice(0, 80) || "Товар",
      description: lines.slice(1).join(" ").slice(0, 1000) || lines[0] || "Описание",
      categoryId: "other",
      price: priceGuess ? priceGuess[0] : "100000",
      conditionId: "used",
      location: "Не указано",
      deliveryId: "pickup",
      contacts: `@${ctx.from.username || "seller"}`,
      photoFileIds: photo ? [photo.file_id] : [],
      photoFileId: photo ? photo.file_id : null,
      updatedAt: new Date().toISOString(),
    }));
    updateUserState(user.id, { step: "PREVIEW", draftId: draft.id });
    if (prepared) await sendPreview(ctx, prepared, lang);
    return;
  }
  const best = (ctx.message.photo || []).at(-1);
  if (!best) return ctx.reply(t(lang, "draft_missing"));
  const before = findListingById(user.state.draftId);
  if (!before) return ctx.reply(t(lang, "draft_missing"));
  const beforeCount = getPhotoIds(before).length;
  if (beforeCount >= 10) return ctx.reply(t(lang, "photo_limit"));
  const updated = updateListing(user.state.draftId, (item) => {
    const current = getPhotoIds(item);
    const next = current.includes(best.file_id) ? current : [...current, best.file_id];
    return {
      ...item,
      photoFileIds: next,
      photoFileId: next[0] || null,
      updatedAt: new Date().toISOString(),
    };
  });
  if (!updated) return ctx.reply(t(lang, "draft_missing"));
  const count = getPhotoIds(updated).length;
  if (count >= 10) return ctx.reply(`${t(lang, "photo_added", { count })}\n${t(lang, "photo_limit")}`);
  await ctx.reply(t(lang, "photo_added", { count }));
});

bot.on("inline_query", async (ctx) => {
  const q = String(ctx.inlineQuery.query || "").trim().toLowerCase();
  const items = loadListings().items
    .filter((x) => x.status === LISTING_STATUSES.PUBLISHED)
    .filter((x) => {
      if (!q) return true;
      return `${x.title || ""} ${x.description || ""} ${x.location || ""}`.toLowerCase().includes(q);
    })
    .slice(-20)
    .reverse();

  const results = items.map((x) => ({
    type: "article",
    id: String(x.id),
    title: `${x.title} • ${formatMoney(x.price, "ru")}`,
    description: `${x.location} | #${x.id}`,
    input_message_content: {
      message_text: listingText(x, "ru"),
      parse_mode: "HTML",
    },
    reply_markup: new InlineKeyboard().text("💬 Контакт", `post:contact:${x.id}`),
  }));

  await ctx.answerInlineQuery(results, { cache_time: 10, is_personal: true });
});

bot.on("pre_checkout_query", async (ctx) => {
  await ctx.answerPreCheckoutQuery(true);
});

bot.on("message:successful_payment", async (ctx) => {
  const amount = Number(ctx.message.successful_payment.total_amount || 0);
  const credited = Math.floor(amount);
  const updated = updateUser(ctx.from.id, (u) => ({ ...u, balance: Number(u.balance || 0) + credited }));
  await ctx.reply(`Оплата успешна. Зачислено: ${credited} ⭐\nНовый баланс: ${updated.balance} ⭐`);
});

function verifyInitData(initData) {
  if (!initData || !BOT_TOKEN) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const calc = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  if (calc !== hash) return null;
  const userRaw = params.get("user");
  if (!userRaw) return null;
  try {
    return JSON.parse(userRaw);
  } catch {
    return null;
  }
}

function getMiniAppUser(req) {
  const initData = req.headers["x-telegram-init-data"] || "";
  return verifyInitData(String(initData));
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function listingPulse(listing, lang) {
  const stats = { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0, ...(listing.stats || {}) };
  const hotScore = Number(stats.contactClicks || 0) + Number(stats.favorites || 0) * 1.5 + Number(stats.escrowRequests || 0) * 3;
  const ageHours = Math.max(0, (Date.now() - Date.parse(listing.createdAt || new Date().toISOString())) / (1000 * 60 * 60));
  if (hotScore >= 10) return { hotScore, type: "hot", label: safeLang(lang) === "uz" ? "Trendda" : "Хит в ленте" };
  if (ageHours <= 24 && hotScore >= 4) return { hotScore, type: "hot", label: safeLang(lang) === "uz" ? "Tez javob" : "Быстрый отклик" };
  if (ageHours >= 72 && hotScore <= 1 && listing.status === LISTING_STATUSES.PUBLISHED) {
    return { hotScore, type: "cold", label: safeLang(lang) === "uz" ? "Ko'tarish kerak" : "Нужен bump" };
  }
  if (listing.status === LISTING_STATUSES.PUBLISHED) return { hotScore, type: "stable", label: safeLang(lang) === "uz" ? "Barqaror" : "Стабильно" };
  return { hotScore, type: "neutral", label: safeLang(lang) === "uz" ? "Kuzatuvda" : "В наблюдении" };
}

function serializeListingShort(x, lang, viewerId = null) {
  const stats = { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0, ...(x.stats || {}) };
  const isMine = Number(viewerId) === Number(x.ownerId);
  const isPublished = x.status === LISTING_STATUSES.PUBLISHED;
  const pulse = listingPulse(x, lang);
  return {
    id: x.id,
    title: x.title,
    description: x.description || null,
    status: x.status,
    statusLabel: statusLabel(x.status, lang),
    price: formatMoney(x.price, lang),
    priceRaw: Number(x.price || 0),
    location: x.location,
    ownerId: x.ownerId,
    ownerName: x.ownerFullName || x.ownerUsername || null,
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
    promotedUntil: x.promotedUntil || null,
    isFavorite: viewerId ? isFavorite(viewerId, x.id) : false,
    hotScore: pulse.hotScore,
    pulseType: pulse.type,
    pulseLabel: pulse.label,
    stats,
    can: {
      bump: isMine && (x.status === LISTING_STATUSES.PUBLISHED || x.status === LISTING_STATUSES.HIDDEN),
      hide: isMine && x.status === LISTING_STATUSES.PUBLISHED,
      delete: isMine && x.status !== LISTING_STATUSES.DELETED,
      vip: isMine && (x.status === LISTING_STATUSES.PUBLISHED || x.status === LISTING_STATUSES.HIDDEN),
      favorite: !isMine && isPublished,
      contact: !isMine && isPublished,
      deal: !isMine && isPublished,
    },
  };
}

function csvEscape(value) {
  const raw = String(value ?? "");
  return `"${raw.replace(/"/g, "\"\"")}"`;
}

function listingsCsv(items, lang) {
  const header = [
    "id",
    "title",
    "status",
    "price",
    "location",
    "createdAt",
    "posts",
    "contactClicks",
    "favorites",
    "escrowRequests",
    "hotScore",
    "pulse",
  ];
  const rows = items.map((x) => {
    const stats = { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0, ...(x.stats || {}) };
    const pulse = listingPulse(x, lang);
    return [
      x.id,
      x.title || "",
      x.status || "",
      formatMoney(x.price, lang),
      x.location || "",
      x.createdAt || "",
      stats.posts || 0,
      stats.contactClicks || 0,
      stats.favorites || 0,
      stats.escrowRequests || 0,
      pulse.hotScore.toFixed(1),
      pulse.label,
    ]
      .map((v) => csvEscape(v))
      .join(",");
  });
  return [header.join(","), ...rows].join("\n");
}

function miniInsights(ownerId, lang) {
  const mine = loadListings().items.filter((x) => Number(x.ownerId) === Number(ownerId) && x.status !== LISTING_STATUSES.DELETED);
  const published = mine.filter((x) => x.status === LISTING_STATUSES.PUBLISHED);
  const enriched = mine.map((x) => {
    const stats = { posts: 0, contactClicks: 0, favorites: 0, escrowRequests: 0, ...(x.stats || {}) };
    const pulse = listingPulse(x, lang);
    return { ...x, stats, hotScore: pulse.hotScore, pulseLabel: pulse.label, pulseType: pulse.type };
  });
  enriched.sort((a, b) => b.hotScore - a.hotScore);
  const top = enriched.slice(0, 3).map((x) => ({ id: x.id, title: x.title || "-", hotScore: x.hotScore, pulseLabel: x.pulseLabel, status: x.status }));
  const weak = published.filter((x) => listingPulse(x, lang).type === "cold").slice(0, 3).map((x) => x.id);
  const recommendations = [];
  if (weak.length) recommendations.push((safeLang(lang) === "uz" ? "Ko'taring: " : "Поднимите: ") + weak.map((id) => `#${id}`).join(", "));
  if (!published.length && mine.length) recommendations.push(safeLang(lang) === "uz" ? "Faol e'lon yo'q, birini qayta chop eting" : "Нет активных объявлений, поднимите скрытые");
  if (!mine.length) recommendations.push(safeLang(lang) === "uz" ? "Yangi e'lon yarating" : "Создайте первое объявление");
  return {
    totals: {
      all: mine.length,
      published: published.length,
      hot: published.filter((x) => listingPulse(x, lang).type === "hot").length,
      cold: published.filter((x) => listingPulse(x, lang).type === "cold").length,
    },
    top,
    recommendations,
  };
}

function dealCanAction(deal, userId, action) {
  if (action === "accept" || action === "reject") return userId === deal.sellerId && deal.status === "REQUESTED";
  if (action === "paid") return userId === deal.buyerId && deal.status === "ACCEPTED";
  if (action === "done") return userId === deal.sellerId && deal.status === "PAID";
  return false;
}

function dealStatusLabel(status, lang) {
  const key = String(status || "").toUpperCase();
  if (key === "REQUESTED") return safeLang(lang) === "uz" ? "So'rov yuborilgan" : "Запрос отправлен";
  if (key === "ACCEPTED") return safeLang(lang) === "uz" ? "Qabul qilingan" : "Принята";
  if (key === "REJECTED") return safeLang(lang) === "uz" ? "Rad etilgan" : "Отклонена";
  if (key === "PAID") return safeLang(lang) === "uz" ? "To'langan" : "Оплачена";
  if (key === "COMPLETED") return safeLang(lang) === "uz" ? "Yakunlangan" : "Завершена";
  return status || "-";
}

function serializeDealShort(deal, lang, viewerId) {
  const listing = findListingById(deal.listingId);
  return {
    id: deal.id,
    listingId: deal.listingId,
    listingTitle: listing?.title || "-",
    listingPrice: listing ? formatMoney(listing.price, lang) : "-",
    status: deal.status || "REQUESTED",
    statusLabel: dealStatusLabel(deal.status, lang),
    role: Number(viewerId) === Number(deal.sellerId) ? "seller" : "buyer",
    createdAt: deal.createdAt || null,
    completedAt: deal.completedAt || null,
    can: {
      accept: dealCanAction(deal, viewerId, "accept"),
      reject: dealCanAction(deal, viewerId, "reject"),
      paid: dealCanAction(deal, viewerId, "paid"),
      done: dealCanAction(deal, viewerId, "done"),
    },
  };
}

async function miniActionByOwner(ownerId, action, listingId) {
  const listing = findListingById(listingId);
  if (!listing || listing.ownerId !== ownerId) return { ok: false, error: "not_found" };
  if (listing.status === LISTING_STATUSES.DELETED) return { ok: false, error: "deleted" };
  const ownerLang = userLangById(ownerId);

  if (action === "hide") {
    if (listing.status !== LISTING_STATUSES.PUBLISHED) return { ok: false, error: "not_allowed" };
    await safeDeleteFromChannel(getChannelMessageIds(listing));
    if (listing.vipPinnedMessageId) await safeUnpinInChannel(listing.vipPinnedMessageId);
    const updated = updateListing(listingId, (item) => ({
      ...item,
      status: LISTING_STATUSES.HIDDEN,
      channelMessageIds: [],
      channelMessageId: null,
      promotedUntil: null,
      vipPinnedMessageId: null,
      updatedAt: new Date().toISOString(),
    }));
    return { ok: true, listing: updated };
  }

  if (action === "bump") {
    if (listing.status !== LISTING_STATUSES.PUBLISHED && listing.status !== LISTING_STATUSES.HIDDEN) return { ok: false, error: "not_allowed" };
    await safeDeleteFromChannel(getChannelMessageIds(listing));
    const posted = await publishToChannel(listing, ownerLang);
    const updated = updateListing(listingId, (item) => ({
      ...item,
      status: LISTING_STATUSES.PUBLISHED,
      channelMessageIds: posted.message_ids,
      channelMessageId: posted.message_ids[0] || null,
      vipPinnedMessageId: isVipActive(item) ? posted.message_ids[0] || null : item.vipPinnedMessageId || null,
      stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
      updatedAt: new Date().toISOString(),
    }));
    if (updated && isVipActive(updated)) await safePinInChannel(updated.vipPinnedMessageId || updated.channelMessageId);
    return { ok: true, listing: updated };
  }

  if (action === "delete") {
    await safeDeleteFromChannel(getChannelMessageIds(listing));
    if (listing.vipPinnedMessageId) await safeUnpinInChannel(listing.vipPinnedMessageId);
    const updated = updateListing(listingId, (item) => ({
      ...item,
      status: LISTING_STATUSES.DELETED,
      channelMessageIds: [],
      channelMessageId: null,
      promotedUntil: null,
      vipPinnedMessageId: null,
      moderatorComment: "Deleted by owner via Mini App",
      updatedAt: new Date().toISOString(),
    }));
    return { ok: true, listing: updated };
  }

  if (action === "vip") {
    const u = loadUsers()[ownerId];
    if (Number(u?.balance || 0) < VIP_PRICE) return { ok: false, error: "no_balance" };
    updateUser(ownerId, (usr) => ({ ...usr, balance: Number(usr.balance || 0) - VIP_PRICE }));
    let latest = updateListing(listingId, (item) => ({
      ...item,
      promotedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
    })) || listing;
    if (latest.status === LISTING_STATUSES.HIDDEN || getChannelMessageIds(latest).length === 0) {
      const posted = await publishToChannel(latest, ownerLang);
      latest = updateListing(listingId, (item) => ({
        ...item,
        status: LISTING_STATUSES.PUBLISHED,
        channelMessageIds: posted.message_ids,
        channelMessageId: posted.message_ids[0] || null,
        stats: { posts: (item.stats?.posts || 0) + 1, contactClicks: item.stats?.contactClicks || 0, favorites: item.stats?.favorites || 0, escrowRequests: item.stats?.escrowRequests || 0 },
        updatedAt: new Date().toISOString(),
      })) || latest;
    }
    const pinMessageId = latest.channelMessageIds?.[0] || latest.channelMessageId;
    if (pinMessageId) await safePinInChannel(pinMessageId);
    const updated = updateListing(listingId, (item) => ({ ...item, vipPinnedMessageId: pinMessageId, updatedAt: new Date().toISOString() }));
    return { ok: true, listing: updated };
  }

  return { ok: false, error: "unknown_action" };
}

function startMiniAppServer() {
  const miniDir = path.join(__dirname, "miniapp");
  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = reqUrl.pathname;

    if (pathname.startsWith("/api/")) {
      const tgUser = getMiniAppUser(req);
      if (!tgUser?.id) return sendJson(res, 401, { error: "unauthorized" });
      const users = loadUsers();
      const user = users[tgUser.id];
      if (!user) return sendJson(res, 403, { error: "start_bot_first" });
      const lang = safeLang(user.lang);

      if (pathname === "/api/me" && req.method === "GET") {
        const listings = loadListings().items.filter((x) => x.ownerId === tgUser.id);
        const published = listings.filter((x) => x.status === LISTING_STATUSES.PUBLISHED).length;
        const deals = loadEscrows().items.filter((x) => x.buyerId === tgUser.id || x.sellerId === tgUser.id).length;
        return sendJson(res, 200, {
          id: tgUser.id,
          lang,
          balance: Number(user.balance || 0),
          notificationsEnabled: user.notificationsEnabled !== false,
          counters: {
            listings: listings.length,
            published,
            favorites: Array.isArray(user.favorites) ? user.favorites.length : 0,
            subscriptions: Array.isArray(user.subscriptions) ? user.subscriptions.length : 0,
            deals,
          },
        });
      }

      if (pathname === "/api/listings" && req.method === "GET") {
        const scope = reqUrl.searchParams.get("scope") || "my";
        const page = Math.max(0, Number(reqUrl.searchParams.get("page") || "0"));
        const limit = Math.min(20, Math.max(1, Number(reqUrl.searchParams.get("limit") || "8")));
        const all = loadListings().items;
        let items = [];
        if (scope === "feed") items = all.filter((x) => x.status === LISTING_STATUSES.PUBLISHED).reverse();
        else if (scope === "favorites") {
          const fav = Array.isArray(user.favorites) ? user.favorites : [];
          items = all.filter((x) => fav.includes(x.id) && x.status === LISTING_STATUSES.PUBLISHED).reverse();
        } else items = all.filter((x) => x.ownerId === tgUser.id).reverse();
        const total = items.length;
        const slice = items.slice(page * limit, page * limit + limit).map((x) => serializeListingShort(x, lang, tgUser.id));
        return sendJson(res, 200, { items: slice, page, total, hasNext: (page + 1) * limit < total });
      }

      if (pathname === "/api/subscriptions" && req.method === "GET") {
        return sendJson(res, 200, { items: Array.isArray(user.subscriptions) ? user.subscriptions : [] });
      }

      if (pathname === "/api/subscription/remove" && req.method === "POST") {
        const body = await readBody(req);
        const id = Number(body.id);
        if (!Number.isFinite(id)) return sendJson(res, 400, { error: "bad_id" });
        const updated = updateUser(tgUser.id, (u) => ({
          ...u,
          subscriptions: (Array.isArray(u.subscriptions) ? u.subscriptions : []).filter((x) => Number(x.id) !== id),
        }));
        return sendJson(res, 200, { ok: true, items: Array.isArray(updated.subscriptions) ? updated.subscriptions : [] });
      }

      if (pathname === "/api/subscription/add" && req.method === "POST") {
        const body = await readBody(req);
        const q = String(body.q || "").trim();
        const city = String(body.city || "").trim();
        const maxPriceRaw = String(body.maxPrice || "").trim();
        const maxPriceNum = Number(maxPriceRaw);
        const maxPrice = maxPriceRaw ? (Number.isFinite(maxPriceNum) ? maxPriceNum : null) : null;
        if (!q && !city && maxPrice === null) return sendJson(res, 400, { error: "empty_subscription" });
        const updated = updateUser(tgUser.id, (u) => {
          const seq = Number(u.subSeq || 1);
          const list = Array.isArray(u.subscriptions) ? [...u.subscriptions] : [];
          list.push({ id: seq, q, city, maxPrice, createdAt: new Date().toISOString() });
          return { ...u, subSeq: seq + 1, subscriptions: list };
        });
        const items = Array.isArray(updated.subscriptions) ? updated.subscriptions : [];
        return sendJson(res, 200, { ok: true, item: items[items.length - 1] || null, items });
      }

      if (pathname === "/api/deals" && req.method === "GET") {
        const items = loadEscrows()
          .items
          .filter((x) => Number(x.buyerId) === Number(tgUser.id) || Number(x.sellerId) === Number(tgUser.id))
          .sort((a, b) => Number(b.id || 0) - Number(a.id || 0))
          .map((x) => serializeDealShort(x, lang, tgUser.id));
        return sendJson(res, 200, { items });
      }

      if (pathname === "/api/insights" && req.method === "GET") {
        return sendJson(res, 200, miniInsights(tgUser.id, lang));
      }

      if (pathname === "/api/deal/action" && req.method === "POST") {
        const body = await readBody(req);
        const dealId = Number(body.dealId);
        const action = String(body.action || "").toLowerCase();
        if (!Number.isFinite(dealId)) return sendJson(res, 400, { error: "bad_id" });
        const escrows = loadEscrows();
        const idx = escrows.items.findIndex((x) => Number(x.id) === dealId);
        if (idx === -1) return sendJson(res, 404, { error: "not_found" });
        const deal = escrows.items[idx];
        if (!dealCanAction(deal, tgUser.id, action)) return sendJson(res, 400, { error: "not_allowed" });

        if (action === "accept") {
          deal.status = "ACCEPTED";
          saveEscrows(escrows);
          const kb = new InlineKeyboard().text("✅ Оплатил", `esc:paid:${deal.id}`);
          try {
            await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} принята продавцом`, { reply_markup: kb });
          } catch {}
          return sendJson(res, 200, { ok: true, deal: serializeDealShort(deal, lang, tgUser.id) });
        }

        if (action === "reject") {
          deal.status = "REJECTED";
          saveEscrows(escrows);
          try {
            await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} отклонена продавцом`);
          } catch {}
          return sendJson(res, 200, { ok: true, deal: serializeDealShort(deal, lang, tgUser.id) });
        }

        if (action === "paid") {
          deal.status = "PAID";
          saveEscrows(escrows);
          const kb = new InlineKeyboard().text("✅ Товар передан", `esc:done:${deal.id}`);
          try {
            await bot.api.sendMessage(deal.sellerId, `Покупатель отметил оплату по сделке #${deal.id}`, { reply_markup: kb });
          } catch {}
          return sendJson(res, 200, { ok: true, deal: serializeDealShort(deal, lang, tgUser.id) });
        }

        if (action === "done") {
          deal.status = "COMPLETED";
          deal.completedAt = new Date().toISOString();
          saveEscrows(escrows);
          try {
            await bot.api.sendMessage(deal.buyerId, `Сделка #${deal.id} завершена ✅`);
          } catch {}
          return sendJson(res, 200, { ok: true, deal: serializeDealShort(deal, lang, tgUser.id) });
        }

        return sendJson(res, 400, { error: "unknown_action" });
      }

      if (pathname === "/api/notify/toggle" && req.method === "POST") {
        const updated = updateUser(tgUser.id, (u) => ({ ...u, notificationsEnabled: u.notificationsEnabled === false ? true : false }));
        return sendJson(res, 200, { notificationsEnabled: updated.notificationsEnabled !== false });
      }

      if (pathname === "/api/listing/interact" && req.method === "POST") {
        const body = await readBody(req);
        const listingId = Number(body.listingId);
        const action = String(body.action || "");
        if (!Number.isFinite(listingId)) return sendJson(res, 400, { error: "bad_id" });
        const listing = findListingById(listingId);
        if (!listing || listing.status !== LISTING_STATUSES.PUBLISHED) return sendJson(res, 400, { error: "not_available" });
        if (Number(listing.ownerId) === Number(tgUser.id)) return sendJson(res, 400, { error: "self_listing" });

        if (action === "favorite") {
          const updatedUser = toggleFavorite(tgUser.id, listingId);
          const liked = Array.isArray(updatedUser.favorites) && updatedUser.favorites.includes(listingId);
          incrementListingStats(listingId, "favorites", liked ? 1 : -1);
          return sendJson(res, 200, { ok: true, isFavorite: liked });
        }

        if (action === "contact") {
          incrementListingStats(listingId, "contactClicks", 1);
          return sendJson(res, 200, { ok: true, contacts: listing.contacts || "-" });
        }

        if (action === "deal") {
          const escrows = loadEscrows();
          const eid = escrows.seq++;
          escrows.items.push({
            id: eid,
            listingId,
            buyerId: tgUser.id,
            sellerId: listing.ownerId,
            status: "REQUESTED",
            createdAt: new Date().toISOString(),
          });
          saveEscrows(escrows);
          incrementListingStats(listingId, "escrowRequests", 1);
          const kb = new InlineKeyboard().text("✅ Принять", `esc:accept:${eid}`).text("❌ Отклонить", `esc:reject:${eid}`);
          try {
            await bot.api.sendMessage(listing.ownerId, `Запрос безопасной сделки #${eid} по объявлению #${listingId}`, { reply_markup: kb });
          } catch {}
          return sendJson(res, 200, { ok: true, dealId: eid });
        }

        return sendJson(res, 400, { error: "unknown_action" });
      }

      if (pathname === "/api/listing/action" && req.method === "POST") {
        const body = await readBody(req);
        const listingId = Number(body.listingId);
        const action = String(body.action || "");
        if (!Number.isFinite(listingId)) return sendJson(res, 400, { error: "bad_id" });
        const result = await miniActionByOwner(tgUser.id, action, listingId);
        if (!result.ok) return sendJson(res, 400, { error: result.error });
        return sendJson(res, 200, { ok: true, listing: serializeListingShort(result.listing, lang, tgUser.id) });
      }

      if (pathname === "/api/listing/bulk-action" && req.method === "POST") {
        const body = await readBody(req);
        const action = String(body.action || "");
        if (!["bump", "hide", "delete"].includes(action)) return sendJson(res, 400, { error: "bad_action" });
        const idsRaw = Array.isArray(body.listingIds) ? body.listingIds : [];
        const listingIds = [...new Set(idsRaw.map((x) => Number(x)).filter((x) => Number.isFinite(x)))];
        if (!listingIds.length) return sendJson(res, 400, { error: "empty_ids" });
        const maxBatch = 20;
        const batch = listingIds.slice(0, maxBatch);
        let success = 0;
        let failed = 0;
        const errors = [];
        for (const listingId of batch) {
          const result = await miniActionByOwner(tgUser.id, action, listingId);
          if (result.ok) success += 1;
          else {
            failed += 1;
            errors.push({ listingId, error: result.error || "failed" });
          }
        }
        return sendJson(res, 200, { ok: true, success, failed, errors, processed: batch.length });
      }

      if (pathname === "/api/listings/export.csv" && req.method === "GET") {
        const items = loadListings().items.filter((x) => Number(x.ownerId) === Number(tgUser.id));
        const csv = listingsCsv(items, lang);
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename=\"mbozor-listings-${tgUser.id}.csv\"`);
        res.end(csv);
        return;
      }

      if (pathname === "/api/health") return sendJson(res, 200, { ok: true });
      return sendJson(res, 404, { error: "not_found" });
    }

    const target = pathname === "/" ? path.join(miniDir, "index.html") : path.join(miniDir, pathname.replace(/^\/+/, ""));
    if (!target.startsWith(miniDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const type = ext === ".html" ? "text/html; charset=utf-8" : ext === ".css" ? "text/css; charset=utf-8" : ext === ".js" ? "application/javascript; charset=utf-8" : "application/octet-stream";
    res.statusCode = 200;
    res.setHeader("Content-Type", type);
    fs.createReadStream(target).pipe(res);
  });
  server.on("error", (err) => {
    if (err?.code === "EADDRINUSE") {
      console.warn(`Mini App port ${MINIAPP_PORT} is busy, server is not started.`);
      return;
    }
    console.error("Mini App server error:", err);
  });
  server.listen(MINIAPP_PORT, () => {
    console.log(`Mini App server started on :${MINIAPP_PORT}`);
  });
}


bot.catch((err) => {
  console.error("Bot error:", err.error);
});

ensureStorage();
runVipExpirySweep().catch(() => {});
startVipWatcher();
startMiniAppServer();
bot.start();
console.log(`Marketplace bot started. AUTO_APPROVE_MODE=${AUTO_APPROVE_MODE}`);
