
import React, { useEffect, useState } from "react";
import axiosInstance from "@/lib/axiosinstance";
import Videocard from "@/components/videocard";

interface Video {
  _id: string;
  videotitle?: string;
  videochanel?: string;
  category?: string;
  [key: string]: any;
}

interface SearchResultProps {
  query: string | string[];
}

export default function SearchResult({ query }: SearchResultProps) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const searchQuery = Array.isArray(query)
    ? query[0] || ""
    : query || "";

  useEffect(() => {
    const fetchVideos = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await axiosInstance.get("/video/getall");

        const allVideos = Array.isArray(response.data)
          ? response.data
          : Array.isArray(response.data?.videos)
          ? response.data.videos
          : [];

        const keyword = searchQuery.trim().toLowerCase();

        const filteredVideos = allVideos.filter((video: Video) => {
          const title = video.videotitle || "";
          const channel = video.videochanel || "";
          const category = video.category || "";

          return (
            title.toLowerCase().includes(keyword) ||
            channel.toLowerCase().includes(keyword) ||
            category.toLowerCase().includes(keyword)
          );
        });

        setVideos(filteredVideos);
      } catch (err: any) {
        console.error("Error fetching search results:", err);
        setError(
          err.response?.data?.message ||
            "Unable to load search results. Please try again."
        );
      } finally {
        setLoading(false);
      }
    };

    if (searchQuery.trim()) {
      fetchVideos();
    } else {
      setVideos([]);
      setLoading(false);
      setError("");
    }
  }, [searchQuery]);

  if (!searchQuery.trim()) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">
          Enter a search term to find videos and channels.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Searching videos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">{error}</p>
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">
          No results found
        </h2>
        <p className="text-muted-foreground">
          Try different keywords or search for a channel name.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Showing {videos.length} results for "{searchQuery}"
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {videos.map((video) => (
          <Videocard key={video._id} video={video} />
        ))}
      </div>
    </div>
  );
}
