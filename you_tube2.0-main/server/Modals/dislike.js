
import mongoose from "mongoose";

const dislikeSchema = mongoose.Schema(
  {
    viewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
    },
  },
  { timestamps: true }
);

dislikeSchema.index({ viewer: 1, videoid: 1 }, { unique: true });

export default mongoose.model("dislike", dislikeSchema);
