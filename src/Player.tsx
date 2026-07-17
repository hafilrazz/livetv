import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import {
  Loader2,
  TriangleAlert,
  X,
  Maximize,
  Volume2,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  SkipBack,
  SkipForward,
  Settings2,
  Languages,
} from "lucide-react";
import type { Channel } from "./playlist";

type Status = "loading" | "playing" | "error";

type QualityOption = {
  /** -1 = auto ABR */
  level: number;
  label: string;
};

type AudioOption = {
  id: number;
  label: string;
};

const LANG_NAMES: Record<string, string> = {
  en: "English",
  eng: "English",
  hi: "Hindi",
  hin: "Hindi",
  ta: "Tamil",
  tam: "Tamil",
  te: "Telugu",
  tel: "Telugu",
  ml: "Malayalam",
  mal: "Malayalam",
  kn: "Kannada",
  kan: "Kannada",
  bn: "Bengali",
  ben: "Bengali",
  mr: "Marathi",
  mar: "Marathi",
  gu: "Gujarati",
  guj: "Gujarati",
  pa: "Punjabi",
  pan: "Punjabi",
  ur: "Urdu",
  urd: "Urdu",
  ar: "Arabic",
  ara: "Arabic",
  es: "Spanish",
  spa: "Spanish",
  fr: "French",
  fre: "French",
  fra: "French",
  de: "German",
  ger: "German",
  deu: "German",
  pt: "Portuguese",
  por: "Portuguese",
  ru: "Russian",
  rus: "Russian",
  ja: "Japanese",
  jpn: "Japanese",
  ko: "Korean",
  kor: "Korean",
  zh: "Chinese",
  chi: "Chinese",
  zho: "Chinese",
  und: "Default",
};

function audioTrackLabel(
  track: { name?: string; lang?: string; language?: string; default?: boolean },
  index: number
): string {
  const langCode = (track.lang || track.language || "").toLowerCase().split("-")[0];
  const fromCode = langCode ? LANG_NAMES[langCode] : "";
  const name = (track.name || "").trim();
  if (name && fromCode && !name.toLowerCase().includes(fromCode.toLowerCase())) {
    return `${fromCode} · ${name}`;
  }
  if (name) return name;
  if (fromCode) return fromCode;
  if (langCode) return langCode.toUpperCase();
  return track.default ? "Default" : `Audio ${index + 1}`;
}

function describeHlsError(data: {
  type: string;
  details: string;
  response?: { code?: number };
}): string {
  const details = data.details || "";
  const code = data.response?.code;

  if (details === "manifestLoadError" || details === "manifestLoadTimeOut") {
    if (code === 403) return "Access denied (403). Stream may be geo-blocked or require auth.";
    if (code === 404) return "Stream not found (404). The URL may be expired or wrong.";
    return "Could not load the playlist. Offline, geo-blocked, or blocked by CORS.";
  }
  if (details === "manifestParsingError") {
    return "URL did not return a valid HLS playlist.";
  }
  if (details === "fragLoadError" || details === "levelLoadError") {
    return "Failed loading stream segments. The CDN may block or geo-restrict this feed.";
  }
  if (data.type === "mediaError") {
    return "Media decode error. The stream may use an unsupported codec or DRM.";
  }
  return "This channel may be offline, geo-blocked, or blocked by CORS.";
}

function levelLabel(level: { height?: number; width?: number; bitrate?: number }, index: number): string {
  if (level.height && level.height > 0) {
    if (level.height >= 2160) return "4K";
    if (level.height >= 1440) return "1440p";
    if (level.height >= 1080) return "1080p";
    if (level.height >= 720) return "720p";
    if (level.height >= 480) return "480p";
    if (level.height >= 360) return "360p";
    return `${level.height}p`;
  }
  if (level.bitrate && level.bitrate > 0) {
    const mbps = level.bitrate / 1_000_000;
    if (mbps >= 1) return `${mbps.toFixed(1)} Mbps`;
    return `${Math.round(level.bitrate / 1000)} kbps`;
  }
  return `Quality ${index + 1}`;
}

/** HLS config tuned to prefer high quality instead of starting low. */
const HLS_HIGH_QUALITY = {
  enableWorker: true,
  // Do not cap quality to the small on-screen video size
  capLevelToPlayerSize: false,
  // Start near the top; ABR can step down if the network struggles
  startLevel: -1,
  abrEwmaDefaultEstimate: 8_000_000, // assume ~8 Mbps until measured
  abrEwmaFastLive: 3.0,
  abrEwmaSlowLive: 9.0,
  abrBandWidthFactor: 0.9,
  abrBandWidthUpFactor: 0.7,
  maxStarvationDelay: 2,
  maxLoadingDelay: 2,
  // Larger buffer = less aggressive quality drops
  maxBufferLength: 40,
  maxMaxBufferLength: 80,
  maxBufferSize: 60 * 1000 * 1000,
  maxBufferHole: 0.5,
  highBufferWatchdogPeriod: 1,
  manifestLoadingMaxRetry: 3,
  levelLoadingMaxRetry: 3,
  fragLoadingMaxRetry: 4,
  xhrSetup(xhr: XMLHttpRequest) {
    xhr.withCredentials = false;
  },
} as const;

export default function Player({
  channel,
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
}: {
  channel: Channel;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [muted, setMuted] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [qualities, setQualities] = useState<QualityOption[]>([{ level: -1, label: "Auto" }]);
  /** -1 = auto, otherwise fixed level index */
  const [quality, setQuality] = useState(-1);
  const [showQuality, setShowQuality] = useState(false);
  const [activeLabel, setActiveLabel] = useState("Auto");
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([]);
  const [audioId, setAudioId] = useState(0);
  const [audioLabel, setAudioLabel] = useState("");
  const [showAudio, setShowAudio] = useState(false);

  const syncAudioTracks = (hls: Hls) => {
    const tracks = hls.audioTracks || [];
    if (tracks.length <= 1) {
      setAudioTracks([]);
      setAudioLabel(tracks[0] ? audioTrackLabel(tracks[0], 0) : "");
      setAudioId(hls.audioTrack >= 0 ? hls.audioTrack : 0);
      return;
    }
    const opts = tracks.map((t, i) => ({
      id: i,
      label: audioTrackLabel(t, i),
    }));
    setAudioTracks(opts);
    const cur = hls.audioTrack >= 0 && hls.audioTrack < tracks.length ? hls.audioTrack : 0;
    setAudioId(cur);
    setAudioLabel(opts[cur]?.label || "");
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setStatus("loading");
    setErrorMsg("");
    setQualities([{ level: -1, label: "Auto" }]);
    setQuality(-1);
    setActiveLabel("Auto");
    setShowQuality(false);
    setAudioTracks([]);
    setAudioId(0);
    setAudioLabel("");
    setShowAudio(false);

    let hls: Hls | null = null;
    const onPlaying = () => setStatus("playing");
    video.addEventListener("playing", onPlaying);

    if (Hls.isSupported()) {
      hls = new Hls({ ...HLS_HIGH_QUALITY });
      hlsRef.current = hls;
      hls.loadSource(channel.url.trim());
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        const levels = data.levels || hls!.levels || [];
        const opts: QualityOption[] = [{ level: -1, label: "Auto (best)" }];
        // Highest quality last in list for most manifests — show High → Low
        const indexed = levels.map((lvl, i) => ({ i, lvl }));
        indexed.sort((a, b) => (b.lvl.height || 0) - (a.lvl.height || 0) || (b.lvl.bitrate || 0) - (a.lvl.bitrate || 0));
        for (const { i, lvl } of indexed) {
          opts.push({ level: i, label: levelLabel(lvl, i) });
        }
        setQualities(opts);

        // Prefer highest available quality immediately
        if (levels.length > 0) {
          let best = 0;
          for (let i = 1; i < levels.length; i++) {
            const a = levels[i];
            const b = levels[best];
            const ah = a.height || 0;
            const bh = b.height || 0;
            if (ah > bh || (ah === bh && (a.bitrate || 0) > (b.bitrate || 0))) best = i;
          }
          // Start on highest, keep ABR on so it can drop if needed
          hls!.startLevel = best;
          hls!.nextLevel = best;
          hls!.loadLevel = best;
          // currentLevel = -1 keeps ABR after first segments; first load uses startLevel
          hls!.currentLevel = -1;
          setActiveLabel(`Auto · ${levelLabel(levels[best], best)}`);
        }

        syncAudioTracks(hls!);
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        if (hls) syncAudioTracks(hls);
      });

      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, () => {
        const tracks = hls!.audioTracks || [];
        const id = hls!.audioTrack;
        if (id >= 0 && id < tracks.length) {
          setAudioId(id);
          setAudioLabel(audioTrackLabel(tracks[id], id));
        }
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
        const lvl = hls!.levels[data.level];
        if (!lvl) return;
        if (hls!.autoLevelEnabled) {
          setActiveLabel(`Auto · ${levelLabel(lvl, data.level)}`);
        } else {
          setActiveLabel(levelLabel(lvl, data.level));
        }
      });

      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && data.details !== "manifestLoadError") {
          hls?.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
          return;
        }
        setErrorMsg(describeHlsError(data));
        setStatus("error");
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      // Safari: native HLS — quality/audio often controlled by the browser / OS
      video.src = channel.url.trim();
      video.play().catch(() => {});
      video.addEventListener(
        "error",
        () => {
          setErrorMsg("Native HLS failed. Stream may be offline, geo-blocked, or unsupported.");
          setStatus("error");
        },
        { once: true }
      );
      // Try native HTMLMediaElement audioTracks if present
      const media = video as HTMLVideoElement & {
        audioTracks?: { length: number; [i: number]: { language?: string; label?: string; enabled: boolean } };
      };
      const tryNativeAudio = () => {
        const list = media.audioTracks;
        if (!list || list.length <= 1) return;
        const opts: AudioOption[] = [];
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          opts.push({
            id: i,
            label: audioTrackLabel({ name: t.label, lang: t.language }, i),
          });
        }
        setAudioTracks(opts);
        let cur = 0;
        for (let i = 0; i < list.length; i++) {
          if (list[i].enabled) {
            cur = i;
            break;
          }
        }
        setAudioId(cur);
        setAudioLabel(opts[cur]?.label || "");
      };
      video.addEventListener("loadedmetadata", tryNativeAudio, { once: true });
    } else {
      setErrorMsg("HLS is not supported in this browser.");
      setStatus("error");
    }

    return () => {
      video.removeEventListener("playing", onPlaying);
      hls?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };
  }, [channel.url, retryKey]);

  const applyQuality = (level: number) => {
    const hls = hlsRef.current;
    if (!hls) return;
    setQuality(level);
    if (level === -1) {
      // Auto: unlock ABR, bias toward high quality
      hls.currentLevel = -1;
      if (hls.levels.length > 0) {
        let best = 0;
        for (let i = 1; i < hls.levels.length; i++) {
          if ((hls.levels[i].height || 0) > (hls.levels[best].height || 0)) best = i;
        }
        hls.nextLevel = best;
      }
      setActiveLabel("Auto (best)");
    } else {
      hls.currentLevel = level;
      const lvl = hls.levels[level];
      setActiveLabel(lvl ? levelLabel(lvl, level) : `Q${level}`);
    }
    setShowQuality(false);
    setShowAudio(false);
  };

  const applyAudio = (id: number) => {
    const hls = hlsRef.current;
    if (hls && hls.audioTracks.length > id) {
      hls.audioTrack = id;
      const t = hls.audioTracks[id];
      setAudioId(id);
      setAudioLabel(audioTrackLabel(t, id));
    } else {
      // Safari native audioTracks
      const video = videoRef.current as HTMLVideoElement & {
        audioTracks?: { length: number; [i: number]: { enabled: boolean; language?: string; label?: string } };
      };
      const list = video?.audioTracks;
      if (list && list.length > id) {
        for (let i = 0; i < list.length; i++) list[i].enabled = i === id;
        setAudioId(id);
        setAudioLabel(audioTrackLabel({ name: list[id].label, lang: list[id].language }, id));
      }
    }
    setShowAudio(false);
    setShowQuality(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (showQuality || showAudio) {
          setShowQuality(false);
          setShowAudio(false);
        } else onClose();
      } else if (e.key === " " || e.key === "k" || e.key === "K") {
        e.preventDefault();
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        fullscreen();
      } else if (e.key === "ArrowLeft" && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && hasNext && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext, hasPrev, hasNext, showQuality, showAudio]);

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const fullscreen = () => {
    const el = videoRef.current?.parentElement;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md grid place-items-end sm:place-items-center p-0 sm:p-4 md:p-6 modal-backdrop safe-top"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${channel.name}`}
    >
      <div
        className="relative w-full sm:max-w-3xl md:max-w-4xl lg:max-w-5xl xl:max-w-6xl rounded-t-2xl sm:rounded-2xl overflow-hidden bg-surface border border-white/10 shadow-2xl modal-panel max-h-[100dvh] sm:max-h-[min(92dvh,900px)] flex flex-col safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-0" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-4 py-2 sm:py-3 border-b border-white/5 shrink-0">
          {channel.logo ? (
            <img
              src={channel.logo}
              alt=""
              className="h-8 w-8 sm:h-9 sm:w-9 object-contain rounded-lg bg-white/5 p-0.5 shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="font-semibold truncate text-sm sm:text-base">{channel.name}</div>
            <div className="text-[11px] sm:text-xs text-muted truncate flex items-center gap-2">
              <span className="truncate">{channel.group}</span>
              <span className="shrink-0 text-brand/90 font-medium">{activeLabel}</span>
              {audioLabel && audioTracks.length > 1 && (
                <span className="shrink-0 hidden xs:inline text-foreground/70">· {audioLabel}</span>
              )}
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-red-400 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500 live-dot" /> Live
          </span>

          <div className="flex items-center gap-0 shrink-0">
            <button
              onClick={onPrev}
              disabled={!hasPrev}
              className="p-2.5 rounded-full hover:bg-white/10 text-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors tap-target flex items-center justify-center"
              aria-label="Previous channel"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={onNext}
              disabled={!hasNext}
              className="p-2.5 rounded-full hover:bg-white/10 text-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors tap-target flex items-center justify-center"
              aria-label="Next channel"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            {/* Language / audio */}
            {audioTracks.length > 1 && (
              <div className="relative">
                <button
                  onClick={() => {
                    setShowAudio((v) => !v);
                    setShowQuality(false);
                  }}
                  className={`p-2.5 rounded-full hover:bg-white/10 transition-colors tap-target flex items-center justify-center ${
                    showAudio ? "text-brand bg-brand/10" : "text-muted hover:text-foreground"
                  }`}
                  aria-label="Audio language"
                  title={audioLabel ? `Language: ${audioLabel}` : "Language"}
                >
                  <Languages className="w-4 h-4" />
                </button>
                {showAudio && (
                  <div className="absolute right-0 top-full mt-1 z-20 min-w-[10.5rem] max-h-56 overflow-y-auto rounded-xl bg-surface-2 border border-white/15 shadow-2xl py-1">
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted sticky top-0 bg-surface-2">
                      Language
                    </div>
                    {audioTracks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => applyAudio(t.id)}
                        className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                          audioId === t.id
                            ? "bg-brand/20 text-brand font-semibold"
                            : "text-foreground hover:bg-white/10"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quality */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowQuality((v) => !v);
                  setShowAudio(false);
                }}
                className={`p-2.5 rounded-full hover:bg-white/10 transition-colors tap-target flex items-center justify-center ${
                  showQuality ? "text-brand bg-brand/10" : "text-muted hover:text-foreground"
                }`}
                aria-label="Video quality"
                title={`Quality: ${activeLabel}`}
              >
                <Settings2 className="w-4 h-4" />
              </button>
              {showQuality && qualities.length > 1 && (
                <div className="absolute right-0 top-full mt-1 z-20 min-w-[9rem] rounded-xl bg-surface-2 border border-white/15 shadow-2xl py-1 overflow-hidden">
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                    Quality
                  </div>
                  {qualities.map((q) => (
                    <button
                      key={q.level}
                      onClick={() => applyQuality(q.level)}
                      className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                        quality === q.level
                          ? "bg-brand/20 text-brand font-semibold"
                          : "text-foreground hover:bg-white/10"
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={toggleMute}
              className="p-2.5 rounded-full hover:bg-white/10 text-muted hover:text-foreground transition-colors tap-target flex items-center justify-center"
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={fullscreen}
              className="p-2.5 rounded-full hover:bg-white/10 text-muted hover:text-foreground transition-colors tap-target flex items-center justify-center"
              aria-label="Fullscreen"
            >
              <Maximize className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2.5 rounded-full hover:bg-white/10 text-muted hover:text-foreground transition-colors tap-target flex items-center justify-center"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative aspect-video w-full bg-black group/video shrink-0">
          <video
            ref={videoRef}
            className="h-full w-full max-h-[min(56dvh,70vw)] sm:max-h-none object-contain"
            controls
            playsInline
          />

          {hasPrev && (
            <button
              onClick={onPrev}
              className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-black/50 text-white/90 sm:opacity-0 sm:group-hover/video:opacity-100 hover:bg-black/70 transition-all border border-white/10 tap-target"
              aria-label="Previous channel"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {hasNext && (
            <button
              onClick={onNext}
              className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 p-2.5 sm:p-3 rounded-full bg-black/50 text-white/90 sm:opacity-0 sm:group-hover/video:opacity-100 hover:bg-black/70 transition-all border border-white/10 tap-target"
              aria-label="Next channel"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {status === "loading" && (
            <div className="absolute inset-0 grid place-items-center pointer-events-none bg-black/40">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-9 h-9 sm:w-10 sm:h-10 animate-spin text-white/80" />
                <p className="text-xs sm:text-sm text-white/60">Connecting in high quality…</p>
              </div>
            </div>
          )}
          {status === "error" && (
            <div className="absolute inset-0 grid place-items-center bg-black/85 p-4">
              <div className="flex flex-col items-center gap-3 text-center max-w-md">
                <TriangleAlert className="w-9 h-9 sm:w-10 sm:h-10 text-amber-400" />
                <p className="font-semibold text-sm sm:text-base">Stream unavailable</p>
                <p className="text-xs sm:text-sm text-muted">{errorMsg}</p>
                <div className="flex flex-wrap justify-center gap-2 mt-1">
                  <button
                    onClick={() => setRetryKey((k) => k + 1)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-brand text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-11"
                  >
                    <RefreshCw className="w-4 h-4" /> Retry
                  </button>
                  {hasNext && (
                    <button
                      onClick={onNext}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 text-sm font-semibold hover:bg-white/15 transition-colors min-h-11"
                    >
                      Next channel
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
