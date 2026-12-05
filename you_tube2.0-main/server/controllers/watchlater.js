
import watchlater from "../Modals/watchlater.js";
import mongoose from "mongoose";

export const handlewatchlater = async (req, res) => {
  const userId = req.authUser._id;
  const { videoId } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({ message: "Invalid video ID." });
    }

    const existingWatchlater = await watchlater.findOne({
      viewer: userId,
      videoid: videoId,
    });

    if (existingWatchlater) {
      await watchlater.findByIdAndDelete(existingWatchlater._id);
      return res.status(200).json({ watchlater: false });
    }

    await watchlater.create({
      viewer: userId,
      videoid: videoId,
    });

    return res.status(200).json({ watchlater: true });
  } catch (error) {
    console.error("Watch Later error:", error);
    return res.status(500).json({ message: "Something went wrong." });
  }
};

export const getallwatchlater = async (req, res) => {
  const userId = req.authUser._id;

  try {
    const watchlaterVideos = await watchlater
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();

    return res.status(200).json(watchlaterVideos);
  } catch (error) {
    console.error("Watch Later retrieval error:", error);
    return res.status(500).json({ message: "Something went wrong." });
  }
};
