
import { useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "../lib/AuthContext";
import axiosInstance from "../lib/axiosinstance";

interface Download {
  _id: string;
  downloadedAt: string;
  status: "Pending" | "Completed" | "Failed";
  completedAt?: string | null;
  failureReason?: string | null;
  videoId: {
    _id: string;
    videotitle: string;
    filename: string;
    filesize: number;
  } | null;
}

interface Subscription {
  plan: string;
  status: string;
}

interface DownloadUsage {
  plan: string;
  dailyLimit: number;
  used: number;
  remaining: number;
  resetTime: string;
}

export default function Downloads() {
  const { user } = useUser();

  const [downloads, setDownloads] = useState<Download[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<DownloadUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      if (!user?._id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const historyResponse = await axiosInstance.get(
          `/video/download/history/${user._id}`
        );

        setDownloads(historyResponse.data.downloads || []);
      } catch (err) {
        console.error("Download history error:", err);
        setError("Unable to load your download history. Please try again.");
      }

      try {
        const usageResponse = await axiosInstance.get(
          `/video/download/usage/${user._id}`
        );

        setUsage(usageResponse.data);

        setSubscription({
          plan: usageResponse.data.plan || "Free",
          status: "Active",
        });
      } catch (err) {
        console.error("Download usage error:", err);
      }

      setLoading(false);
    };

    fetchData();
  }, [user?._id]);

  const downloadLimits: Record<string, number> = {
    Free: 1,
    Bronze: 5,
    Silver: 10,
    Gold: 20,
  };

  const dailyLimit =
    usage?.dailyLimit ||
    downloadLimits[subscription?.plan || "Free"] ||
    1;

  const used = usage?.used ?? 0;
  const remaining = usage?.remaining ?? dailyLimit;

  const progress =
    dailyLimit > 0 ? Math.min((used / dailyLimit) * 100, 100) : 0;

  const formatDate = (date?: string | null) => {
    if (!date) return "Not available";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const formatSize = (bytes: number) => {
    if (!bytes) return "Unknown size";
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getStatusStyle = (status: Download["status"]) => {
    switch (status) {
      case "Completed":
        return "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
      case "Pending":
        return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300";
      case "Failed":
        return "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
      default:
        return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  if (!user) {
    return (
      <main className="min-h-screen bg-gray-50 p-6 text-gray-900 dark:bg-gray-950 dark:text-white">
        <h1 className="text-2xl font-bold">My Downloads</h1>
        <p className="mt-3 text-gray-600 dark:text-gray-400">
          Please log in to view your downloads.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-gray-50 px-4 py-8 text-gray-900 dark:bg-gray-950 dark:text-white md:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            My Downloads
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            View your downloaded videos and subscription details.
          </p>
        </div>

        {loading ? (
          <div className="rounded-xl bg-white p-8 text-center text-gray-800 shadow-sm dark:bg-gray-900 dark:text-gray-200">
            Loading your downloads...
          </div>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center text-red-600 shadow-sm dark:bg-gray-900 dark:text-red-400">
            {error}
          </div>
        ) : (
          <>
            {/* Subscription Details */}
            <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Subscription Details
              </h2>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Current Plan
                  </p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">
                    {usage?.plan || subscription?.plan || "Free"}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Daily Download Limit
                  </p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">
                    {dailyLimit} videos
                  </p>
                </div>

                <Link
                  href="/subscription"
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                >
                  Upgrade Plan
                </Link>
              </div>
            </div>

            {/* Daily Download Usage */}
            <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Daily Download Usage
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Downloads Used
                  </p>
                  <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {used}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Remaining
                  </p>
                  <p className="mt-1 text-2xl font-bold text-green-600 dark:text-green-400">
                    {remaining}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Daily Limit
                  </p>
                  <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                    {dailyLimit}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-gray-700 dark:text-gray-300">
                    Daily quota used
                  </span>
                  <span className="text-gray-500 dark:text-gray-400">
                    {Math.round(progress)}%
                  </span>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <div
                    className="h-full rounded-full bg-red-600 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
                  Your download limit resets at{" "}
                  {usage?.resetTime || "12:00 AM IST"}.
                </p>
              </div>

              {remaining === 0 && (
                <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
                  You have reached your daily download limit. Upgrade your
                  subscription or wait until the next daily reset.
                </p>
              )}
            </div>

            {/* Download History */}
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                Download History
              </h2>

              <span className="text-sm text-gray-500 dark:text-gray-400">
                {downloads.length} records
              </span>
            </div>

            {downloads.length === 0 ? (
              <div className="rounded-xl bg-white p-8 text-center shadow-sm dark:bg-gray-900">
                <h3 className="font-semibold text-gray-800 dark:text-white">
                  No downloads yet
                </h3>

                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  Download a video to see it here.
                </p>

                <Link
                  href="/"
                  className="mt-4 inline-block text-red-600 hover:underline dark:text-red-400"
                >
                  Explore videos
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {downloads.map((item) => (
                  <div
                    key={item._id}
                    className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <h3 className="font-semibold text-gray-900 dark:text-white">
                        {item.videoId?.videotitle || "Video unavailable"}
                      </h3>

                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {item.videoId
                          ? formatSize(item.videoId.filesize)
                          : "Video details unavailable"}
                      </p>

                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        Download started: {formatDate(item.downloadedAt)}
                      </p>

                      {item.status === "Completed" && item.completedAt && (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Completed: {formatDate(item.completedAt)}
                        </p>
                      )}

                      {item.status === "Failed" && (
                        <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                          Reason: {item.failureReason || "Download failed"}
                        </p>
                      )}

                      <div className="mt-3">
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                            item.status
                          )}`}
                        >
                          {item.status || "Unknown"}
                        </span>
                      </div>
                    </div>

                    {item.videoId && (
                      <Link
                        href={`/watch/${item.videoId._id}`}
                        className="rounded-lg border border-gray-300 px-4 py-2 text-center text-sm font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
                      >
                        Watch Video
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
