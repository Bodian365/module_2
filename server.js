// Підключення необхідних модулів та бібліотек
const express = require("express"); // Фреймворк для створення веб-сервера
const multer = require("multer"); // Middleware для обробки завантаження файлів (multipart/form-data)
const fs = require("fs"); // Модуль для роботи з файловою системою (читання/видалення файлів)
const csv = require("csv-parser"); // Бібліотека для парсингу CSV-файлів
const { IsolationForest } = require("isolation-forest"); // Алгоритм машинного навчання для пошуку аномалій
const logger = require("./logger"); // Власний модуль для логування подій та помилок
const config = require("./config.json"); // Підключення файлу з налаштуваннями додатку

// Ініціалізація додатку Express та налаштування директорії для тимчасового збереження файлів
const app = express();
const upload = multer({ dest: "uploads/" });

// Налаштування роздачі статичних файлів з папки public (HTML, JS, CSS клієнта)
app.use(express.static("public"));

// --- МАРШРУТ АНАЛІЗУ ДАНИХ ---
// Обробка POST-запиту на маршрут /api/analyze. Очікується файл з полем 'logfile'
app.post("/api/analyze", upload.single("logfile"), (req, res) => {
  // Валідація: перевірка, чи файл взагалі був завантажений
  if (!req.file) {
    logger.error("Спроба аналізу без завантаженого файлу.");
    return res.status(400).json({ error: "Будь ласка, завантажте файл." });
  }

  // Валідація формату: перевірка розширення файлу (дозволено лише .csv)
  if (!req.file.originalname.endsWith(".csv")) {
    logger.error("Завантажено файл невірного формату.");
    fs.unlinkSync(req.file.path); // Видалення некоректного файлу з сервера
    return res
      .status(400)
      .json({ error: "Невірний формат файлу! Завантажте лише .csv." });
  }

  // Валідація розміру: перевірка на порожній файл
  if (req.file.size === 0) {
    logger.error("Завантажено порожній файл.");
    fs.unlinkSync(req.file.path); // Видалення порожнього файлу
    return res.status(400).json({ error: "Файл порожній. Перевірте дані." });
  }

  // Логування початку процесу аналізу
  logger.info(`Отримано файл для аналізу: ${req.file.originalname}`);

  const results = []; // Масив для зберігання розпарсених даних
  const filePath = req.file.path; // Шлях до тимчасового файлу на сервері

  // Читання файлу через потік та його парсинг
  fs.createReadStream(filePath)
    .pipe(csv())
    .on("data", (data) => results.push(data)) // Додавання кожного рядка в масив results
    .on("end", () => {
      try {
        // Перевірка, чи не порожній масив після парсингу
        if (results.length === 0)
          throw new Error("Файл порожній або має невірний формат.");

        // Отримання ключів (назв колонок) з першого рядка
        const keys = Object.keys(results[0]);
        if (keys.length < 2)
          throw new Error("Потрібно мінімум 2 колонки з даними для аналізу.");

        // Визначення колонок, які будуть використовуватись як ознаки (features) для моделі
        const featureCol1 = keys[0];
        const featureCol2 = keys[1];

        // Підготовка даних для моделі: конвертація значень у числа та фільтрація невалідних даних (NaN)
        const trainingData = results
          .map((row) => [
            parseFloat(row[featureCol1]),
            parseFloat(row[featureCol2]),
          ])
          .filter((row) => !isNaN(row[0]) && !isNaN(row[1]));

        logger.info(
          "Дані успішно прочитано. Запуск алгоритму Isolation Forest...",
        );

        // Ініціалізація та навчання моделі Isolation Forest
        const forest = new IsolationForest();
        forest.fit(trainingData);

        // Отримання оцінок аномальності для кожного рядка
        const scores = forest.predict(trainingData);

        // Сортування оцінок за спаданням для визначення порогу аномальності
        const sortedScores = [...scores].sort((a, b) => b - a);

        // Розрахунок кількості аномалій на основі коефіцієнта з файлу конфігурації
        let anomaliesCount = Math.ceil(
          scores.length * config.contamination_rate,
        );

        // Забезпечення наявності хоча б однієї аномалії (за потреби)
        if (anomaliesCount === 0) anomaliesCount = 1;

        // Визначення порогового значення (threshold) для класифікації
        const threshold = sortedScores[anomaliesCount - 1];

        // Маркування вихідних даних: додавання прапорця is_anomaly
        const analyzedData = results.map((row, index) => {
          const isAnomaly = scores[index] >= threshold;
          return { ...row, is_anomaly: isAnomaly };
        });

        // Логування результатів аналізу
        logger.info(
          `Аналіз завершено. Знайдено аномалій: ${analyzedData.filter((d) => d.is_anomaly).length}`,
        );

        // Видалення тимчасового файлу після успішного аналізу
        fs.unlinkSync(filePath);

        // Відправка результатів клієнту у форматі JSON
        res.json({
          success: true,
          data: analyzedData,
          columns: [featureCol1, featureCol2],
        });
      } catch (error) {
        // Обробка помилок під час парсингу або аналізу: логування, видалення файлу та відповідь клієнту
        logger.error(`Помилка під час аналізу: ${error.message}`);
        fs.unlinkSync(filePath);
        res.status(500).json({ error: error.message });
      }
    });
});

// Запуск сервера на порту, вказаному в конфігураційному файлі
app.listen(config.port, () => {
  logger.info(
    `Програму запущено (версія ${config.version}). Сервер працює на http://localhost:${config.port}`,
  );
});
