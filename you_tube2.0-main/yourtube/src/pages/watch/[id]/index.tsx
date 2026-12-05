
import Comments from "@/components/Comments";
import RelatedVideos from "@/components/RelatedVideos";
import VideoInfo from "@/components/VideoInfo";
import Videopplayer from "@/components/Videopplayer";
import axiosInstance from "@/lib/axiosinstance";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

const Index = () => {
  const router = useRouter();
  const { id } = router.query;

  const [videos, setvideo] = useState<any>(null);
  const [video, setvide] = useState<any>(null);
  const [loading, setloading] = useState(true);

  useEffect(() => {
    const fetchvideo = async () => {
      if (!id || typeof id !== "string") return;

      try {
        const res = await axiosInstance.get("/video/getall");
        const allVideos = res.data || [];

        const selectedVideo = allVideos.find(
          (vid: any) => vid._id === id
        );

        setvideo(selectedVideo || null);
        setvide(allVideos);
      } catch (error) {
        console.log(error);
      } finally {
        setloading(false);
      }
    };

    fetchvideo();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground p-6">
        Loading...
      </div>
    );
  }

  if (!videos) {
    return (
      <div className="min-h-screen bg-background text-foreground p-6">
        Video not found
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <Videopplayer
              key={videos._id}
              video={videos}
              allVideos={video || []}
            />
            <VideoInfo video={videos} />
            <Comments videoId={id as string} />
          </div>

          <div className="space-y-4">
            <RelatedVideos videos={video} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
