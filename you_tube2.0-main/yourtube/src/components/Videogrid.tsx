
"use client";

import React, { useEffect, useState } from "react";
import Videocard from "./videocard";
import axiosInstance from "@/lib/axiosinstance";

interface Video {
  _id: string;
  category?: string;
  [key: string]: any;
}

interface VideogridProps {
  selectedCategory: string;
}

const Videogrid = ({ selectedCategory }: VideogridProps) => {
  const [videos, setvideo] = useState<Video[]>([]);
  const [loading, setloading] = useState(true);
  const [error, seterror] = useState("");

  useEffect(() => {
    const fetchvideo = async () => {
      try {
        const res = await axiosInstance.get("/video/getall");

        const videoData = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.videos)
          ? res.data.videos
          : [];

        setvideo(videoData);
      } catch (error) {
        console.error("Error fetching videos:", error);
        seterror("Unable to load videos. Please try again later.");
      } finally {
        setloading(false);
      }
    };

    fetchvideo();
  }, []);

  const filteredVideos =
    selectedCategory === "All"
      ? videos
      : videos.filter(
          (video) =>
            video.category?.toLowerCase() === selectedCategory.toLowerCase()
        );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {loading ? (
        <p>Loading videos...</p>
      ) : error ? (
        <p className="text-red-500">{error}</p>
      ) : filteredVideos.length > 0 ? (
        filteredVideos.map((video) => (
          <Videocard key={video._id} video={video} />
        ))
      ) : (
        <p className="col-span-full text-center text-gray-500">
          No videos available in this category.
        </p>
      )}
    </div>
  );
};

export default Videogrid;
