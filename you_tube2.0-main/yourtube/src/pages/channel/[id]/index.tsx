
import ChannelHeader from "@/components/ChannelHeader";
import Channeltabs from "@/components/Channeltabs";
import ChannelVideos from "@/components/ChannelVideos";
import VideoUploader from "@/components/VideoUploader";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

interface Channel {
  _id: string;
  name?: string;
  channelname?: string;
  description?: string;
  image?: string;
  joinedon?: string;
}

interface Video {
  _id: string;
  uploader?: string;
  [key: string]: any;
}

const Index = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useUser();

  const [channel, setChannel] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  console.log("Logged-in user:", user);
  console.log("Channel ID:", channel?._id);
  console.log(
    "Is owner:",
    Boolean(
      user?._id &&
      channel?._id &&
      String(user._id) === String(channel._id)
    )
  );

  useEffect(() => {
    if (!router.isReady || typeof id !== "string") return;

    const fetchChannelData = async () => {
      try {
        setLoading(true);
        setError("");

        const [channelResponse, videoResponse] = await Promise.all([
          axiosInstance.get(`/user/channel/${id}`),
          axiosInstance.get("/video/getall"),
        ]);

        const channelData = channelResponse.data?.channel;

        if (!channelData) {
          throw new Error("Channel not found.");
        }

        setChannel(channelData);

        const allVideos = Array.isArray(videoResponse.data)
          ? videoResponse.data
          : Array.isArray(videoResponse.data?.videos)
          ? videoResponse.data.videos
          : [];

        const channelVideos = allVideos.filter(
          (video: Video) => String(video.uploader) === String(id)
        );

        setVideos(channelVideos);
      } catch (err: any) {
        console.error("Error loading channel:", err);

        setError(
          err.response?.data?.message ||
            err.message ||
            "Unable to load channel."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchChannelData();
  }, [router.isReady, id]);

  if (!router.isReady || loading) {
    return <div className="p-6">Loading channel...</div>;
  }

  if (error || !channel) {
    return (
      <div className="p-6 text-center">
        <h2 className="text-xl font-semibold mb-2">
          Channel unavailable
        </h2>
        <p className="text-gray-600">
          {error || "This channel could not be found."}
        </p>
      </div>
    );
  }

  const isOwner = String(user?._id) === String(channel._id);

  return (
    <div className="flex-1 min-h-screen bg-background text-foreground">
      <div className="max-w-full mx-auto">
        <ChannelHeader channel={channel} user={user} />

        <Channeltabs />

        {isOwner && (
          <div className="px-4 pb-8">
            <VideoUploader
              channelId={channel._id}
              channelName={channel.channelname || channel.name || ""}
            />
          </div>
        )}

        <div className="px-4 pb-8">
          <ChannelVideos videos={videos} />
        </div>
      </div>
    </div>
  );
};

export default Index;
