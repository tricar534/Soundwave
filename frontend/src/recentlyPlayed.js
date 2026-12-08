const STORAGE_KEY = "soundwave.recentlyPlayed";
const MAX_TRACKS = 10;
const UPDATE_EVENT = "soundwave:history-updated";

function getStorageKey(userId) {
  return `${STORAGE_KEY}.${userId ?? "guest"}`;
}

export function getRecentlyPlayed(userId) {
  try {
    const stored = localStorage.getItem(
      getStorageKey(userId)
    );

    const tracks = JSON.parse(stored || "[]");

    return Array.isArray(tracks) ? tracks : [];
  } catch {
    return [];
  }
}

export function addRecentlyPlayed(track, userId) {
  if (!track || track.id == null) {
    return;
  }

  try {
    const history = getRecentlyPlayed(userId);

    const updatedHistory = history.filter(
      (item) => String(item.id) !== String(track.id)
    );

    updatedHistory.unshift({
      id: track.id,
      title: track.title || "Unknown Track",
      artist:
        typeof track.artist === "string"
          ? track.artist
          : track.artist?.name || "Unknown Artist",
      playedAt: new Date().toISOString(),
    });

    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(
        updatedHistory.slice(0, MAX_TRACKS)
      )
    );

    window.dispatchEvent(new Event(UPDATE_EVENT));
  } catch {
    // Storage failures must not interrupt playback.
  }
}

export function clearRecentlyPlayed(userId) {
  try {
    localStorage.removeItem(getStorageKey(userId));

    window.dispatchEvent(new Event(UPDATE_EVENT));
  } catch {
    // Storage failures must not interrupt the app.
  }
}

export function subscribeToRecentlyPlayed(callback) {
  window.addEventListener(UPDATE_EVENT, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(
      UPDATE_EVENT,
      callback
    );

    window.removeEventListener(
      "storage",
      callback
    );
  };
}