
import mongoose from "mongoose";
import video from "../Modals/video.js";
import history from "../Modals/history.js";

export const handlehistory = async (req, res) => {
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

    await history.create({
      viewer: userId,
      videoid: videoId,
    });

    await video.findByIdAndUpdate(videoId, {
      $inc: { views: 1 },
    });

    return res.status(200).json({ history: true });
  } catch (error) {
    console.error("History error:", error);
    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};

export const handleview = async (req, res) => {
  const { videoId } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({ message: "Invalid video ID." });
    }

    const updatedVideo = await video.findByIdAndUpdate(
      videoId,
      { $inc: { views: 1 } },
      { new: true }
    );

    if (!updatedVideo) {
      return res.status(404).json({ message: "Video not found." });
    }

    return res.status(200).json({ views: updatedVideo.views });
  } catch (error) {
    console.error("View update error:", error);
    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};

export const getallhistoryVideo = async (req, res) => {
  const userId = req.authUser._id;

  try {
    const historyVideos = await history
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();

    return res.status(200).json(historyVideos);
  } catch (error) {
    console.error("Get history error:", error);
    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};
