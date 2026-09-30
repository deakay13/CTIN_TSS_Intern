// react-test-renderer cannot reconcile a ReactDOM portal. Keep portal content
// in the renderer tree while running unit tests; production still uses portals.
jest.mock("react-dom", () => {
  const actual = jest.requireActual("react-dom");
  return {
    ...actual,
    createPortal: (children) => children,
  };
});

// React 17 Scheduler treats our window stub as a browser and opens a Node
// MessagePort that keeps Jest alive. Select its setTimeout fallback before
// creating the stub or loading React; leave real DOM test environments alone.
if (typeof global.window === "undefined") {
  global.MessageChannel = undefined;
}

if (typeof global.document === "undefined") {
  const createElement = (tagName) => {
    const childNodes = [];
    return {
      tagName: String(tagName).toUpperCase(),
      childNodes,
      nextElementSibling: null,
      sheet: {
        cssRules: [],
        insertRule(rule) {
          this.cssRules.push(rule);
        },
      },
      style: {},
      setAttribute: () => undefined,
      appendChild: (node) => {
        childNodes.push(node);
        return node;
      },
    };
  };
  const head = {
    childNodes: [],
    appendChild(node) {
      this.childNodes.push(node);
      return node;
    },
    insertBefore(node, before) {
      const index = before ? this.childNodes.indexOf(before) : -1;
      if (index >= 0) this.childNodes.splice(index, 0, node);
      else this.childNodes.push(node);
      return node;
    },
    contains: (node) => head.childNodes.includes(node),
    querySelector: () => null,
  };
  global.document = {
    documentElement: { style: {}, getAttribute: () => null },
    head,
    body: { appendChild: () => undefined, removeChild: () => undefined, getAttribute: () => null },
    createElement,
    createTextNode: (text) => ({ textContent: text }),
  };
}

if (typeof global.window === "undefined") {
  global.window = {
    document: global.document,
    navigator: { userAgent: "node" },
    location: { hostname: "test", href: "http://test" },
    requestAnimationFrame: (callback) => setTimeout(callback, 0),
    cancelAnimationFrame: (handle) => clearTimeout(handle),
  };
}

if (typeof global.document.body.getAttribute !== "function") {
  global.document.body.getAttribute = () => null;
}

if (typeof global.window.addEventListener !== "function") {
  global.window.addEventListener = () => undefined;
}
if (typeof global.window.removeEventListener !== "function") {
  global.window.removeEventListener = () => undefined;
}
if (typeof global.window.setTimeout !== "function") {
  global.window.setTimeout = setTimeout;
}
if (typeof global.window.clearTimeout !== "function") {
  global.window.clearTimeout = clearTimeout;
}
if (typeof global.window.requestAnimationFrame !== "function") {
  global.window.requestAnimationFrame = (callback) => setTimeout(callback, 0);
}
if (typeof global.window.cancelAnimationFrame !== "function") {
  global.window.cancelAnimationFrame = (handle) => clearTimeout(handle);
}
if (typeof global.requestAnimationFrame !== "function") {
  global.requestAnimationFrame = global.window.requestAnimationFrame;
}
if (typeof global.cancelAnimationFrame !== "function") {
  global.cancelAnimationFrame = global.window.cancelAnimationFrame;
}
if (typeof global.window.confirm !== "function") {
  global.window.confirm = () => true;
}
if (!global.window.localStorage) {
  const values = new Map();
  const storage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
    key: (index) => Array.from(values.keys())[index] || null,
  };
  Object.defineProperty(storage, "length", { get: () => values.size });
  global.window.localStorage = storage;
}
if (global.document.defaultView !== global.window) {
  global.document.defaultView = global.window;
}
// Fluent UI reads this before rendering and otherwise attempts real DOM style
// injection in the Node renderer. Production does not load this setup file.
global.window.FabricConfig = {
  ...(global.window.FabricConfig || {}),
  mergeStyles: { ...(global.window.FabricConfig?.mergeStyles || {}), injectionMode: 0 },
};
if (!global.document.body.classList) {
  global.document.body.classList = { add: () => undefined, remove: () => undefined, contains: () => false };
}
if (!global.document.documentElement.classList) {
  global.document.documentElement.classList = { add: () => undefined, remove: () => undefined, contains: () => false };
}
if (typeof global.document.querySelector !== "function") {
  global.document.querySelector = () => null;
}
if (typeof global.document.body.querySelector !== "function") {
  global.document.body.querySelector = () => null;
}
if (typeof global.document.body.contains !== "function") {
  global.document.body.contains = () => false;
}
if (typeof global.document.body.addEventListener !== "function") {
  global.document.body.addEventListener = () => undefined;
}
if (typeof global.document.body.removeEventListener !== "function") {
  global.document.body.removeEventListener = () => undefined;
}

if (typeof global.navigator === "undefined") {
  global.navigator = global.window.navigator;
}

if (typeof global.crypto === "undefined") {
  global.crypto = require("crypto").webcrypto;
}

// Jest's Node VM does not consistently expose the host AbortController even
// when the supported Node runtime has one. Reuse the native implementation so
// repository cancellation tests exercise the same API shape as production.
if (typeof global.AbortController === "undefined") {
  const vm = require("vm");
  const NativeAbortController = vm.runInThisContext("AbortController");
  const NativeAbortSignal = vm.runInThisContext("AbortSignal");
  global.AbortController = NativeAbortController;
  global.AbortSignal = NativeAbortSignal;
  if (typeof global.DOMException === "undefined") {
    global.DOMException = vm.runInThisContext("DOMException");
  }
}

// Jest's jsdom environment does not expose Node's setImmediate consistently,
// while the React test-renderer helper uses it to flush async work.
if (typeof global.setImmediate !== "function") {
  global.setImmediate = (callback, ...args) => setTimeout(callback, 0, ...args);
}

if (typeof global.window.matchMedia !== "function") {
  global.window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  });
}

if (typeof global.ResizeObserver === "undefined") {
  global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof global.window.scrollTo !== "function") {
  global.window.scrollTo = () => undefined;
}

if (typeof global.Element !== "undefined" && typeof global.Element.prototype.scrollIntoView !== "function") {
  global.Element.prototype.scrollIntoView = () => undefined;
}

try {
  const { setWarningCallback } = require("@fluentui/utilities");
  if (typeof setWarningCallback === "function") {
    setWarningCallback((message) => {
      if (typeof message === "string" && message.includes("was used but not registered")) {
        return;
      }
      console.warn(message);
    });
  }
} catch {
  // Ignored if @fluentui/utilities is unavailable
}

