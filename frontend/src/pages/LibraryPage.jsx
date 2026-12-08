import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import { listPlaylists, createPlaylist, getPlaylist, removePlaylistTrack } from "../services/api";
import History from "./History";

function LibraryPage({ token, userId, onTrackSelect }) {
  const [playlists, setPlaylists] = useState([]);
  const [detail, setDetail] = useState(null);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    listPlaylists(token).then(data => {
      if (active) setPlaylists(data.playlists);
    }).catch(() => {
      if (active) setError("Could not load playlists. Sign in again if needed.");
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token]);
  async function run(action) {
    setBusy(true); setError("");
    try { await action(); }
    catch { setError("Playlist request failed. Please retry or sign in again."); }
    finally { setBusy(false); }
  }
  function create(event) {
    event.preventDefault();
    if (!name.trim()) return;
    return run(async () => {
      const { playlist } = await createPlaylist(token, name.trim());
      setPlaylists(old => [playlist, ...old]);
      setDetail({ ...playlist, tracks: [] }); setName(""); setCreating(false);
    });
  }
  function open(id) {
    return run(async () => { const data = await getPlaylist(token, id); setDetail(data.playlist); });
  }
  function remove(id) {
    return run(async () => {
      await removePlaylistTrack(token, detail.id, id);
      setDetail(old => ({ ...old, tracks: old.tracks.filter(t => t.id !== id) }));
    });
  }
  return <div className="page">
    <PageHeader title="Your Library" description="Your saved music will appear here." />
    {token && (
      <button
        type="button"
        className="library-history-toggle"
        aria-expanded={showHistory}
        aria-controls="library-history-panel"
        onClick={() => setShowHistory(previous => !previous)}
      >
        {showHistory ? "Hide History" : "History"}
      </button>
    )}
    {token && (
      <div id="library-history-panel" hidden={!showHistory}>
        {showHistory && (
          <History
            userId={userId}
            onTrackSelect={onTrackSelect}
          />
        )}
      </div>
    )}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Loading playlists...</p>}
    {token && <div className="playlist-controls">
      <button disabled={busy} onClick={() => setCreating(true)}>Create Playlist</button>
      {creating && <form onSubmit={create}>
        <label>Playlist name <input required maxLength={255} value={name} onChange={e => setName(e.target.value)} /></label>
        <button disabled={busy || !name.trim()}>Create</button>
        <button type="button" disabled={busy} onClick={() => setCreating(false)}>Cancel</button>
      </form>}
      <ul>{playlists.map(p => <li key={p.id}><button disabled={busy} onClick={() => open(p.id)}>{p.name}</button></li>)}</ul>
      {detail && <section aria-label="Playlist details">
        <h2>{detail.name}</h2>
        {!detail.tracks.length && <p>No songs in this playlist.</p>}
        <ul>{detail.tracks.map(t => <li key={t.id}>{t.title} <button disabled={busy} onClick={() => remove(t.id)}>Remove {t.title}</button></li>)}</ul>
      </section>}
    </div>}
    {!busy && !error && !playlists.length && <EmptyState title="No saved music yet" message="Albums, songs, artists, and playlists will appear here once they are added." />}
  </div>;
}
export default LibraryPage;