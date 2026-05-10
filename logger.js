// Підключення бібліотеки winston для логування подій у додатку
const winston = require("winston");

// Створення та конфігурація екземпляра логера
const logger = winston.createLogger({
  // Встановлення мінімального рівня логування (будуть записані повідомлення рівня info і вище)
  level: "info",

  // Налаштування формату повідомлень у логах
  format: winston.format.combine(
    // Додавання позначки часу у вказаному форматі
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    // Форматування фінального рядка логу (Час [РІВЕНЬ]: Повідомлення)
    winston.format.printf(
      (info) =>
        `${info.timestamp} [${info.level.toUpperCase()}]: ${info.message}`,
    ),
  ),

  // Визначення "транспортів" - куди саме будуть записуватися логи
  transports: [
    // Запис логів у зовнішній файл app.log
    new winston.transports.File({ filename: "app.log" }),
    // Одночасний вивід логів у консоль терміналу
    new winston.transports.Console(),
  ],
});

// Експорт налаштованого логера для використання в інших файлах (наприклад, у server.js)
module.exports = logger;
