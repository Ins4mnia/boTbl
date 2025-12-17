require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");
const movies = require("./movies.json");

const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });

// chatId -> выбранный жанр
const userGenre = new Map();

// chatId -> Set(movieId) показанных
const seenByChat = new Map();

const genres = {
  action: "👊 Боевик",
  comedy: "😂 Комедия",
  drama: "🎭 Драма",
  horror: "😱 Ужасы",
  "sci-fi": "🚀 Фантастика",
  romance: "💘 Романтика",
  crime: "🕵️ Криминал",
};

function getSeenSet(chatId) {
  if (!seenByChat.has(chatId)) seenByChat.set(chatId, new Set());
  return seenByChat.get(chatId);
}

function genreKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: Object.entries(genres).map(([key, name]) => [
        { text: name, callback_data: `genre_${key}` },
      ]),
    },
  };
}

function mainKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "🎭 Выбрать жанр", callback_data: "choose_genre" }],
        [{ text: "🎲 Случайный фильм", callback_data: "random_any" }],
        [{ text: "🧹 Сбросить историю", callback_data: "reset_seen" }],
      ],
    },
  };
}

function movieKeyboard(movie, genre) {
  const row1 = [
    { text: "▶️ Трейлер", url: movie.trailer },
    { text: "🔁 Другой", callback_data: `again_${genre || "any"}` },
  ];
  const row2 = [
    { text: "🎲 Случайный", callback_data: "random_any" },
    { text: "🎭 Жанры", callback_data: "choose_genre" },
  ];

  return { reply_markup: { inline_keyboard: [row1, row2] } };
}

function pickUnseenMovie(chatId, genreOrNull) {
  const seen = getSeenSet(chatId);

  let list = movies;
  if (genreOrNull) list = movies.filter((m) => m.genre.includes(genreOrNull));

  const unseen = list.filter((m) => !seen.has(m.id));

  // Если всё просмотрено — предложим сброс
  if (unseen.length === 0) {
    return { movie: null, total: list.length, seenCount: list.length };
  }

  const movie = unseen[Math.floor(Math.random() * unseen.length)];
  seen.add(movie.id);
  return {
    movie,
    total: list.length,
    seenCount: list.length - unseen.length + 1,
  };
}

async function sendMovie(chatId, genreOrNull) {
  const { movie, total } = pickUnseenMovie(chatId, genreOrNull);

  if (!movie) {
    const gName = genreOrNull ? genres[genreOrNull] : "🎲 случайный выбор";
    return bot.sendMessage(
      chatId,
      `✅ Варианты закончились (${gName}).\nНажми “Сбросить историю”, чтобы начать заново.`,
      mainKeyboard()
    );
  }

  const gText = movie.genre.map((g) => genres[g] || g).join(", ");

  return bot.sendMessage(
    chatId,
    `🎬 *${movie.title}* (${movie.year})
⭐ Рейтинг: ${movie.rating}
🎭 Жанры: ${gText}

${movie.description}`,
    {
      parse_mode: "Markdown",
      ...movieKeyboard(movie, genreOrNull),
    }
  );
}

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "🍿 Добро пожаловать в *КиноРулетку*!\n\nВыбирай жанр или жми случайный фильм. Повторы не покажу, пока не закончится список 🙂",
    { parse_mode: "Markdown", ...mainKeyboard() }
  );
});

bot.on("callback_query", async (q) => {
  const chatId = q.message.chat.id;
  const data = q.data;

  if (data === "choose_genre") {
    return bot.sendMessage(chatId, "Выбери жанр:", genreKeyboard());
  }

  if (data === "random_any") {
    userGenre.delete(chatId);
    return sendMovie(chatId, null);
  }

  if (data === "reset_seen") {
    seenByChat.set(chatId, new Set());
    return bot.sendMessage(
      chatId,
      "🧹 История просмотренных фильмов сброшена!",
      mainKeyboard()
    );
  }

  if (data.startsWith("genre_")) {
    const genre = data.replace("genre_", "");
    userGenre.set(chatId, genre);
    return sendMovie(chatId, genre);
  }

  if (data.startsWith("again_")) {
    const g = data.replace("again_", "");
    const genre = g === "any" ? userGenre.get(chatId) || null : g;
    return sendMovie(chatId, genre);
  }

  // чтобы Telegram убирал "часики" на кнопке
  try {
    await bot.answerCallbackQuery(q.id);
  } catch {}
});

console.log("🎬 Movie bot is running...");
