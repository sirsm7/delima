import { getEnv, getEnvReady } from './config.js';

const DEFAULT_TIMEOUT_MS = 8000;
const POLL_INTERVAL_MS = 100;

const widgets = new Map();
const pendingSeq = new Map();

function resolveContainer(containerOrId) {
  if (typeof document === 'undefined' || !containerOrId) {
    return null;
  }
  if (typeof containerOrId === 'string') {
    return document.getElementById(containerOrId);
  }
  return containerOrId;
}

function resolveTheme(requestedTheme) {
  if (requestedTheme === 'light' || requestedTheme === 'dark' || requestedTheme === 'auto') {
    return requestedTheme;
  }
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

function normalizeCallbacks(callbackOrOptions) {
  if (typeof callbackOrOptions === 'function') {
    return {
      onToken: callbackOrOptions,
      onExpired: null,
      onError: null,
      theme: null
    };
  }
  if (callbackOrOptions && typeof callbackOrOptions === 'object') {
    return {
      onToken: typeof callbackOrOptions.onToken === 'function' ? callbackOrOptions.onToken : null,
      onExpired: typeof callbackOrOptions.onExpired === 'function' ? callbackOrOptions.onExpired : null,
      onError: typeof callbackOrOptions.onError === 'function' ? callbackOrOptions.onError : null,
      theme: callbackOrOptions.theme || null
    };
  }
  return {
    onToken: null,
    onExpired: null,
    onError: null,
    theme: null
  };
}

function getNextSeq(key) {
  const next = (pendingSeq.get(key) || 0) + 1;
  pendingSeq.set(key, next);
  return next;
}

function isCurrentSeq(key, seq) {
  return pendingSeq.get(key) === seq;
}

function removeWidgetInstance(api, widgetId) {
  if (!api || widgetId === null || widgetId === undefined) return;
  if (typeof api.remove !== 'function') return;
  try {
    api.remove(widgetId);
  } catch {
  }
}

export function waitForApi(timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Skrip keselamatan Cloudflare Turnstile tidak tersedia di luar pelayar.'));
  }

  if (window.turnstile && typeof window.turnstile.render === 'function') {
    return Promise.resolve(window.turnstile);
  }

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        window.clearInterval(timer);
        resolve(window.turnstile);
        return;
      }

      if (Date.now() - startedAt >= timeoutMs) {
        window.clearInterval(timer);
        reject(new Error('Skrip keselamatan Cloudflare Turnstile gagal dimuatkan. Sila muat semula halaman.'));
      }
    }, POLL_INTERVAL_MS);
  });
}

export async function renderWidget(key, containerOrId, callbackOrOptions = null) {
  const seq = getNextSeq(key);
  const options = normalizeCallbacks(callbackOrOptions);

  await getEnvReady();
  if (!isCurrentSeq(key, seq)) {
    return null;
  }

  const env = getEnv();
  const siteKey = env && env.TURNSTILE_SITE_KEY ? String(env.TURNSTILE_SITE_KEY).trim() : '';
  if (!siteKey) {
    throw new Error('Kunci tapak Cloudflare Turnstile tidak dikonfigurasikan.');
  }

  const container = resolveContainer(containerOrId);
  if (!container || !container.isConnected) {
    return null;
  }

  const api = await waitForApi();
  if (!isCurrentSeq(key, seq) || !container.isConnected) {
    return null;
  }

  const resolvedTheme = resolveTheme(options.theme);
  const existing = widgets.get(key);

  if (existing && existing.widgetId !== null) {
    if (existing.container === container && existing.theme === resolvedTheme) {
      existing.token = '';
      existing.onToken = options.onToken;
      existing.onExpired = options.onExpired;
      existing.onError = options.onError;
      try {
        api.reset(existing.widgetId);
        return existing.widgetId;
      } catch {
        removeWidgetInstance(api, existing.widgetId);
        widgets.delete(key);
      }
    } else {
      removeWidgetInstance(api, existing.widgetId);
      widgets.delete(key);
    }
  }

  container.textContent = '';

  const entry = {
    widgetId: null,
    token: '',
    container,
    theme: resolvedTheme,
    onToken: options.onToken,
    onExpired: options.onExpired,
    onError: options.onError
  };

  widgets.set(key, entry);

  try {
    entry.widgetId = api.render(container, {
      sitekey: siteKey,
      theme: resolvedTheme,
      callback: (token) => {
        if (widgets.get(key) !== entry) return;
        entry.token = token || '';
        if (typeof entry.onToken === 'function') {
          entry.onToken(entry.token);
        }
      },
      'expired-callback': () => {
        if (widgets.get(key) !== entry) return;
        entry.token = '';
        if (typeof entry.onExpired === 'function') {
          entry.onExpired();
        }
      },
      'timeout-callback': () => {
        if (widgets.get(key) !== entry) return;
        entry.token = '';
        if (typeof entry.onExpired === 'function') {
          entry.onExpired();
        }
      },
      'error-callback': (errorCode) => {
        if (widgets.get(key) !== entry) return;
        entry.token = '';
        if (typeof entry.onError === 'function') {
          entry.onError(errorCode);
        }
      }
    });
  } catch (err) {
    if (widgets.get(key) === entry) {
      widgets.delete(key);
    }
    throw err;
  }

  return entry.widgetId;
}

export function getToken(key) {
  const entry = widgets.get(key);
  if (!entry) return '';
  if (entry.token) return entry.token;
  if (
    typeof window !== 'undefined' &&
    window.turnstile &&
    entry.widgetId !== null &&
    typeof window.turnstile.getResponse === 'function'
  ) {
    try {
      return window.turnstile.getResponse(entry.widgetId) || '';
    } catch {
      return '';
    }
  }
  return '';
}

export function resetWidget(key) {
  const entry = widgets.get(key);
  if (!entry) return;
  entry.token = '';
  if (
    typeof window !== 'undefined' &&
    window.turnstile &&
    entry.widgetId !== null &&
    typeof window.turnstile.reset === 'function'
  ) {
    try {
      window.turnstile.reset(entry.widgetId);
    } catch {
    }
  }
}

export function removeWidget(key) {
  getNextSeq(key);
  const entry = widgets.get(key);
  if (!entry) return;
  widgets.delete(key);
  if (typeof window !== 'undefined' && window.turnstile) {
    removeWidgetInstance(window.turnstile, entry.widgetId);
  }
  if (entry.container && entry.container.isConnected) {
    entry.container.textContent = '';
  }
}

export function clearAllWidgets() {
  for (const key of Array.from(widgets.keys())) {
    removeWidget(key);
  }
}

export const TurnstileManager = {
  waitForApi,
  renderWidget,
  getToken,
  reset: resetWidget,
  remove: removeWidget,
  clearAll: clearAllWidgets
};