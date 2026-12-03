import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

globalThis.window = { location: { pathname: "/" } };
const { initTracking, measurementPage } = await import("../assets/js/tracking.js");
delete globalThis.window;
const origin = "https://lunacreativa.com.co";

function element() {
  const listeners = new Map();
  return {
    children: [],
    dataset: {},
    attributes: new Map(),
    addEventListener: (event, callback) => listeners.set(event, callback),
    fire: (event, data) => listeners.get(event)?.(data),
    appendChild: function (child) { this.children.push(child); },
    setAttribute: function (name, value) { this.attributes.set(name, value); },
    removeAttribute: function (name) { this.attributes.delete(name); },
    querySelector: () => null,
    focus() {},
  };
}

function setup(path, priorDecision = null, storageFails = false) {
  const doc = Object.assign(element(), { head: element(), body: element(), createElement: element });
  const footer = element();
  doc.querySelector = (selector) => selector === ".global-footer__bottom > div" ? footer : null;
  let stored = priorDecision;
  let reloads = 0;
  const win = Object.assign(element(), {
    location: { href: origin + path, reload: () => reloads++ },
    localStorage: {
      getItem: (key) => {
        assert.equal(key, "luna_tracking_consent");
        if (storageFails) throw Error("storage disabled");
        return stored;
      },
      setItem: (key, value) => {
        assert.equal(key, "luna_tracking_consent");
        if (storageFails) throw Error("storage disabled");
        stored = value;
      },
    },
  });
  const tracking = initTracking(win, doc);
  tracking.addPreferencesControl();
  tracking.recordView();
  return {
    doc, win, tracking, footer,
    scripts: () => doc.head.children.filter(({ src }) => src),
    views: () => win.dataLayer.filter(({ event }) => event === "view_content"),
    stored: () => stored,
    reloads: () => reloads,
    setStored: (value) => { stored = value; },
    choose: (consent) => doc.body.children[0].fire("click", {
      target: { closest: () => ({ dataset: { consent } }) },
    }),
  };
}

for (const [path, file] of [["/", "index.html"], ["/servicios/", "servicios/index.html"]]) {
  test(`${path}: la entrada compartida carga GTM una vez y solo después de aceptar`, () => {
    assert.match(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /assets\/js\/app\.js\?v=20261203-consent/);
    const page = setup(path);
    assert.equal(page.scripts().length, 0);
    assert.deepEqual(page.views(), []);
    assert.equal(page.win.dataLayer[0][2].analytics_storage, "denied");
    page.choose("accepted");
    page.tracking.recordView();
    assert.equal(page.stored(), "accepted");
    assert.equal(page.scripts().length, 1);
    assert.equal(page.scripts()[0].src, "https://www.googletagmanager.com/gtm.js?id=GTM-NB2DF34V");
    assert.equal(page.win.dataLayer[1][2].analytics_storage, "granted");
    for (const key of ["ad_storage", "ad_user_data", "ad_personalization"]) {
      assert.equal(page.win.dataLayer[1][2][key], "denied");
    }
    assert.deepEqual(page.views().map(({ page_path }) => page_path), [path]);
  });
}

test("rechazar o tener un rechazo guardado no carga GTM", () => {
  const page = setup("/");
  page.choose("rejected");
  assert.equal(page.stored(), "rejected");
  assert.equal(page.scripts().length, 0);
  assert.deepEqual(page.views(), []);
  const revisit = setup("/servicios/", page.stored());
  assert.equal(revisit.doc.body.children.length, 0);
  assert.equal(revisit.scripts().length, 0);
});

test("el permiso guardado se conserva y registra las vistas de navegación interna", () => {
  const page = setup("/", "accepted");
  assert.equal(page.tracking.needsFullNavigation("/servicios/"), false);
  page.win.location.href = origin + "/servicios/";
  page.tracking.recordView();
  page.tracking.recordView();
  assert.equal(page.scripts().length, 1);
  assert.deepEqual(page.views().map(({ page_path }) => page_path), ["/", "/servicios/"]);
  page.doc.fire("click", { target: { closest: () => ({ hostname: "wa.me", href: "https://wa.me/?text=privado" }) } });
  const contact = page.win.dataLayer.at(-1);
  assert.equal(contact.event, "whatsapp_click");
  assert.doesNotMatch(JSON.stringify(contact), /privado|wa\.me/);
});

test("revocar desde el pie guarda el rechazo, deniega y recarga", () => {
  const page = setup("/servicios/", "accepted");
  page.footer.children[0].fire("click");
  page.choose("rejected");
  assert.equal(page.stored(), "rejected");
  assert.equal(page.win.dataLayer.at(-1)[2].analytics_storage, "denied");
  assert.equal(page.reloads(), 1);
  assert.equal(setup("/servicios/", page.stored()).scripts().length, 0);
});

test("la revocación desde otra pestaña desactiva el contenedor", () => {
  const page = setup("/", "accepted");
  page.setStored("rejected");
  page.win.fire("storage", { key: "luna_tracking_consent" });
  assert.equal(page.win.dataLayer.at(-1)[2].analytics_storage, "denied");
  assert.equal(page.reloads(), 1);
});

test("sin almacenamiento no se mide hasta una elección expresa", () => {
  const page = setup("/", null, true);
  assert.equal(page.scripts().length, 0);
  page.choose("accepted");
  assert.equal(page.scripts().length, 1);
  assert.equal(page.views().length, 1);
});

test("no inicia el contenedor en formularios, pedidos ni URLs con datos libres", () => {
  const home = setup("/", "accepted");
  for (const path of ["/visita/", "/checkout/", "/seguimiento/?codigo=abc", "/catalogo/?q=texto", "/producto/?slug=p&editar=123"]) {
    assert.equal(measurementPage(new URL(origin + path)), null);
    const other = setup(path, "accepted");
    assert.equal(other.scripts().length, 0);
    assert.equal(home.tracking.needsFullNavigation(path), true);
    assert.equal(other.tracking.needsFullNavigation("/"), true);
  }
  assert.deepEqual(measurementPage(new URL(origin + "/catalogo/?categoria=avisos")), { path: "/catalogo/", type: "catalog" });
});
