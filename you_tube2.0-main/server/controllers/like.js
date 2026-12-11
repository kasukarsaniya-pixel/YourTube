
import mongoose from "mongoose";
import video from "../Modals/video.js";
import like from "../Modals/like.js";
import dislike from "../Modals/dislike.js";

// LIKE a video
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

    // Clicking Like again removes the Like
    if (existingLike) {
      await like.findByIdAndDelete(existingLike._id);

      await video.findByIdAndUpdate(videoId, {
        $inc: { Like: -1 },
      });

      return res.status(200).json({
        liked: false,
        disliked: false,
        message: "Like removed.",
      });
    }

    // Remove previous Dislike, if any
    const existingDislike = await dislike.findOne({
      viewer: userId,
      videoid: videoId,
    });

    if (existingDislike) {
      await dislike.findByIdAndDelete(existingDislike._id);

      await video.findByIdAndUpdate(videoId, {
        $inc: { Dislike: -1 },
      });
    }

    // Add Like
    await like.create({
      viewer: userId,
      videoid: videoId,
    });

    await video.findByIdAndUpdate(videoId, {
      $inc: { Like: 1 },
    });

    return res.status(200).json({
      liked: true,
      disliked: false,
      message: "Video liked.",
    });
  } catch (error) {
    console.error("Like error:", error);

    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};

// DISLIKE a video
export const handledislike = async (req, res) => {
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

    const existingDislike = await dislike.findOne({
      viewer: userId,
      videoid: videoId,
    });

    // Clicking Dislike again removes the Dislike
    if (existingDislike) {
      await dislike.findByIdAndDelete(existingDislike._id);

      await video.findByIdAndUpdate(videoId, {
        $inc: { Dislike: -1 },
      });

      return res.status(200).json({
        liked: false,
        disliked: false,
        message: "Dislike removed.",
      });
    }

    // Remove previous Like, if any
    const existingLike = await like.findOne({
      viewer: userId,
      videoid: videoId,
    });

    if (existingLike) {
      await like.findByIdAndDelete(existingLike._id);

      await video.findByIdAndUpdate(videoId, {
        $inc: { Like: -1 },
      });
    }

    // Add Dislike
    await dislike.create({
      viewer: userId,
      videoid: videoId,
    });

    await video.findByIdAndUpdate(videoId, {
      $inc: { Dislike: 1 },
    });

    return res.status(200).json({
      liked: false,
      disliked: true,
      message: "Video disliked.",
    });
  } catch (error) {
    console.error("Dislike error:", error);

    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};

// GET all videos liked by the user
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

// GET all videos disliked by the user
export const getallDislikedVideo = async (req, res) => {
  const userId = req.authUser._id;

  try {
    const dislikedVideos = await dislike
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();

    return res.status(200).json(dislikedVideos);
  } catch (error) {
    console.error("Get disliked videos error:", error);

    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};
