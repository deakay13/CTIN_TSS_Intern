const SPHttpClient = jest.fn();
SPHttpClient.configurations = { v1: {} };
const AadHttpClient = jest.fn();
AadHttpClient.configurations = { v1: {} };

module.exports = {
  AadHttpClient,
  SPHttpClient,
};
