// The screen shown until the owner's computer answers.
const reason = document.getElementById("reason");
const input = document.querySelector("input");
const REASONS = {
  offline: "Сервер не відповідає. Можливо, комп'ютер вимкнений або змінилася його адреса.\nСпробую ще раз сам.",
  key: "Цей ключ більше не діє. Попроси новий архів.",
};

friend.onProblem((problem, address) => {
  reason.textContent = REASONS[problem];
  input.value ||= address;
});
document.querySelector("form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!await friend.move(input.value.trim())) reason.textContent = "Адреса має бути такою: 203.0.113.5:8443";
});
