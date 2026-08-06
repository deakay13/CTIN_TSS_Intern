const apps = [];

const initializeApp = (config) => {
  const app = { config };
  apps.push(app);
  return app;
};

const getApps = () => apps.slice();

const getApp = () => {
  if (!apps.length) throw new Error("Firebase app has not been initialized.");
  return apps[0];
};

module.exports = { initializeApp, getApp, getApps };
