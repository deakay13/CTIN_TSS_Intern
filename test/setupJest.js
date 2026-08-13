// react-test-renderer cannot reconcile a ReactDOM portal. Keep portal content
// in the renderer tree while running unit tests; production still uses portals.
jest.mock("react-dom", () => {
  const actual = jest.requireActual("react-dom");
  return {
    ...actual,
    createPortal: (children) => children,
  };
});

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

if (typeof global.navigator === "undefined") {
  global.navigator = global.window.navigator;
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
