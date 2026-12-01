import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key),
  setItem: (key, value) => storage.set(key, value),
};

const cart = await import("../assets/js/cart.js");
const product = {
  id: 42,
  slug: "bolas-navidenas-personalizadas",
  nombre: "Bolas navideñas personalizadas",
  precio_base: 15000,
  opciones_producto: [
    {
      id: 1,
      codigo: "diseno_bola_navidena",
      label: "Diseño",
      valores: [
        { id: 10, valor: "mono_con_filigrana", label: "Moño con filigrana" },
        { id: 11, valor: "copo_de_nieve", label: "Copo de nieve" },
        { id: 13, valor: "mono_con_ondas", label: "Moño con ondas" },
      ],
    },
    {
      id: 2,
      codigo: "color_bola_navidena",
      label: "Color",
      valores: [
        { id: 21, valor: "verde", label: "Verde" },
        { id: 22, valor: "rojo", label: "Rojo" },
        { id: 23, valor: "plateado", label: "Plateado" },
      ],
    },
  ],
  personalizaciones: [{ codigo: "nombre", label: "Nombre para la bola", tipo: "texto", requerido: true }],
};

const ornament = (nombre, design, color) => ({ nombre, "diseno_bola_navidena": design, "color_bola_navidena": color });
const valentina = ornament("  Valentina  ", "mono_con_filigrana", "plateado");
const santiago = ornament("Santiago", "copo_de_nieve", "verde");

beforeEach(() => {
  storage.clear();
  cart.state.draft = null;
  cart.state.cart = [];
  cart.hydrateProductState(product);
});

test("keeps each name, design and color in a separate checkout line", () => {
  cart.addOrnamentsToCart(product, [valentina, santiago]);

  const [first, second] = cart.checkoutCartItems();
  assert.deepEqual([first.opciones, second.opciones], [[10, 23], [11, 21]]);
  assert.deepEqual([first.personalizaciones.nombre, second.personalizaciones.nombre], ["Valentina", "Santiago"]);
  assert.deepEqual([first.cantidad, second.cantidad], [1, 1]);
  assert.equal(cart.cartSubtotal(), 30000);
});

test("rejects the entire batch when any name or selection is missing", () => {
  assert.throws(() => cart.addOrnamentsToCart(product, [valentina, { ...santiago, nombre: "  " }]), /nombre/);
  assert.throws(() => cart.addOrnamentsToCart(product, [valentina, { ...santiago, "color_bola_navidena": "azul" }]), /color/);
  assert.equal(cart.cartQuantity(), 0);
  assert.deepEqual(JSON.parse(storage.get("luna_creativa_tienda")).cart, []);
});

test("editing a named ornament updates just its line and retains a single unit", () => {
  cart.addOrnamentsToCart(product, [valentina, santiago]);
  const [first, second] = cart.state.cart;
  cart.updateQuantity(first.id, 1);
  cart.hydrateProductState(product, first.id);
  assert.deepEqual(cart.activePersonalization().values, { ...valentina, nombre: "Valentina" });

  cart.addOrnamentsToCart(product, [ornament("Isabella", "mono_con_ondas", "rojo")]);
  assert.deepEqual(cart.state.cart.map(({ id, quantity }) => [id, quantity]), [[first.id, 1], [second.id, 1]]);
  assert.equal(cart.checkoutCartItems()[0].personalizaciones.nombre, "Isabella");
  assert.equal(cart.checkoutCartItems()[1].personalizaciones.nombre, "Santiago");
});
