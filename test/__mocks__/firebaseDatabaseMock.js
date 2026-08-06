const getDatabase = (app) => ({ app });

const ref = (database, path) => ({ database, path });

const set = async () => undefined;

const onValue = (_reference, onNext) => {
  if (typeof onNext === "function") onNext({ val: () => null });
  return () => undefined;
};

module.exports = { getDatabase, ref, set, onValue };
