// Очікуємо повного завантаження DOM-дерева перед виконанням скриптів
document.addEventListener("DOMContentLoaded", () => {
  // Отримання посилань на основні HTML-елементи інтерфейсу
  const fileInput = document.getElementById("fileInput");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const statusDiv = document.getElementById("status");
  const downloadJsonBtn = document.getElementById("downloadJsonBtn");

  // Змінні для зберігання стану графіка та проаналізованих даних
  let chartInstance = null;
  let analyzedData = null;

  // --- ОБРОБНИК КНОПКИ "АНАЛІЗУВАТИ" ---
  analyzeBtn.addEventListener("click", async () => {
    // Перевірка, чи користувач обрав файл
    const file = fileInput.files[0];
    if (!file) {
      showStatus("Помилка: Виберіть CSV файл перед аналізом!", "error");
      return;
    }

    // Формування об'єкта FormData для відправки файлу на сервер
    const formData = new FormData();
    formData.append("logfile", file);

    // Оновлення статусу інтерфейсу перед початком запиту
    showStatus("Йде аналіз даних. Зачекайте...", "");
    downloadBtn.disabled = true;
    downloadJsonBtn.disabled = true;

    try {
      // Відправка POST-запиту до API для аналізу файлу
      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      // Отримання відповіді у форматі JSON
      const result = await response.json();

      // Перевірка статусу відповіді: якщо помилка, генеруємо виключення
      if (!response.ok) {
        throw new Error(result.error || "Невідома помилка сервера");
      }

      // Збереження результатів аналізу
      analyzedData = result.data;

      // Підрахунок кількості знайдених аномалій
      const anomaliesCount = analyzedData.filter((d) => d.is_anomaly).length;

      // Виведення повідомлення про успішне завершення аналізу
      showStatus(
        `Успіх! Знайдено підозрілих записів (аномалій): ${anomaliesCount}`,
        "success",
      );

      // Візуалізація даних на графіку за допомогою перших двох колонок
      drawChart(result.data, result.columns[0], result.columns[1]);

      // Розблокування кнопки для завантаження звіту
      downloadBtn.disabled = false;
      downloadJsonBtn.disabled = false;
    } catch (error) {
      // Виведення повідомлення про помилку, якщо щось пішло не так
      showStatus(`Помилка: ${error.message}`, "error");
    }
  });

  // --- ОБРОБНИК КНОПКИ "ЗАВАНТАЖИТИ ЗВІТ" ---
  downloadBtn.addEventListener("click", () => {
    // Перевірка наявності даних для завантаження
    if (!analyzedData) return;

    // Відбір лише аномальних записів для експорту
    const anomalies = analyzedData.filter((d) => d.is_anomaly);
    if (anomalies.length === 0) {
      alert("Аномалій не знайдено, звіт порожній.");
      return;
    }

    // Формування вмісту CSV-файлу: створення рядка із заголовками
    const keys = Object.keys(anomalies[0]);

    // Додавання даних по кожному аномальному рядку
    const csvContent = [
      keys.join(","),
      ...anomalies.map((row) => keys.map((k) => row[k]).join(",")),
    ].join("\n");

    // Створення Blob-об'єкта (бінарних даних) для генерації файлу
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);

    // Програмне створення посилання (тег <a>) для ініціалізації завантаження
    const a = document.createElement("a");
    a.href = url;
    a.download = "anomaly_report.csv"; // Назва файлу при завантаженні

    // Додавання посилання в DOM, клік по ньому та видалення
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });

  // Додавання обробника події (встав це в середину DOMContentLoaded)
  downloadJsonBtn.addEventListener("click", () => {
    if (!analyzedData) return;

    const anomalies = analyzedData.filter((d) => d.is_anomaly);
    if (anomalies.length === 0) {
      alert("Аномалій не знайдено, звіт порожній.");
      return;
    }

    // Конвертація даних у формат JSON
    const jsonContent = JSON.stringify(anomalies, null, 2);
    const blob = new Blob([jsonContent], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "anomaly_report.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });

  // --- ДОПОМІЖНІ ФУНКЦІЇ ---

  /**
   * Відображає текстове повідомлення та застосовує CSS-клас для стилізації (наприклад, колір).
   */
  function showStatus(message, className) {
    statusDiv.textContent = message;
    statusDiv.className = className;
  }

  /**
   * Будує Scatter-графік (точкову діаграму) за допомогою бібліотеки Chart.js.
   */
  function drawChart(data, colX, colY) {
    const ctx = document.getElementById("anomalyChart").getContext("2d");

    // Знищення попереднього екземпляра графіка для уникнення накладання нового поверх старого
    if (chartInstance) chartInstance.destroy();

    // Підготовка масивів точок для нормальних даних
    const normalPoints = data
      .filter((d) => !d.is_anomaly)
      .map((d) => ({ x: d[colX], y: d[colY] }));

    // Підготовка масивів точок для аномальних даних
    const anomalyPoints = data
      .filter((d) => d.is_anomaly)
      .map((d) => ({ x: d[colX], y: d[colY] }));

    // Ініціалізація та налаштування конфігурації нового графіка
    chartInstance = new Chart(ctx, {
      type: "scatter", // Тип графіка: точкова діаграма
      data: {
        datasets: [
          {
            label: "Нормальна поведінка",
            data: normalPoints,
            backgroundColor: "rgba(54, 162, 235, 0.5)", // Синій колір для нормальних точок
            pointRadius: 4,
          },
          {
            label: "Аномалії (Підозрілі)",
            data: anomalyPoints,
            backgroundColor: "rgba(255, 99, 132, 1)", // Червоний колір для аномалій
            pointStyle: "crossRot", // Форма точки у вигляді хрестика
            pointRadius: 8,
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        scales: {
          x: { title: { display: true, text: colX } }, // Підпис вісі X
          y: { title: { display: true, text: colY } }, // Підпис вісі Y
        },
      },
    });
  }
});
