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
} from "lucide-react";
import type { Channel } from "./playlist";

type Status = "loading" | "playing" | "error";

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
  const [status, setStatus] = useState<Status>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [muted, setMuted] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setStatus("loading");
    setErrorMsg("");

    let hls: Hls | null = null;
    const onPlaying = () => setStatus("playing");
    video.addEventListener("playing", onPlaying);

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        manifestLoadingMaxRetry: 2,
        levelLoadingMaxRetry: 2,
        fragLoadingMaxRetry: 2,
        xhrSetup(xhr) {
          xhr.withCredentials = false;
        },
      });
      hls.loadSource(channel.url.trim());
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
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
    } else {
      setErrorMsg("HLS is not supported in this browser.");
      setStatus("error");
    }

    return () => {
      video.removeEventListener("playing", onPlaying);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [channel.url, retryKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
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
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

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
        {/* Drag handle (mobile) */}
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
            <div className="text-[11px] sm:text-xs text-muted truncate">{channel.group}</div>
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
                <p className="text-xs sm:text-sm text-white/60">Connecting to stream…</p>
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
