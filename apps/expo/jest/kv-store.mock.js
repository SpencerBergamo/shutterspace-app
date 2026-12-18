// expo-sqlite's kv-store pulls in native modules (expo-asset) that jest can't load.
// An in-memory stand-in covering the sync API AppThemeContext uses.
const store = new Map();

const Storage = {
    getItemSync: (key) => (store.has(key) ? store.get(key) : null),
    setItemSync: (key, value) => {
        store.set(key, value);
    },
    removeItemSync: (key) => store.delete(key),
    clearSync: () => store.clear(),
};

module.exports = Storage;
module.exports.default = Storage;
