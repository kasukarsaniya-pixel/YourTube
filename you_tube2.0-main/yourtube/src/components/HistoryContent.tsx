
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, X, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

export default function HistoryContent() {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();

  useEffect(() => {
    if (user) {
      setLoading(true);
      loadHistory();
    } else {
      setHistory([]);
      setLoading(false);
    }
  }, [user]);

  const loadHistory = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      const historyData = await axiosInstance.get(
        `/history/${user._id}`
      );

      const validHistory = Array.isArray(historyData.data)
        ? historyData.data.filter(
            (item: any) =>
              item &&
              item.videoid &&
              item.videoid._id &&
              item.videoid.thumbnail
          )
        : [];

      setHistory(validHistory);
    } catch (error) {
      console.error("Error loading history:", error);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromHistory = async (historyId: string) => {
    setHistory((prevHistory) =>
      prevHistory.filter((item) => item._id !== historyId)
    );
  };

  const getMediaURL = (path: string | undefined) => {
    if (!path) return "/placeholder.png";

    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }

    const backendURL =
      process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

    const cleanPath = path
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");

    return `${backendURL.replace(/\/+$/, "")}/${cleanPath}`;
  };

  if (loading) {
    return <div>Loading history...</div>;
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Keep track of what you watch
        </h2>
        <p className="text-gray-600">
          Please log in to view your watch history.
        </p>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          No watch history yet
        </h2>
        <p className="text-gray-600">
          Videos you watch will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">
          {history.length} videos
        </p>
      </div>

      <div className="space-y-4">
        {history.map((item) => (
          <div key={item._id} className="flex gap-4 group">
            <Link
              href={`/watch/${item.videoid._id}`}
              className="flex-shrink-0"
            >
              <div className="relative w-40 aspect-video bg-gray-100 rounded overflow-hidden">
                <img
                  src={getMediaURL(item.videoid.thumbnail)}
                  alt={item.videoid.videotitle || "Video thumbnail"}
                  onError={(event) => {
                    event.currentTarget.src = "/placeholder.png";
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
            </Link>

            <div className="flex-1 min-w-0">
              <Link href={`/watch/${item.videoid._id}`}>
                <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                  {item.videoid.videotitle || "Untitled video"}
                </h3>
              </Link>

              <p className="text-sm text-gray-600">
                {item.videoid.videochanel || "Unknown channel"}
              </p>

              <p className="text-sm text-gray-600">
                {(item.videoid.views || 0).toLocaleString()} views
                {item.videoid.createdAt &&
                  ` • ${formatDistanceToNow(
                    new Date(item.videoid.createdAt)
                  )} ago`}
              </p>

              <p className="text-xs text-gray-500 mt-1">
                Last watched{" "}
                {formatDistanceToNow(
                  new Date(
                    item.likedon || item.updatedAt || item.createdAt
                  )
                )} ago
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
                    handleRemoveFromHistory(item._id)
                  }
                >
                  <X className="w-4 h-4 mr-2" />
                  Remove from watch history
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>
    </div>
  );
}
