// Small notes that last as long as the tab. A browser can refuse storage; then we forget.
export const recall = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
export const note = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* forgotten */ } };
