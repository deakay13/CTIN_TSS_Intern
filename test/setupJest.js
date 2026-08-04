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
    body: { appendChild: () => undefined, getAttribute: () => null },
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
