/** A small message that pops up at the bottom of the screen and fades away by itself. */

const DEFAULT_DURATION_MS = 2600;
let hideTimer = null;

export function showToast(message, durationMs = DEFAULT_DURATION_MS) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.setAttribute("role", "status"); // read out by screen readers
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toast.classList.remove("show"), durationMs);
}
