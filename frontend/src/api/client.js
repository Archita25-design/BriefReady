const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export function getApiBaseUrl() {
  return API_BASE;
}

export async function pingHealth(signal) {
  const res = await fetch(`${API_BASE}/health`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(`Health check returned ${res.status}`);
  }
  return res.json();
}

export async function checkScopeGuard(followupText, agreedItems, { onSlowStart, signal } = {}) {
  let slowTimer = null;
  if (typeof onSlowStart === "function") {
    slowTimer = window.setTimeout(() => {
      onSlowStart();
    }, 2500);
  }

  try {
    const res = await fetch(`${API_BASE}/api/scope-guard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        followup_text: followupText,
        agreed_items: agreedItems,
      }),
      signal,
    });

    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await res.json() : null;

    if (!res.ok) {
      const error = new Error(
        data?.message || `Scope Guard failed with status ${res.status}. Please try again.`
      );
      error.code = data?.error_code || "http_error";
      error.status = res.status;
      error.canUseSample = Boolean(data?.can_use_sample ?? res.status >= 429);
      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") throw err;
    if (err instanceof TypeError) {
      const netErr = new Error(
        "Could not reach the BriefReady server (it may be starting up or offline). You can retry or try the offline Scope Guard example."
      );
      netErr.code = "network_error";
      netErr.canUseSample = true;
      throw netErr;
    }
    throw err;
  } finally {
    if (slowTimer !== null) {
      window.clearTimeout(slowTimer);
    }
  }
}

export async function analyzeRequest(text, { onSlowStart, signal } = {}) {
  let slowTimer = null;
  if (typeof onSlowStart === "function") {
    slowTimer = window.setTimeout(() => {
      onSlowStart();
    }, 2500);
  }

  try {
    const res = await fetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
    });

    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await res.json() : null;

    if (!res.ok) {
      const error = new Error(
        data?.message || `Request failed with status ${res.status}. Please try again.`
      );
      error.code = data?.error_code || "http_error";
      error.status = res.status;
      error.canUseSample = Boolean(data?.can_use_sample ?? res.status >= 429);
      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw err;
    }
    if (err instanceof TypeError) {
      const netErr = new Error(
        "Could not reach the BriefReady server (it may be starting up or offline). You can retry in a moment or view the offline sample result."
      );
      netErr.code = "network_error";
      netErr.canUseSample = true;
      throw netErr;
    }
    throw err;
  } finally {
    if (slowTimer !== null) {
      window.clearTimeout(slowTimer);
    }
  }
}
