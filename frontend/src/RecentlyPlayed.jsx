import { useEffect, useState } from "react";

import {
  getRecentlyPlayed,
  clearRecentlyPlayed,
  subscribeToRecentlyPlayed,
} from "./recentlyPlayed";

import "./RecentlyPlayed.css";

function formatPlayedTime(timestamp) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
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

export default function RecentlyPlayed({
  userId,
  onTrackSelect,
}) {
  const [tracks, setTracks] = useState(() =>
    getRecentlyPlayed(userId)
  );

  const [error, setError] = useState("");

  useEffect(() => {
    function refreshHistory() {
      setTracks(getRecentlyPlayed(userId));
    }

    refreshHistory();

    return subscribeToRecentlyPlayed(refreshHistory);
  }, [userId]);

  async function handleTrackSelect(trackId) {
    setError("");

    try {
      await onTrackSelect(trackId);
    } catch {
      setError(
        "This track is currently unavailable."
      );
    }
  }

  function handleClearHistory() {
    const confirmed = window.confirm(
      "Clear your recently played tracks?"
    );

    if (confirmed) {
      clearRecentlyPlayed(userId);
    }
  }

  return (
    <section
      className="sw-recently-played"
      aria-label="Recently played tracks"
    >
      <div className="sw-recent-header">
        <h2>Recently Played</h2>

        {tracks.length > 0 && (
          <button
            type="button"
            className="sw-recent-clear"
            onClick={handleClearHistory}
          >
            Clear history
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="sw-recent-error">
          {error}
        </p>
      )}

      {tracks.length === 0 ? (
        <div className="sw-recent-empty">
          <p>No recently played tracks.</p>
          <span>
            Play a song to start your listening history.
          </span>
        </div>
      ) : (
        <ul className="sw-recent-list">
          {tracks.map((track) => (
            <li
              key={track.id}
              className="sw-recent-track"
            >
              <div
                className="sw-recent-artwork"
                aria-hidden="true"
              >
                ♪
              </div>

              <div className="sw-recent-details">
                <span className="sw-recent-title">
                  {track.title}
                </span>

                <span className="sw-recent-artist">
                  {track.artist}
                </span>

                <span className="sw-recent-time">
                  {formatPlayedTime(track.playedAt)}
                </span>
              </div>

              <button
                type="button"
                className="sw-recent-play"
                aria-label={`Play ${track.title}`}
                disabled={!onTrackSelect}
                onClick={() =>
                  handleTrackSelect(track.id)
                }
              >
                ▶
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}