function createLocalStore(key, normalize) {
  let memory = normalize(null);
  let storageAvailable = true;

  function read() {
    if (!storageAvailable) return memory;
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {
      storageAvailable = false;
      return memory;
    }
    try {
      memory = normalize(JSON.parse(raw));
    } catch {
      memory = normalize(null);
    }
    return memory;
  }

  function update(change) {
    function save() {
      const next = change(read());
      if (next === null) return false;
      memory = normalize(next);
      if (storageAvailable) {
        try {
          localStorage.setItem(key, JSON.stringify(memory));
        } catch {
          storageAvailable = false;
        }
      }
      document.dispatchEvent(new Event(key));
      return true;
    }
    // Вкладки по очереди читают и обновляют одну запись.
    if (!navigator.locks) return Promise.resolve(save());
    return navigator.locks.request(key, save).catch(error => {
      if (error.name === 'SecurityError') return save();
      throw error;
    });
  }

  function subscribe(listener) {
    document.addEventListener(key, listener);
    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) listener();
    });
    window.addEventListener('pageshow', listener);
  }

  return {read, update, subscribe};
}
