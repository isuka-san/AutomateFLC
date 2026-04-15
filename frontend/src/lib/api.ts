const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function token(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("aflc_token");
}

export function setToken(t: string | null) {
  if (typeof window === "undefined") return;
  if (t) localStorage.setItem("aflc_token", t);
  else localStorage.removeItem("aflc_token");
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const t = token();
  if (t) headers.set("Authorization", `Bearer ${t}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const data = await res.json();
      msg = data.error || data.message || msg;
    } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  register: (email: string, password: string, name?: string) =>
    request<{ token: string; user: any }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),
  login: (email: string, password: string) =>
    request<{ token: string; user: any }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: any }>("/api/auth/me"),

  accounts: () => request<{ accounts: any[] }>("/api/accounts"),
  connectAccount: (platform: string, session: unknown) =>
    request<{ account: any }>("/api/accounts/connect", {
      method: "POST",
      body: JSON.stringify({ platform, session }),
    }),
  verifyAccount: (id: string) =>
    request<{ ok: boolean; handle?: string; reason?: string }>(
      `/api/accounts/${id}/verify`,
      { method: "POST" }
    ),
  deleteAccount: (id: string) =>
    request<{ ok: boolean }>(`/api/accounts/${id}`, { method: "DELETE" }),

  posts: (status?: string) =>
    request<{ posts: any[] }>(`/api/posts${status ? `?status=${status}` : ""}`),
  createPost: (data: any) =>
    request<{ post: any }>("/api/posts", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  cancelPost: (id: string) =>
    request<{ post: any }>(`/api/posts/${id}/cancel`, { method: "POST" }),

  generate: (data: any) =>
    request<{ tweets: string[] }>("/api/ai/generate", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  uploadMedia: (files: File[]) => {
    const fd = new FormData();
    for (const f of files) fd.append("files", f);
    return request<{ assets: any[] }>("/api/media/upload", {
      method: "POST",
      body: fd,
    });
  },
};
