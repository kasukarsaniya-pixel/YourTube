
import mongoose from "mongoose";

const commentHistorySchema = new mongoose.Schema(
  {
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      required: true,
      index: true,
    },

    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    previousText: {
      type: String,
      required: true,
      maxlength: 2000,
    },

    newText: {
      type: String,
      required: true,
      maxlength: 2000,
    },

    editedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const commentHistory = mongoose.model(
  "commentHistory",
  commentHistorySchema
);

export default commentHistory;
