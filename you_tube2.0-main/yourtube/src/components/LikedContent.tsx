
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, X, ThumbsUp, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

const PLAYLIST_KEY = "yourtube-playlist";
const PLAYLIST_ACTIVE = "yourtube-playlist-active";
const AUTOPLAY_NEXT = "yourtube-autoplay-next";

export default function LikedVideosContent() {
  const router = useRouter();

  const [likedVideos, setLikedVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();

  const loadLikedVideos = useCallback(async () => {
    if (!user?._id) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const response = await axiosInstance.get(`/like/${user._id}`);

      console.log("LIKED VIDEOS API RESPONSE:", response.data);

      const validVideos = Array.isArray(response.data)
        ? response.data.filter((item: any) => item.videoid?._id)
        : [];

      setLikedVideos(validVideos);
    } catch (error) {
      console.error("Error loading liked videos:", error);
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    loadLikedVideos();
  }, [loadLikedVideos]);

  const handlePlayAll = () => {
    const videoIds = likedVideos
      .map((item) => item.videoid?._id)
      .filter((id): id is string => Boolean(id));

    if (videoIds.length === 0) return;

    sessionStorage.setItem(PLAYLIST_KEY, JSON.stringify(videoIds));
    sessionStorage.setItem(PLAYLIST_ACTIVE, "true");
    sessionStorage.setItem(AUTOPLAY_NEXT, "true");

    router.push(`/watch/${videoIds[0]}`);
  };

  const handleUnlikeVideo = async (
    videoId: string,
    likedVideoId: string
  ) => {
    if (!videoId) return;

    try {
      await axiosInstance.post(`/like/${videoId}`);

      setLikedVideos((previousVideos) =>
        previousVideos.filter((item) => item._id !== likedVideoId)
      );
    } catch (error) {
      console.error("Error unliking video:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <ThumbsUp className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Keep track of videos you like
        </h2>
        <p className="text-gray-600">
          Sign in to see your liked videos.
        </p>
      </div>
    );
  }

  if (loading) {
    return <div>Loading liked videos...</div>;
  }

  if (likedVideos.length === 0) {
    return (
      <div className="text-center py-12">
        <ThumbsUp className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          No liked videos yet
        </h2>
        <p className="text-gray-600">
          Videos you like will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">
          {likedVideos.length} videos
        </p>

        <Button
          onClick={handlePlayAll}
          className="flex items-center gap-2"
        >
          <Play className="w-4 h-4" />
          Play all
        </Button>
      </div>

      <div className="space-y-4">
        {likedVideos.map((item) => {
          const video = item.videoid;

          if (!video?._id) return null;

          const videoUrl = `/watch/${video._id}`;

          return (
            <div key={item._id} className="flex gap-4 group">
              <Link href={videoUrl} className="flex-shrink-0">
                <div className="relative w-40 aspect-video bg-gray-100 rounded overflow-hidden">
                  <img
                    src={video.thumbnail || "/placeholder.png"}
                    alt={video.videotitle || "Video thumbnail"}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    onError={(event) => {
                      event.currentTarget.src = "/placeholder.png";
                    }}
                  />
                </div>
              </Link>

              <div className="flex-1 min-w-0">
                <Link href={videoUrl}>
                  <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                    {video.videotitle || "Untitled video"}
                  </h3>
                </Link>

                <p className="text-sm text-gray-600">
                  {video.videochanel || "Unknown channel"}
                </p>

                <p className="text-sm text-gray-600">
                  {(video.views || 0).toLocaleString()} views
                  {" • "}
                  {video.createdAt
                    ? `${formatDistanceToNow(
                        new Date(video.createdAt)
                      )} ago`
                    : ""}
                </p>

                <p className="text-xs text-gray-500 mt-1">
                  Liked{" "}
                  {item.createdAt
                    ? `${formatDistanceToNow(
                        new Date(item.createdAt)
                      )} ago`
                    : "recently"}
                </p>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() =>
                      handleUnlikeVideo(video._id, item._id)
                    }
                  >
                    <X className="w-4 h-4 mr-2" />
                    Remove from liked videos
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
