
"use client";

import React, { useEffect, useState } from "react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  Clock,
  Download,
  MoreHorizontal,
  Share,
  ThumbsDown,
  ThumbsUp,
  Check,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

const VideoInfo = ({ video }: any) => {
  const [likes, setlikes] = useState(video.Like || 0);
  const [dislikes, setDislikes] = useState(video.Dislike || 0);

  const [isLiked, setIsLiked] = useState(false);
  const [isDisliked, setIsDisliked] = useState(false);

  const [showFullDescription, setShowFullDescription] = useState(false);
  const [isWatchLater, setIsWatchLater] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);

  const [likeLoading, setLikeLoading] = useState(false);
  const [dislikeLoading, setDislikeLoading] = useState(false);

  const [subscriberCount, setSubscriberCount] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [channelLoading, setChannelLoading] = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);

  const { user } = useUser();

  // Restore Like and Dislike status after refresh.
  useEffect(() => {
    let active = true;

    const checkReactionStatus = async () => {
      if (!user?._id || !video?._id) {
        setIsLiked(false);
        setIsDisliked(false);
        return;
      }

      try {
        const [likeRes, dislikeRes] = await Promise.all([
          axiosInstance.get(`/like/${user._id}`),
          axiosInstance.get(`/like/disliked/${user._id}`),
        ]);

        if (!active) return;

        setIsLiked(
          likeRes.data.some(
            (item: any) =>
              item.videoid?._id?.toString() === video._id.toString()
          )
        );

        setIsDisliked(
          dislikeRes.data.some(
            (item: any) =>
              item.videoid?._id?.toString() === video._id.toString()
          )
        );
      } catch (error) {
        console.error("Reaction status fetch failed:", error);
      }
    };

    checkReactionStatus();

    return () => {
      active = false;
    };
  }, [user?._id, video?._id]);

  // Fetch channel details and subscriber count.
  useEffect(() => {
    const fetchChannelDetails = async () => {
      if (!video?.uploader) {
        setSubscriberCount(0);
        setIsSubscribed(false);
        return;
      }

      try {
        setChannelLoading(true);

        const res = await axiosInstance.get(
          `/user/channel/${video.uploader}`
        );

        setSubscriberCount(res.data.channel.subscriberCount || 0);
        setIsSubscribed(res.data.channel.isSubscribed || false);
      } catch (error) {
        console.error("Channel details fetch failed:", error);
        setSubscriberCount(0);
        setIsSubscribed(false);
      } finally {
        setChannelLoading(false);
      }
    };

    fetchChannelDetails();
  }, [video?.uploader, user?._id]);

  // Update video information when the video changes.
  useEffect(() => {
    setlikes(video.Like || 0);
    setDislikes(video.Dislike || 0);
    setIsDownloaded(false);
  }, [video]);

  // Add video to viewing history.
  useEffect(() => {
    const handleviews = async () => {
      try {
        if (user) {
          await axiosInstance.post(`/history/${video._id}`, {
            userId: user?._id,
          });
        } else {
          await axiosInstance.post(`/history/views/${video?._id}`);
        }
      } catch (error) {
        console.log(error);
      }
    };

    if (video?._id) handleviews();
  }, [user, video?._id]);

  // Check Watch Later status.
  useEffect(() => {
    const checkWatchLater = async () => {
      if (!user?._id || !video?._id) {
        setIsWatchLater(false);
        return;
      }

      try {
        const res = await axiosInstance.get(`/watch/${user._id}`);

        const saved = res.data.some(
          (item: any) =>
            item.videoid?._id?.toString() === video._id.toString()
        );

        setIsWatchLater(saved);
      } catch (error) {
        console.log("Watch Later check failed:", error);
      }
    };

    checkWatchLater();
  }, [user?._id, video?._id]);

  // Check download status.
  useEffect(() => {
    const checkDownloadStatus = async () => {
      if (!user?._id || !video?._id) {
        setIsDownloaded(false);
        return;
      }

      try {
        const res = await axiosInstance.get(
          `/video/download/status/${user._id}/${video._id}`
        );

        setIsDownloaded(res.data.downloaded);
      } catch (error) {
        console.log("Download status check failed:", error);
      }
    };

    checkDownloadStatus();
  }, [user?._id, video?._id]);

  // Like or unlike video.
  const handleLike = async () => {
    if (!user?._id) {
      alert("Please log in to like videos.");
      return;
    }

    if (likeLoading || dislikeLoading) return;

    try {
      setLikeLoading(true);

      const res = await axiosInstance.post(`/like/${video._id}`);

      if (res.data.liked === true) {
        setlikes((prev: number) => prev + 1);

        if (isDisliked) {
          setDislikes((prev: number) => Math.max(0, prev - 1));
        }

        setIsLiked(true);
        setIsDisliked(false);
      } else if (res.data.liked === false) {
        setlikes((prev: number) => Math.max(0, prev - 1));
        setIsLiked(false);
      }
    } catch (error) {
      console.error("Like update failed:", error);
    } finally {
      setLikeLoading(false);
    }
  };

  // Dislike or remove Dislike.
  const handleDislike = async () => {
    if (!user?._id) {
      alert("Please log in to dislike videos.");
      return;
    }

    if (likeLoading || dislikeLoading) return;

    try {
      setDislikeLoading(true);

      const res = await axiosInstance.post(
        `/like/dislike/${video._id}`
      );

      if (res.data.disliked === true) {
        setDislikes((prev: number) => prev + 1);

        if (isLiked) {
          setlikes((prev: number) => Math.max(0, prev - 1));
        }

        setIsDisliked(true);
        setIsLiked(false);
      } else if (res.data.disliked === false) {
        setDislikes((prev: number) => Math.max(0, prev - 1));
        setIsDisliked(false);
      }
    } catch (error) {
      console.error("Dislike update failed:", error);
    } finally {
      setDislikeLoading(false);
    }
  };

  // Add or remove video from Watch Later.
  const handleWatchLater = async () => {
    if (!user?._id) {
      alert("Please log in to use Watch Later.");
      return;
    }

    try {
      const res = await axiosInstance.post(`/watch/${video._id}`, {
        userId: user._id,
      });

      setIsWatchLater(res.data.watchlater);
    } catch (error) {
      console.log("Watch Later update failed:", error);
    }
  };

  // Subscribe or unsubscribe from a channel.
  const handleSubscribe = async () => {
    if (!user?._id) {
      alert("Please log in to subscribe.");
      return;
    }

    if (video?.uploader === user._id) {
      alert("You cannot subscribe to your own channel.");
      return;
    }

    if (subscriptionLoading) return;

    try {
      setSubscriptionLoading(true);

      const res = await axiosInstance.post(
        `/user/channel/${video.uploader}/subscribe`
      );

      setIsSubscribed(res.data.subscribed);
      setSubscriberCount(res.data.subscriberCount);
    } catch (error: any) {
      console.error("Subscription failed:", error);
      alert(
        error.response?.data?.message ||
          "Unable to update subscription. Please try again."
      );
    } finally {
      setSubscriptionLoading(false);
    }
  };

  // Download video.
  const handleDownload = async () => {
    if (!user?._id) {
      alert("Please log in to download videos.");
      return;
    }

    if (downloading || isDownloaded) return;

    try {
      setDownloading(true);

      const response = await axiosInstance.get(
        `/video/download/${video._id}?userId=${user._id}`,
        { responseType: "blob" }
      );

      const blob = new Blob([response.data], {
        type: "video/mp4",
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${video.videotitle || "video"}.mp4`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

      setIsDownloaded(true);
    } catch (error: any) {
      console.error("Download failed:", error);

      if (error.response?.status === 429) {
        alert(
          "Your daily download limit has been reached. Please upgrade your subscription."
        );
      } else if (error.response?.data instanceof Blob) {
        try {
          const errorData = JSON.parse(
            await error.response.data.text()
          );

          alert(errorData.message || "Download failed.");
        } catch {
          alert("Download failed. Please try again.");
        }
      } else {
        alert("Download failed. Please try again.");
      }
    } finally {
      setDownloading(false);
    }
  };

  // Share video link.
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      alert("Video link copied!");
    } catch (error) {
      console.log(error);
      alert("Unable to copy video link.");
    }
  };

  return (
    <div className="space-y-4 text-foreground">
      <h1 className="text-xl font-semibold text-foreground">
        {video.videotitle}
      </h1>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar className="w-10 h-10">
            <AvatarFallback className="bg-muted text-foreground">
              {video.videochanel?.[0] || "U"}
            </AvatarFallback>
          </Avatar>

          <div>
            <h3 className="font-medium text-foreground">
              {video.videochanel}
            </h3>

            <p className="text-sm text-muted-foreground">
              {channelLoading
                ? "Loading subscribers..."
                : `${subscriberCount.toLocaleString()} subscribers`}
            </p>
          </div>

          <Button
            type="button"
            className="ml-4 relative z-50"
            onClick={handleSubscribe}
            disabled={
              channelLoading ||
              subscriptionLoading ||
              video?.uploader === user?._id
            }
          >
            {video?.uploader === user?._id
              ? "Your channel"
              : subscriptionLoading
              ? "Please wait..."
              : isSubscribed
              ? "Subscribed"
              : "Subscribe"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-border bg-muted">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-l-full text-foreground"
              onClick={handleLike}
              disabled={likeLoading || dislikeLoading}
            >
              <ThumbsUp
                className={`w-5 h-5 mr-2 ${
                  isLiked ? "fill-current text-primary" : ""
                }`}
              />
              {likes.toLocaleString()}
            </Button>

            <div className="w-px h-6 bg-border" />

            <Button
              variant="ghost"
              size="sm"
              className="rounded-r-full text-foreground"
              onClick={handleDislike}
              disabled={likeLoading || dislikeLoading}
            >
              <ThumbsDown
                className={`w-5 h-5 mr-2 ${
                  isDisliked ? "fill-current text-primary" : ""
                }`}
              />
              {dislikes.toLocaleString()}
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className={`rounded-full bg-muted text-foreground hover:bg-accent ${
              isWatchLater ? "text-primary" : ""
            }`}
            onClick={handleWatchLater}
          >
            <Clock className="w-5 h-5 mr-2" />
            {isWatchLater ? "Saved" : "Watch Later"}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="rounded-full bg-muted text-foreground hover:bg-accent"
            onClick={handleShare}
          >
            <Share className="w-5 h-5 mr-2" />
            Share
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="rounded-full bg-muted text-foreground hover:bg-accent"
            onClick={handleDownload}
            disabled={downloading || isDownloaded}
          >
            {isDownloaded ? (
              <Check className="w-5 h-5 mr-2" />
            ) : (
              <Download className="w-5 h-5 mr-2" />
            )}

            {downloading
              ? "Downloading..."
              : isDownloaded
              ? "Downloaded"
              : "Download"}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="rounded-full bg-muted text-foreground hover:bg-accent"
          >
            <MoreHorizontal className="w-5 h-5" />
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4 text-card-foreground">
        <div className="mb-2 flex gap-4 text-sm font-medium text-muted-foreground">
          <span>{(video.views || 0).toLocaleString()} views</span>

          <span>
            {video.createdAt
              ? formatDistanceToNow(new Date(video.createdAt))
              : "Recently"}{" "}
            ago
          </span>
        </div>

        <div
          className={`text-sm text-card-foreground ${
            showFullDescription ? "" : "line-clamp-3"
          }`}
        >
          <p>
            Sample video description. This would contain the actual video
            description from the database.
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="mt-2 h-auto p-0 font-medium text-foreground"
          onClick={() =>
            setShowFullDescription(!showFullDescription)
          }
        >
          {showFullDescription ? "Show less" : "Show more"}
        </Button>
      </div>
    </div>
  );
};

export default VideoInfo;
