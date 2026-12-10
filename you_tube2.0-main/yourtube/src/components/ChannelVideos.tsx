
import VideoCard from "./videocard";

interface ChannelVideosProps {
  videos: any[];
  isOwner?: boolean;
  onDelete?: (videoId: string) => void;
  deletingVideoId?: string | null;
}

export default function ChannelVideos({
  videos,
  isOwner = false,
  onDelete,
  deletingVideoId = null,
}: ChannelVideosProps) {
  if (videos.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">No videos uploaded yet.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-xl font-semibold mb-4">Videos</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {videos.map((video) => (
          <VideoCard
            key={video._id}
            video={video}
            isOwner={isOwner}
            onDelete={onDelete}
            isDeleting={deletingVideoId === video._id}
          />
        ))}
      </div>
    </div>
  );
}
