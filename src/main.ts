// Throwaway page: shows how keyboard dictation reaches a web page.
// It only reads the text box and never writes to it during dictation.

function find<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element as T;
}

const input = find<HTMLTextAreaElement>("input");
const transcript = find("transcript");
const log = find("log");
const copyButton = find<HTMLButtonElement>("copy");

const installed = window.matchMedia("(display-mode: standalone)").matches;
find("mode").textContent = `Opened from: ${installed ? "home screen" : "browser"}`;

// Checks that saved data survives closing the app.
const opens = Number(localStorage.getItem("opens") ?? 0) + 1;
localStorage.setItem("opens", String(opens));
find("opens").textContent = `Times opened here: ${opens}`;

let startTime: number | undefined;

function record(event: Event): void {
  startTime ??= event.timeStamp;
  const seconds = ((event.timeStamp - startTime) / 1000).toFixed(2);
  const details =
    event instanceof InputEvent
      ? ` ${event.inputType} data=${JSON.stringify(event.data)}`
      : "";
  log.textContent += `${seconds}s ${event.type}${details} text=${JSON.stringify(input.value)}\n`;
  log.scrollTop = log.scrollHeight;
}

input.addEventListener("input", (event) => {
  transcript.textContent = input.value;
  record(event);
});

for (const type of ["focus", "blur", "compositionstart", "compositionend"]) {
  input.addEventListener(type, record);
}

find("clear").addEventListener("click", () => {
  input.value = "";
  transcript.textContent = "";
  log.textContent = "";
  startTime = undefined;
});

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(log.textContent ?? "");
    copyButton.textContent = "Copied";
  } catch {
    copyButton.textContent = "Copy failed";
  }
  setTimeout(() => (copyButton.textContent = "Copy log"), 1500);
});
