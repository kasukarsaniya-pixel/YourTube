
import Link from "next/link";
import VideoUploader from "@/components/VideoUploader";
import { useUser } from "@/lib/AuthContext";

export default function UploadPage() {
  const { user } = useUser();

  if (!user) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-background text-foreground">
        <h1 className="text-2xl font-bold mb-3">
          Sign in to upload
        </h1>
        <p className="text-muted-foreground mb-5">
          Please sign in to your YourTube account before uploading videos.
        </p>
        <Link
          href="/"
          className="bg-red-600 text-white px-6 py-3 rounded-full"
        >
          Go to Home
        </Link>
      </main>
    );
  }

  if (!user.channelname) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-background text-foreground">
        <h1 className="text-2xl font-bold mb-3">
          Create your channel first
        </h1>
        <p className="text-muted-foreground mb-5">
          You need a YourTube channel before uploading videos.
        </p>
        <Link
          href="/"
          className="bg-red-600 text-white px-6 py-3 rounded-full"
        >
          Go to Home and Create Channel
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-2 text-foreground">
          Create and upload
        </h1>

        <p className="text-muted-foreground mb-8">
          Share your videos with the YourTube community.
        </p>

        <VideoUploader
          channelId={user._id}
          channelName={user.channelname}
        />
      </div>
    </main>
  );
}
