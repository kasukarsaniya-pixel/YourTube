
import mongoose from "mongoose";

const downloadSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: "user",
  },

  videoId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: "videofiles",
  },

  downloadedAt: {
    type: Date,
    default: Date.now,
  },

  status: {
    type: String,
    enum: ["Pending", "Completed", "Failed"],
    default: "Completed",
  },

  completedAt: {
    type: Date,
    default: null,
  },

  failureReason: {
    type: String,
    default: null,
  },
});

// Prevent duplicate records for the same user and video
downloadSchema.index(
  { userId: 1, videoId: 1 },
  { unique: true }
);

export default mongoose.model("download", downloadSchema);
