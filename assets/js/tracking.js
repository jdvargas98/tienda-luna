import { withBase } from "./config.js?v=20260823-product-route";

const containerId = "GTM-NB2DF34V";
const consentKey = "luna_tracking_consent";
const publicPages = new Map([
  ["/", "home"],
  ["/servicios/", "services"],
  ["/catalogo/", "catalog"],
  ["/producto/", "product"],
]);

export function measurementPage(url) {
  const route = url.pathname.replace(/^\/tienda(?=\/|$)/, "").replace(/\/(?:index\.html)?$/, "");
  const path = route ? `${route}/` : "/";
  if (!publicPages.has(path) || (url.hash && url.hash !== "#app")) return null;
  const permittedParameter = { "/catalogo/": "categoria", "/producto/": "slug" }[path];
  for (const [key, value] of url.searchParams) {
    if (key !== permittedParameter || !/^[a-z0-9][a-z0-9-]{0,119}$/i.test(value)) return null;
  }
  return { path, type: publicPages.get(path) };
}

export function initTracking(win = window, doc = document) {
  let loaded = false;
  let lastView = "";
  let banner;
  let returnFocus;
  const dataLayer = (win.dataLayer = win.dataLayer || []);

  function readDecision() {
    try {
      return win.localStorage.getItem(consentKey);
    } catch {
      return null;
    }
  }

  let decision = readDecision();
  function gtag() {
    dataLayer.push(arguments);
  }

  function consentCommand(action, analytics) {
    gtag("consent", action, {
      analytics_storage: analytics,
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }

  consentCommand("default", "denied");
  const css = doc.createElement("link");
  css.rel = "stylesheet";
  css.href = withBase("/assets/css/tracking.css?v=20261203-consent");
  doc.head.appendChild(css);

  function currentUrl() {
    return new URL(win.location.href);
  }

  function emit(event, page) {
    dataLayer.push({
      event,
      page_type: page.type,
      page_path: page.path,
      site_section: "web_principal",
      product: "luna_creativa_web",
      ...(event === "whatsapp_click" ? { cta_type: "whatsapp" } : {}),
    });
  }

  function recordView() {
    const url = currentUrl();
    const page = measurementPage(url);
    if (!page) {
      banner?.setAttribute("hidden", "");
      // Una navegación interna nunca debe dejar activo GTM en una página de pedido.
      if (loaded) win.location.reload();
      return;
    }
    if (decision === "rejected" || decision === "accepted") banner?.setAttribute("hidden", "");
    else showPreferences(false);
    if (decision !== "accepted") return;

    if (!loaded) {
      loaded = true;
      consentCommand("update", "granted");
      dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = doc.createElement("script");
      script.async = true;
      script.dataset.gtmId = containerId;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${containerId}`;
      doc.head.appendChild(script);
    }
    const key = url.pathname + url.search;
    if (lastView === key) return;
    lastView = key;
    emit("view_content", page);
  }

  function choose(value) {
    decision = value;
    try {
      win.localStorage.setItem(consentKey, decision);
    } catch {
      // Si el almacenamiento no está disponible, la elección solo vive en esta página.
    }
    banner?.setAttribute("hidden", "");
    if (decision === "rejected" && loaded) {
      consentCommand("update", "denied");
      win.location.reload();
      return;
    }
    recordView();
  }

  function showPreferences(trigger) {
    returnFocus = trigger || null;
    if (!banner) {
      banner = doc.createElement("section");
      banner.className = "tracking-consent";
      banner.setAttribute("aria-label", "Preferencias de medición");
      banner.innerHTML = `
        <div>
          <strong>Preferencias de privacidad</strong>
          <p>Con tu permiso usamos analítica para entender cómo se usa el sitio. Puedes continuar sin medición y cambiar tu elección cuando quieras.</p>
          <a href="${withBase("/legal/politica-privacidad.html")}">Política de privacidad</a>
        </div>
        <div class="tracking-consent__actions">
          <button type="button" data-consent="rejected">Continuar sin medición</button>
          <button type="button" data-consent="accepted">Aceptar medición</button>
        </div>`;
      banner.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-consent]");
        if (!button) return;
        choose(button.dataset.consent);
        returnFocus?.focus();
      });
      doc.body.appendChild(banner);
    }
    banner.removeAttribute("hidden");
    if (trigger) banner.querySelector("button")?.focus();
  }

  function syncDecision() {
    const stored = readDecision();
    if (stored === decision) return;
    if (loaded && stored !== "accepted") {
      consentCommand("update", "denied");
      win.location.reload();
    } else {
      decision = stored;
      recordView();
    }
  }

  win.addEventListener("storage", (event) => {
    if (event.key === consentKey || event.key === null) syncDecision();
  });
  win.addEventListener("pageshow", (event) => {
    if (event.persisted) syncDecision();
  });
  doc.addEventListener("click", (event) => {
    if (!loaded || decision !== "accepted") return;
    const page = measurementPage(currentUrl());
    const link = event.target.closest("a[href]");
    if (page && link && ["wa.me", "api.whatsapp.com"].includes(link.hostname)) emit("whatsapp_click", page);
  }, true);

  function addPreferencesControl() {
    const footer = doc.querySelector(".global-footer__bottom > div");
    if (!footer) return;
    const button = doc.createElement("button");
    button.type = "button";
    button.dataset.consentSettings = "";
    button.textContent = "Preferencias de medición";
    button.addEventListener("click", () => showPreferences(button));
    footer.appendChild(button);
  }

  return {
    addPreferencesControl,
    recordView,
    needsFullNavigation: (href) => {
      const target = new URL(href, win.location.href);
      return Boolean(measurementPage(target)) !== Boolean(measurementPage(currentUrl()));
    },
  };
}
