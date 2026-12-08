import { useState } from "react";
import { listPlaylists, addPlaylistTrack } from "../services/api";

export default function AddToPlaylist({ token, track }) {
  const [playlists, setPlaylists] = useState(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function open() {
    setBusy(true); setMessage("");
    try {
      const data = await listPlaylists(token);
      setPlaylists(data.playlists); setSelected(data.playlists[0]?.id ?? "");
    } catch { setMessage("Could not load playlists. Sign in again if needed."); }
    finally { setBusy(false); }
  }
  async function add(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await addPlaylistTrack(token, selected, track.id);
      setMessage(result.added ? "Song added to playlist." : "Song already in playlist.");
      setPlaylists(null);
    } catch { setMessage("Could not add song. Please retry."); }
    finally { setBusy(false); }
  }
  return <div className="playlist-controls">
    <button disabled={busy} onClick={open}>Add to Playlist: {track.title}</button>
    {playlists && (playlists.length ? <form onSubmit={add}>
      <label>Choose playlist for {track.title}
        <select value={selected} onChange={e => setSelected(e.target.value)} disabled={busy}>
          {playlists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <button disabled={busy || !selected}>Add</button>
      <button type="button" disabled={busy} onClick={() => setPlaylists(null)}>Cancel</button>
    </form> : <p>Create a playlist in Library first.</p>)}
    {message && <p role="status">{message}</p>}
  </div>;
}
