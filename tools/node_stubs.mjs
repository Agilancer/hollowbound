// Browser things the game's modules touch at import time, stubbed so the headless checks (check_nav, check_bot) can
// import the real brain / body / layout code under node.
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, construct: () => noop });
globalThis.window = globalThis;
if (!globalThis.OffscreenCanvas) globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return noop; } };
if (!globalThis.document) globalThis.document = noop;
if (!globalThis.Image) globalThis.Image = class {};
if (!globalThis.localStorage) globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
