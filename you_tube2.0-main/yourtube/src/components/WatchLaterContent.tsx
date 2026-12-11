
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, X, Clock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

export default function WatchLaterContent() {
  const [watchLater, setWatchLater] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const { user } = useUser();

  const backendURL =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  const getMediaURL = (path?: string) => {
    if (!path) return "";

    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }

    const cleanPath = path.replace(/\\/g, "/").replace(/^\/+/, "");
    return `${backendURL}/${cleanPath}`;
  };

  useEffect(() => {
    if (user) {
      loadWatchLater();
    } else {
      setWatchLater([]);
      setLoading(false);
    }
  }, [user]);

  const loadWatchLater = async () => {
    if (!user) return;

    try {
      setLoading(true);

      const response = await axiosInstance.get(`/watch/${user._id}`);

      // Temporary debugging log
      console.log("WATCH LATER API RESPONSE:", response.data);

      setWatchLater(response.data);
    } catch (error) {
      console.error("Error loading Watch Later:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromWatchLater = async (
    videoId: string,
    watchLaterId: string
  ) => {
    try {
      setRemovingId(watchLaterId);

      await axiosInstance.post(`/watch/${videoId}`, {
        userId: user?._id,
      });

      setWatchLater((previous) =>
        previous.filter((item) => item._id !== watchLaterId)
      );
    } catch (error) {
      console.error("Error removing from Watch Later:", error);
      alert("Could not remove this video. Please try again.");
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) {
    return <div>Loading Watch Later...</div>;
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Save videos for later
        </h2>
        <p className="text-gray-600">
          Sign in to access your Watch Later playlist.
        </p>
      </div>
    );
  }

  if (watchLater.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          No videos saved
        </h2>
        <p className="text-gray-600">
          Videos you save for later will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">
          {watchLater.length} videos
        </p>
        <Button className="flex items-center gap-2">
          <Play className="w-4 h-4" />
          Play all
        </Button>
      </div>

      <div className="space-y-4">
        {watchLater.map((item) => {
          const thumbnailURL = getMediaURL(item.videoid?.thumbnail);
          const videoURL = getMediaURL(item.videoid?.filepath);

          return (
            <div key={item._id} className="flex gap-4 group">
              <Link
                href={`/watch/${item.videoid?._id}`}
                className="flex-shrink-0"
              >
                <div className="relative w-40 aspect-video bg-gray-100 rounded overflow-hidden">
                  {thumbnailURL ? (
                    <img
                      src={thumbnailURL}
                      alt={item.videoid?.videotitle || "Video thumbnail"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : videoURL ? (
                    <video
                      src={videoURL}
                      className="w-full h-full object-cover"
                      preload="metadata"
                      muted
                    />
                  ) : null}
                </div>
              </Link>

              <div className="flex-1 min-w-0">
                <Link href={`/watch/${item.videoid?._id}`}>
                  <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                    {item.videoid?.videotitle}
                  </h3>
                </Link>

                <p className="text-sm text-gray-600">
                  {item.videoid?.videochanel}
                </p>

                <p className="text-sm text-gray-600">
                  {item.videoid?.views?.toLocaleString() || 0} views •{" "}
                  {item.videoid?.createdAt
                    ? `${formatDistanceToNow(
                        new Date(item.videoid.createdAt)
                      )} ago`
                    : "Recently"}
                </p>

                <p className="text-xs text-gray-500 mt-1">
                  Added {formatDistanceToNow(new Date(item.createdAt))} ago
                </p>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100"
                    disabled={removingId === item._id}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    disabled={removingId === item._id}
                    onClick={() =>
                      handleRemoveFromWatchLater(
                        item.videoid._id,
                        item._id
                      )
                    }
                  >
                    <X className="w-4 h-4 mr-2" />
                    {removingId === item._id
                      ? "Removing..."
                      : "Remove from Watch later"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
      </div>
    </div>
  );
}
