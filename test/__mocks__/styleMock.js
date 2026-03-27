const styleMock = new Proxy(
  {},
  {
    get: (_, prop) => {
      if (prop === "__esModule") {
        return true;
      }
      if (prop === "default") {
        return styleMock;
      }
      return String(prop);
    },
  }
);

module.exports = styleMock;
module.exports.default = styleMock;
