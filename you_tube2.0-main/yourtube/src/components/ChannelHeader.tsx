
import React, { useEffect, useState } from "react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import axiosInstance from "@/lib/axiosinstance";

const ChannelHeader = ({ channel, user }: any) => {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState(
    channel?.subscriberCount || 0
  );
  const [isSubscribing, setIsSubscribing] = useState(false);

  const channelName =
    channel?.channelname || channel?.name || "Channel";

  const isOwner = Boolean(
    user?._id &&
    channel?._id &&
    String(user._id) === String(channel._id)
  );

  // Fetch the logged-in user's subscription status
  useEffect(() => {
    setSubscriberCount(channel?.subscriberCount || 0);

    console.log("Subscription debug:", {
      userId: user?._id,
      channelId: channel?._id,
      isOwner,
      userAvailable: Boolean(user),
    });

    if (!user || isOwner || !channel?._id) {
      console.log("Subscription status request skipped:", {
        noUser: !user,
        isOwner,
        noChannelId: !channel?._id,
      });

      setIsSubscribed(false);
      return;
    }

    let isActive = true;

    const fetchSubscriptionStatus = async () => {
      try {
        console.log("Fetching subscription status...");

        const response = await axiosInstance.get(
          `/user/channel/${channel._id}/subscription-status`
        );

        console.log("Subscription status response:", response.data);

        if (isActive) {
          setIsSubscribed(response.data?.isSubscribed || false);

          if (typeof response.data?.subscriberCount === "number") {
            setSubscriberCount(response.data.subscriberCount);
          }
        }
      } catch (error: any) {
        console.error(
          "Unable to fetch subscription status:",
          error.response?.status,
          error.response?.data || error.message
        );
      }
    };

    fetchSubscriptionStatus();

    return () => {
      isActive = false;
    };
  }, [channel?._id, channel?.subscriberCount, user?._id, isOwner]);

  // Subscribe or unsubscribe
  const handleSubscription = async () => {
    if (!user || isSubscribing || isOwner) return;

    try {
      setIsSubscribing(true);

      const response = await axiosInstance.post(
        `/user/channel/${channel._id}/subscribe`
      );

      setIsSubscribed(response.data?.subscribed || false);

      if (typeof response.data?.subscriberCount === "number") {
        setSubscriberCount(response.data.subscriberCount);
      }
    } catch (error: any) {
      console.error("Channel subscription error:", error);

      alert(
        error.response?.data?.message ||
          "Unable to update subscription. Please try again."
      );
    } finally {
      setIsSubscribing(false);
    }
  };

  return (
    <div className="w-full">
      {/* Banner */}
      <div className="relative h-32 md:h-48 lg:h-64 bg-gradient-to-r from-blue-400 to-purple-500 overflow-hidden"></div>

      {/* Channel Info */}
      <div className="px-4 py-6">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <Avatar className="w-20 h-20 md:w-32 md:h-32">
            <AvatarFallback className="text-2xl">
              {channelName[0]?.toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-2">
            <h1 className="text-2xl md:text-4xl font-bold text-foreground">
              {channelName}
            </h1>

            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span>
                @{channelName.toLowerCase().replace(/\s+/g, "")}
              </span>

              <span>
                {subscriberCount}{" "}
                {subscriberCount === 1 ? "subscriber" : "subscribers"}
              </span>
            </div>

            {channel?.description && (
              <p className="text-sm text-muted-foreground max-w-2xl">
                {channel.description}
              </p>
            )}
          </div>

          {user && !isOwner && (
            <div className="flex gap-2">
              <Button
                onClick={handleSubscription}
                disabled={isSubscribing}
                variant={isSubscribed ? "outline" : "default"}
                className={
                  isSubscribed
                    ? "bg-muted text-foreground"
                    : "bg-red-600 hover:bg-red-700 text-white"
                }
              >
                {isSubscribing
                  ? "Please wait..."
                  : isSubscribed
                  ? "Subscribed"
                  : "Subscribe"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChannelHeader;
