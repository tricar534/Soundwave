import { useEffect, useState } from "react";

import {
  getHistory,
  removeFromHistory,
  clearHistory,
  subscribeToHistory,
} from "../services/historyService";

import "../styles/History.css";

function formatPlayedTime(timestamp) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60000)
  );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  return date.toLocaleDateString();
}

export default function History({
  userId,
  onTrackSelect,
}) {
  const [tracks, setTracks] = useState(() =>
    getHistory(userId)
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    function refreshHistory() {
      setTracks(getHistory(userId));
    }

    refreshHistory();

    return subscribeToHistory(refreshHistory);
  }, [userId]);

  const normalizedQuery =
    searchQuery.trim().toLowerCase();

  const filteredTracks = tracks.filter((track) => {
    const title = String(track.title || "").toLowerCase();
    const artist = String(track.artist || "").toLowerCase();

    return (
      title.includes(normalizedQuery) ||
      artist.includes(normalizedQuery)
    );
  });

  async function handleTrackSelect(trackId) {
    setError("");

    try {
      await onTrackSelect(trackId);
    } catch {
      setError("This track is currently unavailable.");
    }
  }

  function handleRemoveTrack(trackId) {
    setError("");

    if (!removeFromHistory(trackId, userId)) {
      setError("Unable to remove this track.");
    }
  }

  function handleClearHistory() {
    const confirmed = window.confirm(
      "Are you sure you want to clear your listening history?"
    );

    if (!confirmed) {
      return;
    }

    setError("");

    if (!clearHistory(userId)) {
      setError("Unable to clear listening history.");
    }
  }

  return (
    <section
      className="sw-history"
      aria-label="Listening history"
    >
      <div className="sw-history-header">
        <div>
          <h2>History</h2>

          <p className="sw-history-subtitle">
            View and revisit your listening history.
          </p>
        </div>

        {tracks.length > 0 && (
          <button
            type="button"
            className="sw-history-clear"
            onClick={handleClearHistory}
          >
            Clear history
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="sw-history-error">
          {error}
        </p>
      )}

      {userId == null ? (
        <div className="sw-history-empty">
          <p>Sign in to view your listening history.</p>
        </div>
      ) : tracks.length === 0 ? (
        <div className="sw-history-empty">
          <p>Your listening history is empty.</p>

          <span>
            Play a song to start building your history.
          </span>
        </div>
      ) : (
        <>
          <div className="sw-history-toolbar">
            <input
              type="search"
              className="sw-history-search"
              placeholder="Search your history..."
              aria-label="Search listening history"
              value={searchQuery}
              onChange={(event) =>
                setSearchQuery(event.target.value)
              }
            />

            <span className="sw-history-count">
              {filteredTracks.length} of {tracks.length} tracks
            </span>
          </div>

          {filteredTracks.length === 0 ? (
            <div className="sw-history-empty">
              <p>No matching tracks in your history.</p>

              <span>
                Try searching for another title or artist.
              </span>
            </div>
          ) : (
            <ul className="sw-history-list">
              {filteredTracks.map((track) => (
                <li
                  key={track.id}
                  className="sw-history-track"
                >
                  <div
                    className="sw-history-artwork"
                    aria-hidden="true"
                  >
                    ♪
                  </div>

                  <div className="sw-history-details">
                    <span className="sw-history-title">
                      {track.title}
                    </span>

                    <span className="sw-history-artist">
                      {track.artist}
                    </span>

                    <span className="sw-history-time">
                      Last played:{" "}
                      {formatPlayedTime(track.playedAt)}
                    </span>

                    <span className="sw-history-plays">
                      Played {track.playCount || 1}{" "}
                      {(track.playCount || 1) === 1
                        ? "time"
                        : "times"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="sw-history-play"
                    aria-label={`Play ${track.title}`}
                    disabled={!onTrackSelect}
                    onClick={() =>
                      handleTrackSelect(track.id)
                    }
                  >
                    ▶
                  </button>

                  <button
                    type="button"
                    className="sw-history-remove"
                    aria-label={`Remove ${track.title} from history`}
                    title="Remove from history"
                    onClick={() =>
                      handleRemoveTrack(track.id)
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}