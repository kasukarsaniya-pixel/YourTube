
import mongoose from "mongoose";

const commentschema = mongoose.Schema(
  {
    userid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
    },

    commentbody: {
      type: String,
      required: true,
      maxlength: 2000,
    },

    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
      },
    ],

    sourceLanguage: {
      type: String,
      enum: ["en", "hi", "mr", null],
      default: null,
    },

    usercommented: {
      type: String,
    },

    commentedon: {
      type: Date,
      default: Date.now,
    },

    isEdited: {
      type: Boolean,
      default: false,
    },

    editedAt: {
      type: Date,
      default: null,
    },

    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
      },
    ],

    dislikes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
      },
    ],

    parentComment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      default: null,
    },

    isReported: {
      type: Boolean,
      default: false,
    },

    reportCount: {
      type: Number,
      default: 0,
    },

    reports: [
      {
        reportedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "user",
        },

        reason: {
          type: String,
          enum: [
            "Spam",
            "Harassment",
            "Offensive content",
            "Other",
          ],
        },

        reportedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    moderationStatus: {
      type: String,
      enum: ["Approved", "Pending", "Hidden", "Rejected"],
      default: "Approved",
    },
  },
  { timestamps: true }
);

export default mongoose.model("comment", commentschema);
