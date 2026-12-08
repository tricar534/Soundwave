import { useEffect, useState } from "react";
import AddToPlaylist from "../components/AddToPlaylist";
import MediaCard from "../components/MediaCard";
import PageHeader from "../components/PageHeader";
import { getTracks, searchTracks } from "../services/api";
import { getTrackArtwork } from "../utils/trackArtwork";

function mapTrack(track) {
  return {
    id: track.id,
    title: track.title,
    subtitle: "Soundwave",
    image: getTrackArtwork(track.title),
    type: "Song",
  };
}

function SearchPage({
  onSelectTrack,
  token,
  initialQuery = "",
  onQueryChange,
}) {

  const [query, setQuery] = useState(initialQuery);

  const [catalog, setCatalog] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState("loading");

  const [searchResults, setSearchResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState("idle");

  function handleQueryChange(event) {
    const nextQuery = event.target.value;

    setQuery(nextQuery);

    onQueryChange?.(nextQuery);
  }

  useEffect(() => {
    async function loadTracks() {
      try {
        const data = await getTracks();

        if (Array.isArray(data.tracks) && data.tracks.length > 0) {
          setCatalog(data.tracks.map(mapTrack));
          setCatalogStatus("connected");
        } else {
          setCatalog([]);
          setCatalogStatus("empty");
        }
      } catch (error) {
        console.error("Unable to load backend tracks:", error);

        setCatalog([]);
        setCatalogStatus("unavailable");
      }
    }

    loadTracks();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length === 0) {
      setSearchStatus("idle");
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    setSearchStatus("loading");

    const timeoutId = setTimeout(async () => {
      try {
        const data = await searchTracks(trimmed);

        if (cancelled) return;

        setSearchResults(
          Array.isArray(data.tracks) ? data.tracks.map(mapTrack) : []
        );
        setSearchStatus("success");
      } catch (error) {
        if (cancelled) return;

        console.error("Unable to search tracks:", error);

        setSearchResults([]);
        setSearchStatus("error");
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [query]);

  const isSearching = query.trim().length > 0;
  const results = isSearching ? searchResults : catalog;

  return (
    <div className="page">
      <PageHeader
        title="Search"
        description="Find songs, artists, and albums."
      />

      <input
        className="search-input search-page-input"
        type="search"
        placeholder="Search Soundwave"
        value={query}
        onChange={handleQueryChange}
      />

      {!isSearching && catalogStatus === "loading" && (
        <p>Loading catalog...</p>
      )}

      {!isSearching && catalogStatus === "empty" && (
        <p>No tracks in the catalog yet.</p>
      )}

      {!isSearching && catalogStatus === "unavailable" && (
        <p>Backend unavailable. Please try again later.</p>
      )}

      {isSearching && searchStatus === "loading" && (
        <p>Searching...</p>
      )}

      {isSearching && searchStatus === "error" && (
        <p>Search failed. Please try again.</p>
      )}

      <div className="media-grid">
        {results.map((song) => (
          <div key={song.id}>
          <MediaCard
            title={song.title}
            subtitle={song.subtitle}
            image={song.image}
            type={song.type}
            onSelect={() => {
              if (song.type === "Song" && onSelectTrack) {
                onSelectTrack(song);
              }
            }}
          />
          {token && <AddToPlaylist token={token} track={song} />}
          </div>
        ))}
      </div>

      {isSearching && searchStatus === "success" && results.length === 0 && (
        <p>No songs, artists, or playlists found.</p>
      )}
    </div>
  );
}

export default SearchPage;
