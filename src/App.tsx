import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Tv,
  Star,
  X,
  RadioTower,
  Link2,
  Play,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Rows3,
  History,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import Player from "./Player";
import { PLAYLISTS, loadPlaylist, type Channel } from "./playlist";

const ALL_CHANNELS_URL = "https://jtvhome.uhd2026.workers.dev/";

const FAV_KEY = "livetv:favorites";
const RECENT_KEY = "livetv:recent";
const PAGE_SIZE = 96;

function useFavorites() {
  const [favs, setFavs] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
    } catch {
      return new Set();
    }
  });
  const toggle = (name: string) => {
    const wasFav = favs.has(name);
    setFavs((prev) => {
      const next = new Set(prev);
      if (wasFav) next.delete(name);
      else next.add(name);
      localStorage.setItem(FAV_KEY, JSON.stringify([...next]));
      return next;
    });
    return !wasFav;
  };
  return { favs, toggle };
}

function useRecent() {
  const [recent, setRecent] = useState<Channel[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const push = (ch: Channel) => {
    setRecent((prev) => {
      const next = [ch, ...prev.filter((c) => c.name !== ch.name)].slice(0, 12);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  };
  return { recent, push };
}

function Toast({
  message,
  visible,
  leaving,
}: {
  message: string;
  visible: boolean;
  leaving: boolean;
}) {
  if (!visible && !leaving) return null;
  return (
    <div
      className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[200] max-w-[min(92vw,24rem)] px-4 py-2.5 rounded-full bg-surface-2 border border-white/15 shadow-2xl text-xs sm:text-sm font-medium flex items-center gap-2 ${
        leaving ? "toast-out" : "toast-in"
      }`}
      role="status"
    >
      <Sparkles className="w-4 h-4 text-brand" />
      {message}
    </div>
  );
}

/** Shared responsive grid: phone → tablet → laptop → desktop → ultrawide */
const gridClass = (compact?: boolean) =>
  compact
    ? "grid gap-2 xs:gap-2.5 sm:gap-3 grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-9 2xl:grid-cols-11"
    : "grid gap-2.5 sm:gap-3 md:gap-3.5 grid-cols-2 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-9";

function ChannelCard({
  ch,
  fav,
  onFav,
  onPlay,
  index,
  compact,
}: {
  ch: Channel;
  fav: boolean;
  onFav: () => void;
  onPlay: () => void;
  index: number;
  compact?: boolean;
}) {
  const [imgOk, setImgOk] = useState(Boolean(ch.logo));
  const [pop, setPop] = useState(false);

  return (
    <button
      onClick={onPlay}
      className={`channel-card group relative flex flex-col items-center gap-2 sm:gap-2.5 rounded-xl sm:rounded-2xl bg-surface border border-white/5 text-center card-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 w-full min-h-0 ${
        compact ? "p-2.5 pt-5 sm:p-3 sm:pt-5" : "p-3 pt-5 sm:p-4 sm:pt-6"
      }`}
      style={{ animationDelay: `${Math.min(index % 24, 23) * 28}ms` }}
      aria-label={`Play ${ch.name}`}
    >
      <span
        onClick={(e) => {
          e.stopPropagation();
          setPop(true);
          onFav();
          window.setTimeout(() => setPop(false), 350);
        }}
        className={`absolute right-1.5 top-1.5 sm:right-2 sm:top-2 p-1.5 sm:p-2 rounded-full transition-colors z-10 tap-target flex items-center justify-center ${
          fav ? "text-amber-400" : "text-white/20 hover:text-white/70 hover:bg-white/5"
        } ${pop ? "fav-pop" : ""}`}
        aria-label={fav ? "Remove favorite" : "Add favorite"}
        role="button"
      >
        <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill={fav ? "currentColor" : "none"} />
      </span>

      <div
        className={`logo-wrap relative grid place-items-center rounded-lg sm:rounded-xl bg-white/5 overflow-hidden ${
          compact ? "h-10 w-10 sm:h-12 sm:w-12" : "h-12 w-12 sm:h-16 sm:w-16"
        }`}
      >
        {imgOk ? (
          <img
            src={ch.logo}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImgOk(false)}
            className="h-full w-full object-contain p-1 sm:p-1.5"
          />
        ) : (
          <Tv className={`${compact ? "w-5 h-5 sm:w-6 sm:h-6" : "w-6 h-6 sm:w-7 sm:h-7"} text-white/30`} />
        )}
        <div className="play-overlay absolute inset-0 grid place-items-center bg-black/55 rounded-lg sm:rounded-xl">
          <span className="grid place-items-center h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-brand text-white shadow-lg shadow-brand/40">
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current ml-0.5" />
          </span>
        </div>
      </div>

      <div className="min-w-0 w-full px-0.5">
        <div className={`truncate font-semibold leading-snug ${compact ? "text-[11px] sm:text-xs" : "text-xs sm:text-sm"}`}>
          {ch.name}
        </div>
        <div className="truncate text-[10px] sm:text-[11px] text-muted mt-0.5">{ch.group}</div>
      </div>
    </button>
  );
}

function SkeletonGrid({ compact }: { compact?: boolean }) {
  return (
    <div className={gridClass(compact)}>
      {Array.from({ length: 24 }).map((_, i) => (
        <div key={i} className="skeleton aspect-[3/4] opacity-80" style={{ animationDelay: `${i * 40}ms` }} />
      ))}
    </div>
  );
}

export default function App() {
  const [playlistId, setPlaylistId] = useState(PLAYLISTS[0].id);
  const [customUrl, setCustomUrl] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [activeSource, setActiveSource] = useState(PLAYLISTS[0].id);
  const [reloadToken, setReloadToken] = useState(0);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [active, setActive] = useState<Channel | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [compact, setCompact] = useState(false);
  const [toast, setToast] = useState({ message: "", visible: false, leaving: false });
  const searchRef = useRef<HTMLInputElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);
  const { favs, toggle } = useFavorites();
  const { recent, push: pushRecent } = useRecent();

  const showToast = useCallback((message: string) => {
    setToast({ message, visible: true, leaving: false });
    window.setTimeout(() => setToast((t) => ({ ...t, leaving: true })), 1800);
    window.setTimeout(() => setToast({ message: "", visible: false, leaving: false }), 2100);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    setVisibleCount(PAGE_SIZE);
    loadPlaylist(activeSource)
      .then((chs) => {
        if (!cancelled) {
          setChannels(chs);
          setGroup("All");
        }
      })
      .catch((e) => !cancelled && setLoadError(String(e.message || e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [activeSource, reloadToken]);

  const applyCustom = () => {
    const url = customUrl.trim();
    if (!url) return;
    setCustomUrl(url);
    setShowCustom(true);
    setActiveSource(url);
  };

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of channels) counts.set(c.group, (counts.get(c.group) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [channels]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter(
      (c) =>
        (group === "All" || c.group === group) &&
        (!onlyFavs || favs.has(c.name)) &&
        (!q || c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q))
    );
  }, [channels, query, group, onlyFavs, favs]);

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = visibleCount < filtered.length;

  const activeIndex = useMemo(
    () => (active ? filtered.findIndex((c) => c.id === active.id || c.name === active.name) : -1),
    [active, filtered]
  );

  const playChannel = useCallback(
    (ch: Channel) => {
      setActive(ch);
      pushRecent(ch);
    },
    [pushRecent]
  );

  const playAt = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= filtered.length) return;
      playChannel(filtered[idx]);
    },
    [filtered, playChannel]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if ((e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "Escape" && !active) {
        if (query) setQuery("");
        else if (document.activeElement === searchRef.current) searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, query]);

  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisibleCount((n) => n + PAGE_SIZE);
      },
      { rootMargin: "400px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, filtered.length]);

  const scrollPills = (dir: -1 | 1) => {
    pillsRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  const handleFav = (name: string) => {
    const added = toggle(name);
    showToast(added ? `Added “${name}” to favorites` : `Removed “${name}” from favorites`);
  };

  const playlistLabel =
    PLAYLISTS.find((p) => p.id === playlistId)?.label || (showCustom ? "Custom M3U" : "Playlist");

  return (
    <div className="min-h-dvh page-glow flex flex-col">
      <header className="sticky top-0 z-50 app-header bg-background/80 border-b border-white/5 safe-top ui-chrome">
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 md:px-8 lg:px-10">
          {/* Top bar: logo + controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 py-2.5 sm:py-3 min-h-14">
            <a href="/" className="flex items-center gap-1.5 sm:gap-2 shrink-0 group order-1">
              <span className="relative grid place-items-center">
                <RadioTower className="w-5 h-5 sm:w-6 sm:h-6 text-brand transition-transform group-hover:scale-110" />
                <span className="absolute inset-0 rounded-full bg-brand/20 blur-md opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
              <span className="text-base sm:text-lg font-extrabold tracking-tight">
                Ritsu<span className="text-brand">tv</span>
              </span>
            </a>

            <select
              value={showCustom ? "custom" : playlistId}
              onChange={(e) => {
                if (e.target.value === "custom") setShowCustom(true);
                else {
                  setShowCustom(false);
                  setPlaylistId(e.target.value);
                  setActiveSource(e.target.value);
                }
              }}
              className="order-3 sm:order-2 w-[calc(50%-0.25rem)] sm:w-auto max-w-full sm:max-w-[200px] lg:max-w-[240px] bg-surface border border-white/10 rounded-full px-2.5 sm:px-3 py-2 text-xs sm:text-sm text-foreground outline-none hover:border-white/25 focus:border-brand/50 transition-colors cursor-pointer min-h-10"
              aria-label="Select playlist"
            >
              {PLAYLISTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              <option value="custom">Custom M3U URL…</option>
            </select>

            <a
              href={ALL_CHANNELS_URL}
              className="order-4 sm:order-3 inline-flex items-center justify-center gap-1.5 shrink-0 w-[calc(50%-0.25rem)] sm:w-auto px-3 py-2 rounded-full bg-brand text-white text-xs sm:text-sm font-semibold hover:opacity-90 active:scale-95 transition-all min-h-10"
            >
              <span className="sm:hidden">All</span>
              <span className="hidden sm:inline">All Channel</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-90 shrink-0" />
            </a>

            <div className="order-2 sm:order-4 flex-1 min-w-0 hidden md:block" />

            {/* Desktop search in top row */}
            <div className="relative hidden md:block order-5 flex-1 max-w-xs lg:max-w-sm min-w-[12rem]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="Search channels…"
                className="w-full bg-surface border border-white/10 rounded-full pl-9 pr-14 py-2 text-sm outline-none placeholder:text-muted focus:border-brand/40 focus:ring-2 focus:ring-brand/15 transition-all min-h-10"
                aria-label="Search channels"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] text-muted">
                {query ? (
                  <button
                    onClick={() => setQuery("")}
                    className="p-1.5 rounded-full hover:bg-white/10 hover:text-foreground transition-colors"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="hidden lg:inline px-1.5 py-0.5 rounded border border-white/10 bg-white/5 font-sans">
                    /
                  </kbd>
                )}
              </span>
            </div>

            <div className="order-5 sm:order-6 flex items-center gap-0.5 sm:gap-1 ml-auto md:ml-0">
              <button
                onClick={() => setCompact((v) => !v)}
                className="p-2.5 rounded-full text-muted hover:text-foreground hover:bg-white/5 transition-colors tap-target flex items-center justify-center"
                aria-label={compact ? "Comfortable grid" : "Compact grid"}
              >
                {compact ? <LayoutGrid className="w-5 h-5" /> : <Rows3 className="w-5 h-5" />}
              </button>

              <button
                onClick={() => {
                  setOnlyFavs((v) => !v);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`relative p-2.5 rounded-full transition-all tap-target flex items-center justify-center ${
                  onlyFavs
                    ? "text-amber-400 bg-amber-400/10 ring-1 ring-amber-400/30"
                    : "text-muted hover:text-foreground hover:bg-white/5"
                }`}
                aria-label="Show favorites"
                aria-pressed={onlyFavs}
              >
                <Star className="w-5 h-5" fill={onlyFavs ? "currentColor" : "none"} />
                {favs.size > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 grid place-items-center rounded-full bg-brand text-[9px] font-bold text-white">
                    {favs.size}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile / tablet search row */}
          <div className="md:hidden pb-2.5">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="Search channels…"
                className="w-full bg-surface border border-white/10 rounded-full pl-9 pr-10 py-2.5 text-sm outline-none placeholder:text-muted focus:border-brand/40 focus:ring-2 focus:ring-brand/15 transition-all min-h-11"
                aria-label="Search channels"
                enterKeyHint="search"
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full hover:bg-white/10 text-muted"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {showCustom && (
            <div className="pb-3 flex flex-col xs:flex-row gap-2 animate-[card-in_0.3s_ease]">
              <div className="relative flex-1 min-w-0">
                <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyCustom()}
                  placeholder="https://example.com/playlist.m3u"
                  className="w-full bg-surface border border-white/10 rounded-full pl-9 pr-3 py-2.5 text-sm outline-none placeholder:text-muted focus:border-brand/40 focus:ring-2 focus:ring-brand/15 transition-all min-h-11"
                />
              </div>
              <button
                onClick={applyCustom}
                className="px-5 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:opacity-90 active:scale-95 transition-all min-h-11 shrink-0"
              >
                Load
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 md:px-8 lg:px-10 pt-4 sm:pt-6 pb-24 sm:pb-16">
        <section className="mb-4 sm:mb-6">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full bg-brand/10 border border-brand/25 text-[9px] sm:text-[10px] font-bold tracking-[0.14em] sm:tracking-[0.18em] uppercase badge-bump">
              <span className="h-1.5 w-1.5 rounded-full bg-brand live-dot" />
              {loading ? "Loading…" : `${channels.length.toLocaleString()} live`}
            </span>
            {!loading && (
              <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[9px] sm:text-[10px] font-medium text-muted max-w-full truncate">
                {Math.min(visibleCount, filtered.length).toLocaleString()}
                {filtered.length !== channels.length ? ` / ${filtered.length.toLocaleString()}` : ""}
                <span className="hidden xs:inline"> · {playlistLabel}</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight">
            <span className="hero-gradient">Ritsutv</span>
          </h1>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted max-w-xl leading-relaxed">
            Browse free public streams. Tap a card to play
            <span className="hidden sm:inline">
              {" "}
              · press{" "}
              <kbd className="px-1.5 py-0.5 rounded border border-white/10 bg-white/5 text-[11px]">/</kbd> to
              search
            </span>
            .
          </p>
        </section>

        {!loading && recent.length > 0 && !onlyFavs && !query && group === "All" && (
          <section className="mb-4 sm:mb-6">
            <div className="flex items-center gap-2 mb-2 sm:mb-3 text-xs sm:text-sm font-semibold text-muted">
              <History className="w-4 h-4 shrink-0" />
              Continue watching
            </div>
            <div className="flex gap-2 sm:gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x snap-mandatory">
              {recent.map((ch, i) => (
                <button
                  key={`${ch.name}-${i}`}
                  onClick={() => playChannel(ch)}
                  className="snap-start shrink-0 flex items-center gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl bg-surface border border-white/5 hover:border-white/15 hover:bg-surface-2 px-2.5 sm:px-3 py-2 sm:py-2.5 min-w-[160px] w-[70vw] max-w-[240px] sm:min-w-[200px] sm:w-auto sm:max-w-[260px] transition-all active:scale-[0.98] group"
                >
                  <div className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-white/5 grid place-items-center overflow-hidden shrink-0">
                    {ch.logo ? (
                      <img src={ch.logo} alt="" className="h-full w-full object-contain p-1" loading="lazy" />
                    ) : (
                      <Tv className="w-5 h-5 text-white/30" />
                    )}
                    <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="w-3.5 h-3.5 fill-white text-white" />
                    </span>
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="truncate text-xs sm:text-sm font-semibold">{ch.name}</div>
                    <div className="truncate text-[10px] sm:text-[11px] text-muted">{ch.group}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="relative mb-1">
          <button
            onClick={() => scrollPills(-1)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-surface/95 border border-white/10 text-muted hover:text-foreground shadow-lg hidden md:grid place-items-center -ml-1 tap-target"
            aria-label="Scroll categories left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => scrollPills(1)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-surface/95 border border-white/10 text-muted hover:text-foreground shadow-lg hidden md:grid place-items-center -mr-1 tap-target"
            aria-label="Scroll categories right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div
            ref={pillsRef}
            className="flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-3 sm:pb-4 -mx-1 px-1 md:px-8 scroll-smooth snap-x"
          >
            <button
              onClick={() => {
                setGroup("All");
                setVisibleCount(PAGE_SIZE);
              }}
              className={`snap-start shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-medium border transition-all active:scale-95 min-h-9 ${
                group === "All"
                  ? "bg-foreground text-background border-foreground pill-active"
                  : "bg-surface text-muted border-white/10 hover:text-foreground hover:border-white/25"
              }`}
            >
              All
              {!loading && (
                <span className={`ml-1 sm:ml-1.5 text-[10px] sm:text-[11px] ${group === "All" ? "opacity-60" : "opacity-50"}`}>
                  {channels.length.toLocaleString()}
                </span>
              )}
            </button>
            {groups.map(([g, count]) => (
              <button
                key={g}
                onClick={() => {
                  setGroup(g);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`snap-start shrink-0 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-medium border transition-all active:scale-95 min-h-9 ${
                  group === g
                    ? "bg-foreground text-background border-foreground pill-active"
                    : "bg-surface text-muted border-white/10 hover:text-foreground hover:border-white/25"
                }`}
              >
                {g}
                <span className={`ml-1 sm:ml-1.5 text-[10px] sm:text-[11px] ${group === g ? "opacity-60" : "opacity-50"}`}>
                  {count.toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <SkeletonGrid compact={compact} />
        ) : loadError ? (
          <div className="py-24 text-center">
            <div className="inline-flex flex-col items-center gap-3 px-8 py-10 rounded-3xl bg-surface border border-white/5">
              <p className="font-semibold text-foreground">Couldn't load playlist</p>
              <p className="text-sm text-muted max-w-sm">{loadError}</p>
              <button
                onClick={() => setReloadToken((n) => n + 1)}
                className="mt-1 px-4 py-2 rounded-full bg-brand text-white text-sm font-semibold hover:opacity-90 active:scale-95 transition-all"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center text-muted">
            <Tv className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-foreground mb-1">No channels match</p>
            <p className="text-sm">Try another category or clear your search.</p>
            {(query || onlyFavs || group !== "All") && (
              <button
                onClick={() => {
                  setQuery("");
                  setOnlyFavs(false);
                  setGroup("All");
                }}
                className="mt-4 px-4 py-2 rounded-full bg-white/10 text-sm font-semibold hover:bg-white/15 transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={gridClass(compact)}>
              {visible.map((ch, i) => (
                <ChannelCard
                  key={ch.id}
                  ch={ch}
                  fav={favs.has(ch.name)}
                  onFav={() => handleFav(ch.name)}
                  onPlay={() => playChannel(ch)}
                  index={i}
                  compact={compact}
                />
              ))}
            </div>

            {hasMore && (
              <div ref={sentinelRef} className="flex flex-col items-center gap-3 pt-6 sm:pt-8 pb-4">
                <div className="h-8 w-8 rounded-full border-2 border-white/10 border-t-brand animate-spin" />
                <button
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  className="text-xs sm:text-sm text-muted hover:text-foreground transition-colors px-4 py-2 min-h-10"
                >
                  Load more ({(filtered.length - visibleCount).toLocaleString()} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-white/5 py-4 sm:py-6 text-center text-[10px] sm:text-xs text-muted px-4 safe-bottom">
        Free public streams from{" "}
        <a
          href="https://github.com/iptv-org/iptv"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-foreground transition-colors"
        >
          iptv-org
        </a>
        . Some may be offline or geo-restricted.
      </footer>

      <Toast message={toast.message} visible={toast.visible} leaving={toast.leaving} />

      {active && (
        <Player
          channel={active}
          onClose={() => setActive(null)}
          hasPrev={activeIndex > 0}
          hasNext={activeIndex >= 0 && activeIndex < filtered.length - 1}
          onPrev={() => playAt(activeIndex - 1)}
          onNext={() => playAt(activeIndex + 1)}
        />
      )}
    </div>
  );
}
