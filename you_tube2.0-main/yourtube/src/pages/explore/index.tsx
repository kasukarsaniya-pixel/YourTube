
import Videogrid from "@/components/Videogrid";

export default function Explore() {
  return (
    <main className="flex-1 p-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">
          Explore
        </h1>

        <p className="text-muted-foreground mt-2">
          Discover videos uploaded to YourTube.
        </p>
      </div>

      <Videogrid selectedCategory="All" />
    </main>
  );
}
