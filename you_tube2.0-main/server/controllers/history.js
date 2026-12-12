
import mongoose from "mongoose";
import video from "../Modals/video.js";
import history from "../Modals/history.js";

// Add or update a user's watch history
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

    // Find an existing history entry for this user and video
    const existingHistory = await history
      .findOne({ viewer: userId, videoid: videoId })
      .sort({ updatedAt: -1 });

    if (existingHistory) {
      // Update the latest watched time
      await history.findByIdAndUpdate(existingHistory._id, {
        likedon: new Date(),
      });

      // Remove any older duplicate entries
      await history.deleteMany({
        viewer: userId,
        videoid: videoId,
        _id: { $ne: existingHistory._id },
      });
    } else {
      // Create a new entry only if this video was never watched
      await history.create({
        viewer: userId,
        videoid: videoId,
      });
    }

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

// Update video view count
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

// Get user's watch history
export const getallhistoryVideo = async (req, res) => {
  const userId = req.authUser._id;

  try {
    const historyVideos = await history
      .find({ viewer: userId })
      .sort({ updatedAt: -1 })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();

    // Remove entries for videos that no longer exist
    const deletedHistoryIds = historyVideos
      .filter((item) => !item.videoid)
      .map((item) => item._id);

    if (deletedHistoryIds.length > 0) {
      await history.deleteMany({
        _id: { $in: deletedHistoryIds },
        viewer: userId,
      });
    }

    const validHistory = historyVideos.filter(
      (item) => item.videoid && item.videoid._id
    );

    return res.status(200).json(validHistory);
  } catch (error) {
    console.error("Get history error:", error);

    return res.status(500).json({
      message: "Something went wrong.",
    });
  }
};
