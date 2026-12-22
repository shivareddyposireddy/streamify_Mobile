export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  audioUrl: string;
  isLive?: boolean;
}

const FALLBACK_COVER =
  'https://unsplash.com';

function mapItunesTrack(item: any): Track {
  return {
    id: String(item.trackId),
    title: item.trackName || 'Untitled Track',
    artist: item.artistName || 'Unknown Artist',
    album: item.collectionName || 'Single',
    coverUrl: item.artworkUrl100
      ? item.artworkUrl100.replace('100x100', '400x400')
      : FALLBACK_COVER,
    audioUrl: item.previewUrl,
  };
}

async function searchInternetArchive(query: string): Promise<Track[]> {
  try {
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      `(${query}) AND mediatype:(audio)`
    )}&fl[]=identifier,title,creator&rows=12&output=json`;
    const res = await fetch(searchUrl);
    const json = await res.json();
    const docs = json.response?.docs || [];

    const tracks: Track[] = [];
    for (const doc of docs.slice(0, 6)) {
      try {
        const metaRes = await fetch(
          `https://archive.org{doc.identifier}`
        );
        const meta = await metaRes.json();
        const mp3 = (meta.files || []).find((f: any) =>
          f.name?.toLowerCase().endsWith('.mp3')
        );
        if (mp3) {
          tracks.push({
            id: `ia-${doc.identifier}`,
            title: doc.title || doc.identifier,
            artist: Array.isArray(doc.creator)
              ? doc.creator[0]
              : doc.creator || 'Internet Archive',
            album: 'Full Length Audio',
            coverUrl: `https://archive.org{doc.identifier}`,
            audioUrl: `https://archive.org{
              doc.identifier
            }/${encodeURIComponent(mp3.name)}`,
          });
        }
      } catch {
        // skip individual item errors
      }
    }
    return tracks;
  } catch {
    return [];
  }
}

async function fetchItunes(term: string, limit = 35): Promise<Track[]> {
  const res = await fetch(
    `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&country=IN&limit=${limit}`
  );
  const json = await res.json();
  return (json.results || [])
    .filter((item: any) => item.previewUrl)
    .map(mapItunesTrack);
}

export async function fetchByCategory(
  category: 'telugu' | 'mss' | 'lofi' | 'english' | 'radio'
): Promise<Track[]> {
  try {
    if (category === 'radio') {
      const res = await fetch(
        'https://radio-browser.info'
      );
      const stations = await res.json();
      return (stations || [])
        .filter((st: any) => st.url_resolved || st.url)
        .map((st: any) => ({
          id: `radio-${st.stationuuid}`,
          title: st.name?.trim() || 'Telugu Radio',
          artist: st.country || 'Live Telugu FM',
          album: 'Live Radio',
          coverUrl: st.favicon || FALLBACK_COVER,
          audioUrl: st.url_resolved || st.url,
          isLive: true,
        }));
    }

    if (category === 'mss') {
      const [iaTracks, itunesTracks] = await Promise.all([
        searchInternetArchive('M.S. Subbulakshmi'),
        fetchItunes('M.S. Subbulakshmi', 35),
      ]);
      return [...iaTracks, ...itunesTracks];
    }

    if (category === 'lofi') {
      const [iaTracks, itunesTracks] = await Promise.all([
        searchInternetArchive('telugu lofi OR indian lofi'),
        fetchItunes('telugu lofi', 35),
      ]);
      return [...iaTracks, ...itunesTracks];
    }

    if (category === 'english') {
      return await fetchItunes('english top hits', 40);
    }

    return await fetchItunes('telugu hits', 40);
  } catch (err) {
    console.error('Failed to load tracks:', err);
    return [];
  }
}

export async function searchOnlineTracks(query: string): Promise<Track[]> {
  try {
    const [iaTracks, itunesTracks] = await Promise.all([
      searchInternetArchive(query),
      fetchItunes(query, 35),
    ]);
    return [...iaTracks, ...itunesTracks];
  } catch {
    return [];
  }
}
