import Link from "next/link";
import { formatDistanceToNow } from "date-fns";

interface RelatedVideosProps {
  videos: Array<{
    _id: string;
    videotitle: string;
    videochanel: string;
    views: number;
    createdAt: string;
    thumbnail?: string;
  }>;
}

export default function RelatedVideos({ videos }: RelatedVideosProps) {
  if (!videos || videos.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        No related videos available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="font-semibold text-foreground">Related videos</h2>

      {videos.map((video) => {
        const thumbnailPath = video.thumbnail
          ?.replace(/\\/g, "/")
          .replace(/^\/+/, "");

        const thumbnailUrl = thumbnailPath
          ? `http://localhost:5000/${thumbnailPath}`
          : "/placeholder.svg";

        return (
          <Link
            key={video._id}
            href={`/watch/${video._id}`}
            className="group flex gap-3 rounded-lg border border-transparent p-2 transition-colors hover:border-border hover:bg-card"
          >
            <div className="relative w-40 flex-shrink-0 aspect-video overflow-hidden rounded bg-muted">
              <img
                src={thumbnailUrl}
                alt={video.videotitle}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-2 text-sm font-medium text-foreground group-hover:text-primary">
                {video.videotitle}
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                {video.videochanel}
              </p>

              <p className="text-xs text-muted-foreground">
                {(video.views || 0).toLocaleString()} views •{" "}
                {video.createdAt
                  ? `${formatDistanceToNow(new Date(video.createdAt))} ago`
                  : "Recently"}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}