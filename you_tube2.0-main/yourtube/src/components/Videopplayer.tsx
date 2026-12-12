
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

interface VideoPlayerProps {
  video: {
    _id: string;
    videotitle: string;
    filepath: string;
  };
  allVideos: {
    _id: string;
    videotitle: string;
    filepath: string;
  }[];
}

const AUTOPLAY_PREFERENCE = "yourtube-autoplay";
const AUTOPLAY_NEXT = "yourtube-autoplay-next";
const PLAYBACK_SPEED = "yourtube-playback-speed";
const PLAYLIST_KEY = "yourtube-playlist";
const PLAYLIST_ACTIVE = "yourtube-playlist-active";

export default function VideoPlayer({
  video,
  allVideos,
}: VideoPlayerProps) {
  const router = useRouter();
  const { user } = useUser();

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasCountedViewRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [autoplay, setAutoplay] = useState(false);

  useEffect(() => {
    hasCountedViewRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
  }, [video._id]);

  useEffect(() => {
    const savedPreference = localStorage.getItem(AUTOPLAY_PREFERENCE);
    setAutoplay(savedPreference === "true");
  }, []);

  useEffect(() => {
    const savedSpeed = Number(localStorage.getItem(PLAYBACK_SPEED));
    const player = videoRef.current;

    if (player && savedSpeed > 0) {
      player.playbackRate = savedSpeed;
      setSpeed(savedSpeed);
    }
  }, [video._id]);

  const BACKEND_URL =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  const videoUrl = video.filepath
    ? video.filepath.startsWith("http://") ||
      video.filepath.startsWith("https://")
      ? video.filepath
      : `${BACKEND_URL}/${video.filepath
          .replace(/\\/g, "/")
          .replace(/^\/+/, "")}`
    : "";

  const formatTime = (time: number) => {
    if (!Number.isFinite(time)) return "0:00";

    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);

    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const togglePlay = () => {
    const player = videoRef.current;
    if (!player) return;

    if (player.paused) {
      player.play().catch((error) => {
        console.error("Playback error:", error);
      });
    } else {
      player.pause();
    }
  };

  const skip = (seconds: number) => {
    const player = videoRef.current;
    if (!player) return;

    player.currentTime = Math.max(
      0,
      Math.min(player.duration || 0, player.currentTime + seconds)
    );
  };

  const changeVolume = (value: number) => {
    const player = videoRef.current;
    if (!player) return;

    player.volume = value;
    setVolume(value);
    player.muted = value === 0;
    setIsMuted(value === 0);
  };

  const toggleMute = () => {
    const player = videoRef.current;
    if (!player) return;

    player.muted = !player.muted;
    setIsMuted(player.muted);
  };

  const changeSpeed = (value: number) => {
    const player = videoRef.current;
    if (!player) return;

    player.playbackRate = value;
    setSpeed(value);
    localStorage.setItem(PLAYBACK_SPEED, String(value));
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;

    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  };

  const togglePictureInPicture = async () => {
    const player = videoRef.current;
    if (!player) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await player.requestPictureInPicture();
      }
    } catch (error) {
      console.error("Picture-in-picture error:", error);
    }
  };

  const toggleAutoplay = () => {
    const nextValue = !autoplay;

    setAutoplay(nextValue);
    localStorage.setItem(AUTOPLAY_PREFERENCE, String(nextValue));

    if (!nextValue) {
      sessionStorage.removeItem(AUTOPLAY_NEXT);
    }
  };

  // Play the next video from the active playlist.
  const playNextVideo = () => {
    const playlistActive =
      sessionStorage.getItem(PLAYLIST_ACTIVE) === "true";

    if (playlistActive) {
      let playlist: string[] = [];

      try {
        playlist = JSON.parse(
          sessionStorage.getItem(PLAYLIST_KEY) || "[]"
        );
      } catch (error) {
        console.error("Invalid playlist:", error);
      }

      const currentIndex = playlist.indexOf(video._id);
      const nextVideoId = playlist[currentIndex + 1];

      if (nextVideoId) {
        sessionStorage.setItem(AUTOPLAY_NEXT, "true");
        router.push(`/watch/${nextVideoId}`);
      } else {
        // Playlist finished.
        sessionStorage.removeItem(PLAYLIST_KEY);
        sessionStorage.removeItem(PLAYLIST_ACTIVE);
        sessionStorage.removeItem(AUTOPLAY_NEXT);
      }

      return;
    }

    // Normal autoplay outside a playlist.
    if (!autoplay || !allVideos?.length) return;

    const currentIndex = allVideos.findIndex(
      (item) => item._id === video._id
    );

    const nextVideo = allVideos[currentIndex + 1];

    if (nextVideo) {
      sessionStorage.setItem(AUTOPLAY_NEXT, "true");
      router.push(`/watch/${nextVideo._id}`);
    }
  };

  const handlePlay = () => {
    setIsPlaying(true);

    if (hasCountedViewRef.current) return;

    hasCountedViewRef.current = true;

    const recordView = async () => {
      try {
        if (user?._id) {
          await axiosInstance.post(`/history/${video._id}`, {
            userId: user._id,
          });
        } else {
          await axiosInstance.post(`/history/views/${video._id}`);
        }
      } catch (error) {
        console.error("View counting failed:", error);
        hasCountedViewRef.current = false;
      }
    };

    void recordView();
  };

  // Track playback progress and handle the end of each video.
  useEffect(() => {
    const player = videoRef.current;
    if (!player) return;

    const savedPosition = localStorage.getItem(
      `video-progress-${video._id}`
    );

    const handleLoadedMetadata = () => {
      setDuration(player.duration);

      if (savedPosition) {
        const savedTime = Number(savedPosition);

        if (
          Number.isFinite(savedTime) &&
          savedTime > 0 &&
          savedTime < player.duration - 5
        ) {
          player.currentTime = savedTime;
        }
      }
    };

    const handleTimeUpdate = () => {
      setCurrentTime(player.currentTime);

      if (player.currentTime > 0) {
        localStorage.setItem(
          `video-progress-${video._id}`,
          String(player.currentTime)
        );
      }
    };

    const handlePause = () => setIsPlaying(false);

    const handleEnded = () => {
      setIsPlaying(false);
      localStorage.removeItem(`video-progress-${video._id}`);
      playNextVideo();
    };

    player.addEventListener("loadedmetadata", handleLoadedMetadata);
    player.addEventListener("timeupdate", handleTimeUpdate);
    player.addEventListener("play", handlePlay);
    player.addEventListener("pause", handlePause);
    player.addEventListener("ended", handleEnded);

    return () => {
      player.removeEventListener("loadedmetadata", handleLoadedMetadata);
      player.removeEventListener("timeupdate", handleTimeUpdate);
      player.removeEventListener("play", handlePlay);
      player.removeEventListener("pause", handlePause);
      player.removeEventListener("ended", handleEnded);
    };
  }, [video._id, autoplay, allVideos, router, user?._id]);

  // Start playback automatically when Play All opens the playlist.
  useEffect(() => {
    const player = videoRef.current;
    if (!player) return;

    const shouldAutoplay =
      sessionStorage.getItem(AUTOPLAY_NEXT) === "true";

    if (!shouldAutoplay) return;

    let cancelled = false;
    let started = false;

    const startPlayback = async () => {
      if (cancelled || started) return;

      started = true;

      try {
        player.muted = false;
        setIsMuted(false);

        await player.play();

        if (!cancelled) {
          sessionStorage.removeItem(AUTOPLAY_NEXT);
        }
      } catch (soundError) {
        if (cancelled) return;

        console.warn("Trying muted autoplay:", soundError);

        player.muted = true;
        setIsMuted(true);

        try {
          await player.play();

          if (!cancelled) {
            sessionStorage.removeItem(AUTOPLAY_NEXT);
          }
        } catch (mutedError) {
          console.error("Browser blocked autoplay:", mutedError);
          sessionStorage.removeItem(AUTOPLAY_NEXT);
        }
      }
    };

    if (player.readyState >= 3) {
      void startPlayback();
    } else {
      player.addEventListener("canplay", startPlayback);
    }

    return () => {
      cancelled = true;
      player.removeEventListener("canplay", startPlayback);
    };
  }, [video._id]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;

      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      ) {
        return;
      }

      switch (event.key.toLowerCase()) {
        case " ":
        case "k":
          event.preventDefault();
          togglePlay();
          break;

        case "arrowright":
          event.preventDefault();
          skip(10);
          break;

        case "arrowleft":
          event.preventDefault();
          skip(-10);
          break;

        case "m":
          toggleMute();
          break;

        case "f":
          toggleFullscreen();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  return (
    <div
      ref={containerRef}
      className={`relative aspect-video bg-black rounded-lg overflow-hidden group ${
        isTheaterMode
          ? "w-screen max-w-none left-1/2 -translate-x-1/2"
          : "w-full"
      }`}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
    >
      <video
        ref={videoRef}
        src={videoUrl}
        className="w-full h-full"
        playsInline
        preload="metadata"
        poster="/placeholder.svg"
        onClick={togglePlay}
      >
        Your browser does not support the video tag.
      </video>

      <div
        className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-3 text-white transition-opacity ${
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => {
            const value = Number(e.target.value);

            if (videoRef.current) {
              videoRef.current.currentTime = value;
            }
          }}
          className="w-full cursor-pointer accent-red-600"
          aria-label="Video progress"
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <button onClick={togglePlay} aria-label="Play or pause">
              {isPlaying ? "⏸" : "▶"}
            </button>

            <button onClick={() => skip(-10)} aria-label="Back 10 seconds">
              ↶10
            </button>

            <button onClick={() => skip(10)} aria-label="Forward 10 seconds">
              10↷
            </button>

            <button onClick={toggleMute} aria-label="Mute or unmute">
              {isMuted ? "🔇" : "🔊"}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => changeVolume(Number(e.target.value))}
              className="w-20 accent-red-600"
              aria-label="Volume"
            />

            <span className="text-xs whitespace-nowrap">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <select
              value={speed}
              onChange={(e) => changeSpeed(Number(e.target.value))}
              className="bg-black text-white text-sm rounded p-1"
              aria-label="Playback speed"
            >
              <option value={0.5}>0.5x</option>
              <option value={0.75}>0.75x</option>
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={1.75}>1.75x</option>
              <option value={2}>2x</option>
            </select>

            <button
              onClick={toggleAutoplay}
              title="Toggle autoplay"
              aria-label="Toggle autoplay"
              className={`text-xs px-2 py-1 rounded ${
                autoplay ? "bg-red-600" : "bg-gray-700"
              }`}
            >
              Autoplay {autoplay ? "ON" : "OFF"}
            </button>

            <button
              onClick={togglePictureInPicture}
              title="Picture in picture"
              aria-label="Picture in picture"
            >
              ▣
            </button>

            <button
              onClick={() => setIsTheaterMode((previous) => !previous)}
              title="Theater mode"
              aria-label="Theater mode"
            >
              {isTheaterMode ? "▣" : "▭"}
            </button>

            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label="Fullscreen"
            >
              ⛶
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
