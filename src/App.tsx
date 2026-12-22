import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Search,
  Upload,
  Radio,
} from 'lucide-react';
import { fetchByCategory, searchOnlineTracks } from './data/tracks';
import type { Track } from './data/tracks';

type Tab = 'telugu' | 'mss' | 'lofi' | 'english' | 'radio' | 'liked';

const LIKED_STORAGE_KEY = 'streamify_liked_tracks_v1';

export default function App() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [likedTracks, setLikedTracks] = useState<Track[]>(() => {
    try {
      const saved = localStorage.getItem(LIKED_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('telugu');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Persist liked songs locally on phone/browser
  useEffect(() => {
    try {
      localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(likedTracks));
    } catch {
      // ignore storage errors
    }
  }, [likedTracks]);

  // Fetch category or search results
  useEffect(() => {
    if (activeTab === 'liked' && !search.trim()) {
      setTracks(likedTracks);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(() => {
      const request = search.trim()
        ? searchOnlineTracks(search)
        : fetchByCategory(activeTab as Exclude<Tab, 'liked'>);

      request
        .then((list) => {
          setTracks(list);
          if (!currentTrack && list.length > 0) {
            setCurrentTrack(list[0]);
          }
        })
        .catch(() => setTracks([]))
        .finally(() => setLoading(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [activeTab, search]);

  // Sync audio playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, [isPlaying, currentTrack]);

  // Lock-screen & notification controls on mobile
  useEffect(() => {
    if ('mediaSession' in navigator && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: [
          { src: currentTrack.coverUrl, sizes: '300x300', type: 'image/jpeg' },
        ],
      });
      navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true));
      navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false));
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
    }
  }, [currentTrack, tracks]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const uploaded: Track[] = Array.from(files).map((file, idx) => ({
      id: `local-${Date.now()}-${idx}`,
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: 'My Device',
      album: 'Local MP3',
      coverUrl: '/logo.jpg',
      audioUrl: URL.createObjectURL(file),
    }));

    setTracks((prev) => [...uploaded, ...prev]);
    if (uploaded.length > 0) {
      setCurrentTrack(uploaded[0]);
      setIsPlaying(true);
    }
  };

  const playTrack = (track: Track) => {
    if (currentTrack?.id === track.id) {
      setIsPlaying(!isPlaying);
    } else {
      setCurrentTrack(track);
      setProgress(0);
      setIsPlaying(true);
    }
  };

  const handleNext = () => {
    if (!currentTrack || tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === currentTrack.id);
    const next = tracks[(idx + 1) % tracks.length];
    setCurrentTrack(next);
    setIsPlaying(true);
  };

  const handlePrev = () => {
    if (!currentTrack || tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === currentTrack.id);
    const prev = tracks[(idx - 1 + tracks.length) % tracks.length];
    setCurrentTrack(prev);
    setIsPlaying(true);
  };

  const toggleLike = (track: Track) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const updated = exists
        ? prev.filter((t) => t.id !== track.id)
        : [track, ...prev];
      if (activeTab === 'liked') setTracks(updated);
      return updated;
    });
  };

  const formatTime = (sec: number) => {
    if (!sec || !Number.isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'telugu', label: 'Telugu Hits' },
    { id: 'mss', label: 'M.S. Subbulakshmi' },
    { id: 'lofi', label: 'Telugu Lo-Fi' },
    { id: 'english', label: 'English' },
    { id: 'radio', label: 'Telugu Radio' },
    { id: 'liked', label: `Liked (${likedTracks.length})` },
  ];

  return (
    <div className="h-[100dvh] flex flex-col bg-black text-white select-none">
      <audio
        ref={audioRef}
        src={currentTrack?.audioUrl}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={handleNext}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        onChange={handleFileUpload}
        className="hidden"
      />

      <main className="flex-1 bg-gradient-to-b from-neutral-800 to-neutral-950 p-4 overflow-y-auto">
        {/* Top Bar with Custom Logo */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 text-white font-bold text-xl">
            <img
              src="/logo.jpg"
              alt="Streamify Logo"
              className="w-8 h-8 rounded-lg object-cover"
            />
            <span>Streamify</span>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 bg-green-500 text-black font-semibold text-xs px-3.5 py-2 rounded-full active:scale-95 transition"
          >
            <Upload className="w-3.5 h-3.5" /> Add MP3s
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto pb-3 mb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setSearch('');
                setActiveTab(tab.id);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                activeTab === tab.id
                  ? 'bg-green-500 text-black'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Telugu, M.S. Subbulakshmi, Lo-Fi, English..."
            className="w-full bg-neutral-900/90 border border-neutral-700 rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-green-500"
          />
        </div>

        {/* Song List */}
        {loading ? (
          <p className="text-center text-sm text-neutral-400 py-10">
            Loading tracks...
          </p>
        ) : tracks.length === 0 ? (
          <p className="text-center text-sm text-neutral-400 py-10">
            No songs found. Try another search or tap Add MP3s.
          </p>
        ) : (
          <div className="flex flex-col gap-2 pb-4">
            {tracks.map((track) => {
              const active = currentTrack?.id === track.id;
              const liked = likedTracks.some((t) => t.id === track.id);
              return (
                <div
                  key={track.id}
                  className={`flex items-center justify-between p-2.5 rounded-lg active:bg-white/10 ${
                    active ? 'bg-white/10' : ''
                  }`}
                >
                  <div
                    onClick={() => playTrack(track)}
                    className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      onError={(e) => {
                        e.currentTarget.src = '/logo.jpg';
                      }}
                      className="w-12 h-12 rounded object-cover shrink-0 bg-neutral-800"
                    />
                    <div className="truncate">
                      <p
                        className={`text-sm font-medium truncate ${
                          active ? 'text-green-400' : 'text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-xs text-neutral-400 truncate flex items-center gap-1">
                        {track.isLive && (
                          <Radio className="w-3 h-3 text-red-400 inline shrink-0" />
                        )}
                        {track.artist}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleLike(track)}
                    className="p-2 shrink-0"
                  >
                    <Heart
                      className={`w-5 h-5 ${
                        liked
                          ? 'fill-green-500 text-green-500'
                          : 'text-neutral-400'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Bottom Sticky Player */}
      {currentTrack && (
        <footer className="bg-neutral-900 border-t border-neutral-800 px-4 py-3 flex flex-col gap-2">
          {!currentTrack.isLive && (
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <span>{formatTime(progress)}</span>
              <input
                type="range"
                min={0}
                max={Number.isFinite(duration) ? duration : 0}
                value={progress}
                onChange={(e) => {
                  const time = Number(e.target.value);
                  setProgress(time);
                  if (audioRef.current) audioRef.current.currentTime = time;
                }}
                className="flex-1 accent-green-500 h-1 bg-neutral-700 rounded-lg"
              />
              <span>{formatTime(duration)}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <img
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                onError={(e) => {
                  e.currentTarget.src = '/logo.jpg';
                }}
                className="w-11 h-11 rounded object-cover shrink-0 bg-neutral-800"
              />
              <div className="truncate">
                <p className="text-sm font-medium truncate">
                  {currentTrack.title}
                </p>
                <p className="text-xs text-neutral-400 truncate">
                  {currentTrack.isLive ? 'LIVE STREAM' : currentTrack.artist}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <button
                onClick={handlePrev}
                className="text-neutral-300 active:scale-90"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-10 h-10 rounded-full bg-green-500 text-black flex items-center justify-center active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </button>
              <button
                onClick={handleNext}
                className="text-neutral-300 active:scale-90"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
