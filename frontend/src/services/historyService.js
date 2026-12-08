const STORAGE_KEY = "soundwave.listeningHistory";
const MAX_TRACKS = 50;
const UPDATE_EVENT = "soundwave:history-updated";

function getStorageKey(userId) {
  return `${STORAGE_KEY}.${userId}`;
}

export function getHistory(userId) {
  if (userId == null) {
    return [];
  }

  try {
    const stored = localStorage.getItem(
      getStorageKey(userId)
    );

    const history = JSON.parse(stored || "[]");

    if (!Array.isArray(history)) {
      return [];
    }

    return history
      .filter(
        (track) =>
          track &&
          track.id != null &&
          typeof track.title === "string"
      )
      .slice(0, MAX_TRACKS);
  } catch {
    return [];
  }
}

export function addToHistory(track, userId) {
  if (!track || track.id == null || userId == null) {
    return false;
  }

  try {
    const history = getHistory(userId);

    const existingTrack = history.find(
      (item) => String(item.id) === String(track.id)
    );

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
      playCount: (existingTrack?.playCount || 0) + 1,
    });

    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(
        updatedHistory.slice(0, MAX_TRACKS)
      )
    );

    window.dispatchEvent(new Event(UPDATE_EVENT));

    return true;
  } catch {
    // History storage failures must not interrupt playback.
    return false;
  }
}

export function removeFromHistory(trackId, userId) {
  if (userId == null) {
    return false;
  }

  try {
    const updatedHistory = getHistory(userId).filter(
      (track) => String(track.id) !== String(trackId)
    );

    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(updatedHistory)
    );

    window.dispatchEvent(new Event(UPDATE_EVENT));

    return true;
  } catch {
    return false;
  }
}

export function clearHistory(userId) {
  if (userId == null) {
    return false;
  }

  try {
    localStorage.removeItem(getStorageKey(userId));

    window.dispatchEvent(new Event(UPDATE_EVENT));

    return true;
  } catch {
    return false;
  }
}

export function subscribeToHistory(callback) {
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