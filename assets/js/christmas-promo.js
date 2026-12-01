import { withBase } from "./config.js?v=20260823-product-route";

const seenKey = "luna-creativa:promo-navidad-2026";
let loading = false;

function alreadySeen() {
  try {
    return Boolean(localStorage.getItem(seenKey));
  } catch {
    return true;
  }
}

export async function showChristmasPromo(onCampaignPage) {
  if (loading || !onCampaignPage() || alreadySeen() || typeof globalThis.HTMLDialogElement?.prototype.showModal !== "function") return;

  loading = true;
  const image = new Image(1280, 655);
  image.alt = "";
  image.src = withBase("/assets/img/campanas/adornos-navidenos-2026.jpg");
  try {
    await image.decode();
    if (document.hidden) {
      await new Promise((resolve) => {
        function onVisibilityChange() {
          if (document.hidden) return;
          document.removeEventListener("visibilitychange", onVisibilityChange);
          resolve();
        }
        document.addEventListener("visibilitychange", onVisibilityChange);
      });
    }
  } catch {
    return;
  } finally {
    loading = false;
  }

  if (!onCampaignPage() || alreadySeen() || document.querySelector("dialog[open]")) return;

  const dialog = document.createElement("dialog");
  dialog.className = "christmas-promo";
  dialog.setAttribute("aria-label", "Bolas navideñas personalizadas");
  const product = document.createElement("a");
  product.href = withBase("/producto/?slug=bolas-navidenas-personalizadas");
  product.setAttribute("aria-label", "Ver diseños y pedir mis bolas navideñas");
  product.append(image);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "christmas-promo__close";
  close.setAttribute("aria-label", "Cerrar promoción");
  close.autofocus = true;
  close.textContent = "×";
  dialog.append(product, close);

  try {
    localStorage.setItem(seenKey, "1");
  } catch {
    return;
  }

  document.body.append(dialog);
  dialog.showModal();
  const timer = setTimeout(() => dialog.close(), 5000);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    clearTimeout(timer);
    dialog.remove();
  }, { once: true });
}
