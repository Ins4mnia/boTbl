// index.js
require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");

const token = process.env.TELEGRAM_TOKEN;
if (!token) {
  console.error("Не найден TELEGRAM_TOKEN в .env");
  process.exit(1);
}

// Включаем long polling
const bot = new TelegramBot(token, { polling: true });

// --- Настройки ведущего --- //
const HOST_NAME = "Родион Решетников";
const HOST_BIO =
  "Профессиональный ведущий мероприятий: свадьбы, юбилеи, корпоративы. 3+ года опыта, живое общение и чувство юмора.";
const HOST_LINKS = {
  instagram: "https://instagram.com/your_instagram",
  vk: "https://vk.com/your_vk",
  telegram: "https://t.me/your_channel",
  tiktok: "https://www.tiktok.com/@your_tiktok",
};

// Сколько месяцев показываем для выбора (включая текущий)
const MONTHS_TO_SHOW = 3;

// Простая память бронирований в процессе
// ключ: 'YYYY-MM-DD' -> { chatId, username }
const bookings = {};

// --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ --- //

// Клавиатура главного меню
function getMainMenu() {
  return {
    reply_markup: {
      keyboard: [
        [{ text: "📅 Забронировать дату" }],
        [{ text: "👤 Информация о ведущем" }],
      ],
      resize_keyboard: true,
    },
  };
}

// Выбор месяца (inline-клавиатура)
function generateMonthKeyboard() {
  const today = new Date();
  const inline_keyboard = [];
  let row = [];

  for (let i = 0; i < MONTHS_TO_SHOW; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const year = d.getFullYear();
    const monthIndex = d.getMonth(); // 0-11
    const mm = String(monthIndex + 1).padStart(2, "0");

    let monthName = d.toLocaleString("ru-RU", { month: "long" });
    monthName = monthName.charAt(0).toUpperCase() + monthName.slice(1);

    row.push({
      text: `${monthName} ${year}`,
      callback_data: `month:${year}-${mm}`,
    });

    if (row.length === 2) {
      inline_keyboard.push(row);
      row = [];
    }
  }

  if (row.length > 0) {
    inline_keyboard.push(row);
  }

  return { inline_keyboard };
}

// Календарь для одного выбранного месяца
function generateCalendarForMonth(year, month, currentChatId = null) {
  const inline_keyboard = [];
  const today = new Date();
  const firstDay = new Date(year, month - 1, 1);
  const nextMonthFirstDay = new Date(year, month, 1);
  const msInDay = 1000 * 60 * 60 * 24;
  const daysInMonth = Math.round((nextMonthFirstDay - firstDay) / msInDay);

  let row = [];

  // Нормализуем "сегодня" до полуночи
  const todayOnlyDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month - 1, day);
    const dateOnly = new Date(d.getFullYear(), d.getMonth(), d.getDate());

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const iso = `${yyyy}-${mm}-${dd}`;

    const isPast = dateOnly < todayOnlyDate;
    const booking = bookings[iso];

    let label;
    let callback_data;

    if (isPast) {
      // Прошлые даты отключаем (делаем "пустой" клик)
      label = "·";
      callback_data = "noop";
    } else if (booking) {
      if (currentChatId && booking.chatId === currentChatId) {
        // Моя бронь
        label = `${dd} ✅`;
      } else {
        // Чужая бронь
        label = `${dd} ❌`;
      }
      callback_data = `book:${iso}`;
    } else {
      // Свободно
      label = dd;
      callback_data = `book:${iso}`;
    }

    row.push({
      text: label,
      callback_data,
    });

    if (row.length === 7) {
      inline_keyboard.push(row);
      row = [];
    }
  }

  if (row.length > 0) {
    inline_keyboard.push(row);
  }

  // Кнопка "назад к выбору месяца"
  inline_keyboard.push([
    {
      text: "⬅️ Выбрать другой месяц",
      callback_data: "back_to_months",
    },
  ]);

  return { inline_keyboard };
}

// Текст с инфой о ведущем
function buildHostInfoText() {
  let text = `*${HOST_NAME}*\n\n`;
  text += `${HOST_BIO}\n\n`;
  text += `*Соцсети:*\n`;

  if (HOST_LINKS.instagram) {
    text += `• [Instagram](${HOST_LINKS.instagram})\n`;
  }
  if (HOST_LINKS.vk) {
    text += `• [VK](${HOST_LINKS.vk})\n`;
  }
  if (HOST_LINKS.telegram) {
    text += `• [Telegram](${HOST_LINKS.telegram})\n`;
  }
  if (HOST_LINKS.tiktok) {
    text += `• [TikTok](${HOST_LINKS.tiktok})\n`;
  }

  return text;
}

// --- ОБРАБОТЧИКИ --- //

// /start
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;

  bot.sendMessage(
    chatId,
    `Привет, ${msg.from.first_name || "друг"}! 👋
Я бот ведущего ${HOST_NAME}.
Что хочешь сделать?`,
    getMainMenu()
  );
});

// Обработка текстовых сообщений (кнопки меню)
bot.on("message", (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  if (text === "📅 Забронировать дату") {
    const monthKeyboard = generateMonthKeyboard();
    bot.sendMessage(chatId, "Выберите месяц для бронирования:", {
      reply_markup: monthKeyboard,
    });
  }

  if (text === "👤 Информация о ведущем") {
    const infoText = buildHostInfoText();
    bot.sendMessage(chatId, infoText, { parse_mode: "Markdown" });
  }
});

// Обработка нажатий на inline-кнопки
bot.on("callback_query", (query) => {
  const data = query.data;
  const chatId = query.message.chat.id;

  // Ничего не делаем для "пустых" кнопок
  if (data === "noop") {
    bot.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  // Назад к выбору месяца
  if (data === "back_to_months") {
    const monthKeyboard = generateMonthKeyboard();
    bot.editMessageText("Выберите месяц для бронирования:", {
      chat_id: chatId,
      message_id: query.message.message_id,
      reply_markup: monthKeyboard,
    });
    bot.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  // Выбор месяца
  if (data.startsWith("month:")) {
    const [yearStr, monthStr] = data.slice("month:".length).split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);

    const calendar = generateCalendarForMonth(year, month, chatId);
    const monthNameRaw = new Date(year, month - 1, 1).toLocaleString("ru-RU", {
      month: "long",
    });
    const monthName =
      monthNameRaw.charAt(0).toUpperCase() + monthNameRaw.slice(1);

    bot.editMessageText(
      `Календарь на ${monthName} ${year}.\n\n✅ — ваши брони\n❌ — занято другим\n· — прошедшая дата\n\nВыберите свободную дату:`,
      {
        chat_id: chatId,
        message_id: query.message.message_id,
        reply_markup: calendar,
      }
    );

    bot.answerCallbackQuery({ callback_query_id: query.id });
    return;
  }

  // Бронирование / отмена
  if (data.startsWith("book:")) {
    const date = data.slice("book:".length); // YYYY-MM-DD
    const username = query.from.username || query.from.first_name || "гость";
    const existing = bookings[date];

    const [yearStr, monthStr] = date.split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);

    // Если нет брони — создаём
    if (!existing) {
      bookings[date] = { chatId, username };

      bot.answerCallbackQuery({
        callback_query_id: query.id,
        text: `Дата ${date} забронирована за вами ✅`,
        show_alert: true,
      });

      const newCalendar = generateCalendarForMonth(year, month, chatId);
      bot.editMessageReplyMarkup(newCalendar, {
        chat_id: chatId,
        message_id: query.message.message_id,
      });

      bot.sendMessage(
        chatId,
        `Спасибо! 🙌\nБронь на дату *${date}* создана.\nСкоро с вами свяжется ведущий.`,
        { parse_mode: "Markdown" }
      );
      return;
    }

    // Если это бронь этого же пользователя — снимаем
    if (existing.chatId === chatId) {
      delete bookings[date];

      bot.answerCallbackQuery({
        callback_query_id: query.id,
        text: `Ваша бронь на дату ${date} отменена ✅`,
        show_alert: true,
      });

      const newCalendar = generateCalendarForMonth(year, month, chatId);
      bot.editMessageReplyMarkup(newCalendar, {
        chat_id: chatId,
        message_id: query.message.message_id,
      });

      bot.sendMessage(
        chatId,
        `Бронь на *${date}* отменена. Дата снова свободна.`,
        { parse_mode: "Markdown" }
      );
      return;
    }

    // Если дата занята другим
    bot.answerCallbackQuery({
      callback_query_id: query.id,
      text: "Эта дата уже занята другим пользователем ❌",
      show_alert: true,
    });
    return;
  }
});

// Просто лог, что бот запущен
console.log("Бот запущен. Ждёт сообщения в Telegram…");
