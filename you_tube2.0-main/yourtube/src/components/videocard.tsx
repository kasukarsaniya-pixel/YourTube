
"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback } from "./ui/avatar";

interface VideoCardProps {
  video: any;
  isOwner?: boolean;
  onDelete?: (videoId: string) => void;
  isDeleting?: boolean;
}

export default function VideoCard({
  video,
  isOwner = false,
  onDelete,
  isDeleting = false,
}: VideoCardProps) {
  const [duration, setDuration] = useState("");

  const backendURL =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";

    const totalSeconds = Math.floor(seconds);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const remainingSeconds = totalSeconds % 60;

    const pad = (value: number) => String(value).padStart(2, "0");

    if (hours > 0) {
      return `${hours}:${pad(minutes)}:${pad(remainingSeconds)}`;
    }

    return `${minutes}:${pad(remainingSeconds)}`;
  };

  const getMediaURL = (path: string | undefined) => {
    if (!path) return "";

    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }

    const cleanPath = path.replace(/\\/g, "/").replace(/^\/+/, "");
    return `${backendURL}/${cleanPath}`;
  };

  const thumbnailURL = getMediaURL(video?.thumbnail);
  const videoURL = getMediaURL(video?.filepath);

  const handleMetadata = (
    e: React.SyntheticEvent<HTMLVideoElement>
  ) => {
    setDuration(formatTime(e.currentTarget.duration));
  };

  return (
    <div className="group">
      <Link href={`/watch/${video?._id}`}>
        <div className="space-y-3">
          <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-800">
            {thumbnailURL ? (
              <>
                <img
                  src={thumbnailURL}
                  alt={video?.videotitle || "Video thumbnail"}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />

                {videoURL && (
                  <video
                    src={videoURL}
                    preload="metadata"
                    muted
                    className="hidden"
                    onLoadedMetadata={handleMetadata}
                  />
                )}
              </>
            ) : (
              videoURL && (
                <video
                  src={videoURL}
                  className="w-full h-full object-cover"
                  preload="metadata"
                  muted
                  onLoadedMetadata={handleMetadata}
                />
              )
            )}

            <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-1 rounded">
              {duration || "0:00"}
            </div>
          </div>

          <div className="flex gap-3">
            <Avatar className="w-9 h-9 flex-shrink-0">
              <AvatarFallback className="bg-zinc-700 text-white">
                {video?.videochanel?.[0] || "U"}
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-sm line-clamp-2 text-foreground group-hover:text-blue-500">
                {video?.videotitle}
              </h3>

              <p className="text-sm text-muted-foreground mt-1">
                {video?.videochanel}
              </p>

              <p className="text-sm text-muted-foreground">
                {video?.views?.toLocaleString() || 0} views •{" "}
                {video?.createdAt
                  ? formatDistanceToNow(new Date(video.createdAt))
                  : "Recently"}{" "}
                ago
              </p>
            </div>
          </div>
        </div>
      </Link>

      {isOwner && (
        <div className="mt-3">
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onDelete?.(video._id)}
            className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? "Deleting..." : "Delete video"}
          </button>
        </div>
      )}
    </div>
  );
}
