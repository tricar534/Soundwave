const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:4000/api";

const BACKEND_BASE_URL =
  import.meta.env.VITE_BACKEND_URL ||
  "http://localhost:4000";

async function request(endpoint, options = {}) {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Request failed with status ${response.status}`
    );
  }

  return response.json();
}

export async function getHealth() {
  const response = await fetch(`${BACKEND_BASE_URL}/health`);

  if (!response.ok) {
    throw new Error(
      `Health request failed with status ${response.status}`
    );
  }

  return response.json();
}

export function getTracks() {
  return request("/tracks");
}

export function searchTracks(query) {
  return request(`/search?q=${encodeURIComponent(query)}`);
}

export class LoginRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "LoginRequestError";
    this.status = status;
  }
}

export async function login({ identifier, password }) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: identifier.trim(), password }),
    });
  } catch {
    throw new LoginRequestError("Cannot reach the authentication server. Please try again.");
  }

  if (!response.ok) {
    const messageByStatus = {
      400: "Check your login information and try again.",
      401: "Incorrect email/username or password.",
      403: "This account cannot sign in.",
      404: "The authentication endpoint is not available yet.",
      429: "Too many login attempts. Please try again later.",
    };

    throw new LoginRequestError(
      messageByStatus[response.status] || "Sign-in failed. Please try again later.",
      response.status,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new LoginRequestError("The authentication server returned an invalid response.");
  }

  if (data === null || typeof data !== "object" || Array.isArray(data) || data.error) {
    throw new LoginRequestError("The authentication server returned an invalid response.");
  }

  return data;
}

export async function getCurrentUser(token) {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) {
    throw new LoginRequestError("Invalid authentication session.");
  }
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/session/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new LoginRequestError("Cannot verify authentication session.");
  }
  if (!response.ok) {
    throw new LoginRequestError("Authentication session could not be verified.", response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new LoginRequestError("Invalid authentication session response.");
  }
}

export class RegistrationRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "RegistrationRequestError";
    this.status = status;
  }
}

export async function register({ username, email, password }) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), email: email.trim(), password }),
    });
  } catch {
    throw new RegistrationRequestError("Cannot reach the authentication server. Please try again.");
  }
  if (response.status !== 201) {
    const messages = {
      400: "Check your registration information and try again.",
      409: "Username or email already in use.",
      429: "Too many registration attempts. Please try again later.",
    };
    throw new RegistrationRequestError(messages[response.status] || "Registration failed. Please try again later.", response.status);
  }
  let data;
  try { data = await response.json(); }
  catch { throw new RegistrationRequestError("The registration server returned an invalid response."); }
  if (typeof data?.user?.id !== "string" || !data.user.id.trim() ||
      typeof data.user.username !== "string" || !data.user.username.trim() || data.error) {
    throw new RegistrationRequestError("The registration server returned an invalid response.");
  }
  return data;
}

function playlistRequest(token, path = "", options = {}) {
  return request(`/playlists${path}`, {
    ...options, headers: { Authorization: `Bearer ${token}` },
  });
}
export const listPlaylists = (token) => playlistRequest(token);
export const createPlaylist = (token, name) => playlistRequest(token, "", {
  method: "POST", body: JSON.stringify({ name }),
});
export const getPlaylist = (token, id) => playlistRequest(token, `/${encodeURIComponent(id)}`);
export const addPlaylistTrack = (token, id, trackId) => playlistRequest(token, `/${encodeURIComponent(id)}/tracks`, {
  method: "POST", body: JSON.stringify({ trackId: String(trackId) }),
});
export const removePlaylistTrack = (token, id, trackId) => playlistRequest(token, `/${encodeURIComponent(id)}/tracks/${encodeURIComponent(trackId)}`, {
  method: "DELETE",
});
