
import "dotenv/config";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";

ffmpeg.setFfmpegPath(ffmpegPath);

const uploadDir = path.join(process.cwd(), "uploads");
const thumbnailDir = path.join(uploadDir, "thumbnails");

if (!fs.existsSync(thumbnailDir)) {
  fs.mkdirSync(thumbnailDir, { recursive: true });
}

async function generateThumbnails() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");

    const collection = mongoose.connection.collection("videofiles");
    const videos = await collection.find({}).toArray();

    for (const video of videos) {
      const storedPath = video.filepath.replace(/\\/g, "/");
      const videoName = path.basename(storedPath);
      const videoPath = path.join(uploadDir, videoName);

      if (!fs.existsSync(videoPath)) {
        console.log("Video file not found:", videoName);
        continue;
      }

      const thumbnailName = `${path.parse(videoName).name}.jpg`;
      const thumbnailPath = path.join(thumbnailDir, thumbnailName);
      const thumbnailUrl = `uploads/thumbnails/${thumbnailName}`;

      if (video.thumbnail && fs.existsSync(
        path.join(process.cwd(), video.thumbnail.replace(/\//g, path.sep))
      )) {
        console.log("Thumbnail already exists:", thumbnailName);
        continue;
      }

      await new Promise((resolve, reject) => {
        ffmpeg(videoPath)
          .screenshots({
            timestamps: ["1"],
            filename: thumbnailName,
            folder: thumbnailDir,
            size: "640x360",
          })
          .on("end", resolve)
          .on("error", reject);
      });

      await collection.updateOne(
        { _id: video._id },
        { $set: { thumbnail: thumbnailUrl } }
      );

      console.log("Thumbnail generated:", thumbnailName);
    }

    console.log("Thumbnail generation completed!");
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await mongoose.disconnect();
  }
}

generateThumbnails();
