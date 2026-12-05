
import mongoose from "mongoose";

const commentModerationHistorySchema = new mongoose.Schema(
  {
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      required: true,
    },

    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    action: {
      type: String,
      enum: ["Approved", "Hidden", "Rejected"],
      required: true,
    },

    previousStatus: {
      type: String,
      enum: ["Approved", "Pending", "Hidden", "Rejected"],
      required: true,
    },

    newStatus: {
      type: String,
      enum: ["Approved", "Pending", "Hidden", "Rejected"],
      required: true,
    },

    moderatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const commentModerationHistory =
  mongoose.models.commentModerationHistory ||
  mongoose.model(
    "commentModerationHistory",
    commentModerationHistorySchema
  );

export default commentModerationHistory;
