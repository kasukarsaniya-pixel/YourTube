
import mongoose from "mongoose";
import video from "../Modals/video.js";
import like from "../Modals/like.js";

export const handlelike = async (req, res) => {
  const userId = req.authUser._id;
  const { videoId } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({ message: "Invalid video ID." });
    }

    const existingVideo = await video.findById(videoId);

    if (!existingVideo) {
      return res.status(404).json({ message: "Video not found." });
    }

    const existingLike = await like.findOne({
      viewer: userId,
      videoid: videoId,
    });

    if (existingLike) {
      await like.findByIdAndDelete(existingLike._id);
      await video.findByIdAndUpdate(videoId, {
        $inc: { Like: -1 },
      });

      return res.status(200).json({ liked: false });
    }

    await like.create({
      viewer: userId,
      videoid: videoId,
    });

    await video.findByIdAndUpdate(videoId, {
      $inc: { Like: 1 },
    });

    return res.status(200).json({ liked: true });
  } catch (error) {
    console.error("Like error:", error);
    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};

export const getallLikedVideo = async (req, res) => {
  const userId = req.authUser._id;

  try {
    const likedVideos = await like
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();

    return res.status(200).json(likedVideos);
  } catch (error) {
    console.error("Get liked videos error:", error);
    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};
