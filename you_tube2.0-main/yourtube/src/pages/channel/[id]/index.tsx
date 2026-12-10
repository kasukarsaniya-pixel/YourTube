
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
  const [actionMessage, setActionMessage] = useState("");
  const [deletingVideoId, setDeletingVideoId] = useState<string | null>(
    null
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

  const isOwner =
    Boolean(user?._id && channel?._id) &&
    String(user?._id) === String(channel?._id);

  const handleDeleteVideo = async (videoId: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this video? This action cannot be undone."
    );

    if (!confirmed) return;

    try {
      setDeletingVideoId(videoId);
      setActionMessage("");

      await axiosInstance.delete(`/video/delete/${videoId}`);

      setVideos((previousVideos) =>
        previousVideos.filter((video) => video._id !== videoId)
      );

      setActionMessage("Video deleted successfully.");
    } catch (err: any) {
      console.error("Video deletion error:", err);

      setActionMessage(
        err.response?.data?.message ||
          "Unable to delete video. Please try again."
      );
    } finally {
      setDeletingVideoId(null);
    }
  };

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
          {actionMessage && (
            <p className="mb-4 text-sm" role="status">
              {actionMessage}
            </p>
          )}

          <ChannelVideos
            videos={videos}
            isOwner={isOwner}
            onDelete={handleDeleteVideo}
            deletingVideoId={deletingVideoId}
          />
        </div>
      </div>
    </div>
  );
};

export default Index;

