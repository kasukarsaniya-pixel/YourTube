
import { franc } from "franc";
import commentModerationHistory from "../Modals/commentModerationHistory.js";
import commentHistory from "../Modals/commentHistory.js";
import comment from "../Modals/comment.js";
import video from "../Modals/video.js";
import mongoose from "mongoose";
import { verifyTurnstileToken } from "../utils/turnstile.js";

const EDIT_TIME_LIMIT = 15 * 60 * 1000;
const DELETED_COMMENT_TEXT = "This comment was deleted.";

const REPORT_REASONS = [
  "Spam",
  "Harassment",
  "Offensive content",
  "Other",
];

const CAPTCHA_THRESHOLD = 2;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

const suspiciousCommentAttempts = new Map();

const getAttemptKey = (userId, ip) => `${userId}:${ip}`;

const getSuspiciousAttemptCount = (key) => {
  const entry = suspiciousCommentAttempts.get(key);

  if (
    !entry ||
    Date.now() - entry.startedAt > ATTEMPT_WINDOW_MS
  ) {
    suspiciousCommentAttempts.delete(key);
    return 0;
  }

  return entry.count;
};

const recordSuspiciousAttempt = (key) => {
  const now = Date.now();
  let entry = suspiciousCommentAttempts.get(key);

  if (
    !entry ||
    now - entry.startedAt > ATTEMPT_WINDOW_MS
  ) {
    entry = {
      count: 0,
      startedAt: now,
    };
  }

  entry.count += 1;
  suspiciousCommentAttempts.set(key, entry);

  return entry.count;
};

const resetSuspiciousAttempts = (key) => {
  suspiciousCommentAttempts.delete(key);
};

const BLOCKED_WORDS = [
  "badword1",
  "badword2",
  "fuck",
  "shit",
  "asshole",
];

const isDeletedComment = (item) =>
  item?.commentbody === DELETED_COMMENT_TEXT;

const containsBlockedWord = (text) => {
  const normalized = text.toLowerCase();

  return BLOCKED_WORDS.some((word) => {
    const escaped = word.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    return new RegExp(`\\b${escaped}\\b`, "i").test(normalized);
  });
};

const hasExcessiveRepeatedCharacters = (text) =>
  /(.)\1{7,}/u.test(text);

const hasExcessiveRepeatedEmoji = (text) => {
  const emojiMatches =
    text.match(/\p{Extended_Pictographic}/gu) || [];

  if (emojiMatches.length > 15) {
    return true;
  }

  const counts = new Map();

  for (const emoji of emojiMatches) {
    counts.set(emoji, (counts.get(emoji) || 0) + 1);

    if (counts.get(emoji) > 8) {
      return true;
    }
  }

  return false;
};

const extractLinks = (text) =>
  text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];

const containsMaliciousLink = (text) => {
  const suspiciousSchemes =
    /\b(?:javascript|data|vbscript|file):/i;

  if (suspiciousSchemes.test(text)) {
    return true;
  }

  const links = extractLinks(text);

  if (links.length > 3) {
    return true;
  }

  for (const link of links) {
    try {
      const normalizedLink = link.startsWith("www.")
        ? `https://${link}`
        : link;

      const url = new URL(normalizedLink);

      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname.includes(".") ||
        url.hostname.startsWith(".") ||
        url.hostname.endsWith(".")
      ) {
        return true;
      }
    } catch {
      return true;
    }
  }

  return false;
};

// Detect comment language.
const detectCommentLanguage = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    return null;
  }

  const cleanText = text.trim();

  const devanagariMatches =
    cleanText.match(/[\u0900-\u097F]/g) || [];

  const latinMatches =
    cleanText.match(/[a-zA-Z]/g) || [];

  if (devanagariMatches.length > 0) {
    try {
      const detected = franc(cleanText, {
        minLength: 10,
      });

      if (detected === "hin") return "hi";
      if (detected === "mar") return "mr";
    } catch {
      // Use fallback below.
    }

    const marathiWords = [
      "आहे", "आहेत", "माझे", "माझा", "माझी",
      "तुम्ही", "आम्ही", "काय", "नाही", "मला",
      "तुला", "करतो", "करते", "केले", "झाले",
      "म्हणजे", "पण", "आणि", "मुंबई"
    ];

    const hindiWords = [
      "है", "हैं", "मेरा", "मेरी", "मेरे",
      "आप", "हम", "क्या", "नहीं", "मुझे",
      "तुम", "आपका", "करता", "करती", "किया",
      "और", "लेकिन", "क्यों", "यह", "वह"
    ];

    const normalized = cleanText
      .replace(/[।,!?;:]/g, " ")
      .split(/\s+/);

    const marathiCount = normalized.filter(
      (word) => marathiWords.includes(word)
    ).length;

    const hindiCount = normalized.filter(
      (word) => hindiWords.includes(word)
    ).length;

    if (marathiCount > hindiCount) return "mr";
    if (hindiCount > marathiCount) return "hi";

    return null;
  }

  if (latinMatches.length > 0) {
    try {
      const detected = franc(cleanText, {
        minLength: 10,
      });

      if (detected === "eng") return "en";
    } catch {
      // Use fallback below.
    }

    return "en";
  }

  return null;
};

// Validate comment text.
const validateCommentText = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    return "Comment cannot be empty.";
  }

  const cleanText = text.trim();

  if (cleanText.length > 2000) {
    return "Comment cannot exceed 2000 characters.";
  }

  if (containsBlockedWord(cleanText)) {
    return "Your comment contains inappropriate language.";
  }

  if (hasExcessiveRepeatedCharacters(cleanText)) {
    return "Please avoid excessive repeated characters.";
  }

  if (hasExcessiveRepeatedEmoji(cleanText)) {
    return "Please avoid excessive repeated emojis.";
  }

  if (containsMaliciousLink(cleanText)) {
    return "Your comment contains an invalid or excessive link.";
  }

  return null;
};

// Validate selected mention IDs.
// The frontend sends IDs from the mention suggestion list.
const validateMentions = async (mentions, currentUserId) => {
  if (mentions === undefined || mentions === null) {
    return [];
  }

  if (!Array.isArray(mentions)) {
    throw new Error("Mentions must be an array.");
  }

  if (mentions.length > 20) {
    throw new Error("You can mention up to 20 users in one comment.");
  }

  const uniqueIds = [...new Set(mentions.map(String))];

  for (const id of uniqueIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("One or more mentioned user IDs are invalid.");
    }
  }

  // The application registers its user model as "user".
  const User = mongoose.model("user");

  const validUsers = await User.find({
    _id: {
      $in: uniqueIds,
      $ne: currentUserId,
    },
  }).select("_id");

  if (validUsers.length !== uniqueIds.length) {
    throw new Error("One or more mentioned users could not be found.");
  }

  return validUsers.map((item) => item._id);
};

// ==========================================
// 1. POST COMMENT OR REPLY
// ==========================================

export const postcomment = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const {
      videoid,
      commentbody,
      parentComment,
      captchaToken,
      mentions,
    } = req.body;

    const clientIp = req.ip || "unknown";

    const attemptKey = getAttemptKey(userId, clientIp);

    const attemptCount =
      getSuspiciousAttemptCount(attemptKey);

    let captchaVerified = false;

    if (
      attemptCount >= CAPTCHA_THRESHOLD &&
      !captchaToken
    ) {
      return res.status(428).json({
        captchaRequired: true,
        message: "Please complete CAPTCHA to continue.",
      });
    }

    if (captchaToken) {
      const captchaValid = await verifyTurnstileToken(
        captchaToken,
        clientIp
      );

      if (!captchaValid) {
        return res.status(400).json({
          captchaRequired: true,
          message: "CAPTCHA verification failed. Please try again.",
        });
      }

      captchaVerified = true;
    }

    if (!mongoose.Types.ObjectId.isValid(videoid)) {
      return res.status(400).json({
        message: "Invalid video ID.",
      });
    }

    const validationError =
      validateCommentText(commentbody);

    if (validationError) {
      recordSuspiciousAttempt(attemptKey);

      return res.status(400).json({
        message: validationError,
      });
    }

    const existingVideo = await video.findById(videoid);

    if (!existingVideo) {
      return res.status(404).json({
        message: "Video not found.",
      });
    }

    let parent = null;

    if (parentComment) {
      if (!mongoose.Types.ObjectId.isValid(parentComment)) {
        return res.status(400).json({
          message: "Invalid parent comment ID.",
        });
      }

      parent = await comment.findById(parentComment);

      if (
        !parent ||
        parent.videoid.toString() !== videoid.toString()
      ) {
        return res.status(404).json({
          message: "Parent comment not found.",
        });
      }

      if (isDeletedComment(parent)) {
        return res.status(400).json({
          message: "You cannot reply to a deleted comment.",
        });
      }

      if (
        ["Hidden", "Rejected"].includes(parent.moderationStatus)
      ) {
        return res.status(400).json({
          message: "You cannot reply to this comment.",
        });
      }
    }

    const cleanText = commentbody.trim();

    // Validate selected mention IDs.
    let validatedMentions;

    try {
      validatedMentions = await validateMentions(
        mentions,
        userId
      );
    } catch (mentionError) {
      return res.status(400).json({
        message: mentionError.message,
      });
    }

    const duplicate = await comment.findOne({
      userid: userId,
      videoid,
      parentComment: parent ? parent._id : null,
      commentbody: cleanText,
      createdAt: {
        $gte: new Date(Date.now() - 60 * 60 * 1000),
      },
    });

    if (duplicate) {
      recordSuspiciousAttempt(attemptKey);

      return res.status(409).json({
        captchaRequired: false,
        message: "You have already posted this comment recently.",
      });
    }

    const sourceLanguage =
      detectCommentLanguage(cleanText);

    const newComment = await comment.create({
      userid: userId,
      videoid,
      parentComment: parent ? parent._id : null,
      commentbody: cleanText,
      sourceLanguage,
      usercommented:
        req.authUser.channelname ||
        req.authUser.name ||
        "User",
      mentions: validatedMentions,
    });

    if (captchaVerified || attemptCount > 0) {
      resetSuspiciousAttempts(attemptKey);
    }

    return res.status(201).json({
      comment: true,
      result: newComment,
    });

  } catch (error) {
    console.error("Post comment error:", error);

    return res.status(500).json({
      message: "Unable to post comment.",
    });
  }
};

// ==========================================
// 2. GET ALL COMMENTS WITH SORTING
// ==========================================

export const getallcomment = async (req, res) => {
  const { videoid } = req.params;
  const sortType = req.query.sort || "newest";

  try {
    if (!mongoose.Types.ObjectId.isValid(videoid)) {
      return res.status(400).json({
        message: "Invalid video ID.",
      });
    }

    const commentVideos = await comment
      .find({
        videoid,
        moderationStatus: "Approved",
      })
      .populate(
        "userid",
        "name channelname image location"
      )
      .populate("parentComment")
      .populate(
        "mentions",
        "name channelname image"
      )
      .exec();

    if (sortType === "oldest") {
      commentVideos.sort(
        (a, b) =>
          new Date(a.createdAt) - new Date(b.createdAt)
      );

    } else if (sortType === "mostLiked") {
      commentVideos.sort(
        (a, b) =>
          (b.likes?.length || 0) -
            (a.likes?.length || 0) ||
          new Date(b.createdAt) - new Date(a.createdAt)
      );

    } else if (sortType === "relevant") {
      const replyCounts = new Map();

      commentVideos.forEach((item) => {
        if (item.parentComment) {
          const parentId =
            item.parentComment._id.toString();

          replyCounts.set(
            parentId,
            (replyCounts.get(parentId) || 0) + 1
          );
        }
      });

      const now = Date.now();

      const relevanceScore = (item) => {
        const likes = item.likes?.length || 0;
        const dislikes = item.dislikes?.length || 0;

        const replies =
          replyCounts.get(item._id.toString()) || 0;

        const ageInDays =
          (now - new Date(item.createdAt).getTime()) /
          (1000 * 60 * 60 * 24);

        const recencyBonus =
          Math.max(0, 7 - ageInDays) / 7;

        return (
          likes * 2 +
          replies * 3 -
          dislikes +
          recencyBonus
        );
      };

      commentVideos.sort(
        (a, b) =>
          relevanceScore(b) -
            relevanceScore(a) ||
          new Date(b.createdAt) - new Date(a.createdAt)
      );

    } else {
      commentVideos.sort(
        (a, b) =>
          new Date(b.createdAt) - new Date(a.createdAt)
      );
    }

    return res.status(200).json(commentVideos);

  } catch (error) {
    console.error("Get comments error:", error);

    return res.status(500).json({
      message: "Unable to retrieve comments.",
    });
  }
};

// ==========================================
// 3. DELETE COMMENT (SOFT DELETE)
// ==========================================

export const deletecomment = async (req, res) => {
  const { id } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    const existingComment = await comment.findById(id);

    if (!existingComment) {
      return res.status(404).json({
        message: "Comment not found.",
      });
    }

    if (
      existingComment.userid.toString() !==
      req.authUser._id.toString()
    ) {
      return res.status(403).json({
        message: "You can only delete your own comments.",
      });
    }

    if (isDeletedComment(existingComment)) {
      return res.status(400).json({
        message: "This comment has already been deleted.",
      });
    }

    existingComment.commentbody = DELETED_COMMENT_TEXT;
    existingComment.isEdited = false;
    existingComment.editedAt = null;
    existingComment.likes = [];
    existingComment.dislikes = [];
    existingComment.mentions = [];

    await existingComment.save();

    return res.status(200).json({
      comment: true,
      message: "Comment deleted successfully.",
    });

  } catch (error) {
    console.error("Delete comment error:", error);

    return res.status(500).json({
      message: "Unable to delete comment.",
    });
  }
};

// ==========================================
// 4. EDIT COMMENT WITHIN 15 MINUTES
// ==========================================

export const editcomment = async (req, res) => {
  const { id } = req.params;
  const { commentbody } = req.body;

  let session;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    const validationError =
      validateCommentText(commentbody);

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    session = await mongoose.startSession();

    let updatedComment;

    await session.withTransaction(async () => {
      const existingComment = await comment
        .findById(id)
        .session(session);

      if (!existingComment) {
        const error = new Error("Comment not found.");
        error.statusCode = 404;
        throw error;
      }

      if (
        existingComment.userid.toString() !==
        req.authUser._id.toString()
      ) {
        const error = new Error(
          "You can only edit your own comments."
        );

        error.statusCode = 403;
        throw error;
      }

      if (isDeletedComment(existingComment)) {
        const error = new Error(
          "A deleted comment cannot be edited."
        );

        error.statusCode = 400;
        throw error;
      }

      const age =
        Date.now() - existingComment.createdAt.getTime();

      if (age > EDIT_TIME_LIMIT) {
        const error = new Error(
          "The 15-minute editing period has expired."
        );

        error.statusCode = 403;
        throw error;
      }

      const previousText = existingComment.commentbody;
      const newText = commentbody.trim();

      if (previousText === newText) {
        const error = new Error(
          "The new comment is the same as the previous comment."
        );

        error.statusCode = 400;
        throw error;
      }

      const editDate = new Date();

      await commentHistory.create(
        [
          {
            commentId: existingComment._id,
            editedBy: req.authUser._id,
            previousText,
            newText,
            editedAt: editDate,
          },
        ],
        { session }
      );

      existingComment.commentbody = newText;
      existingComment.sourceLanguage =
        detectCommentLanguage(newText);
      existingComment.isEdited = true;
      existingComment.editedAt = editDate;

      updatedComment =
        await existingComment.save({ session });
    });

    return res.status(200).json({
      message: "Comment updated successfully.",
      result: updatedComment,
    });

  } catch (error) {
    console.error("Edit comment error:", error);

    return res.status(error.statusCode || 500).json({
      message: error.message || "Unable to update comment.",
    });

  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// ==========================================
// 5. LIKE OR DISLIKE COMMENT
// ==========================================

export const reactToComment = async (req, res) => {
  const { id } = req.params;
  const { reaction } = req.body;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    if (!["like", "dislike"].includes(reaction)) {
      return res.status(400).json({
        message: "Reaction must be like or dislike.",
      });
    }

    const existingComment = await comment.findById(id);

    if (
      !existingComment ||
      existingComment.moderationStatus !== "Approved" ||
      isDeletedComment(existingComment)
    ) {
      return res.status(404).json({
        message: "Comment not found.",
      });
    }

    const userId = req.authUser._id.toString();

    const likes = existingComment.likes || [];
    const dislikes = existingComment.dislikes || [];

    const hasLiked = likes.some(
      (item) => item.toString() === userId
    );

    const hasDisliked = dislikes.some(
      (item) => item.toString() === userId
    );

    existingComment.likes = likes.filter(
      (item) => item.toString() !== userId
    );

    existingComment.dislikes = dislikes.filter(
      (item) => item.toString() !== userId
    );

    if (reaction === "like" && !hasLiked) {
      existingComment.likes.push(req.authUser._id);
    }

    if (reaction === "dislike" && !hasDisliked) {
      existingComment.dislikes.push(req.authUser._id);
    }

    await existingComment.save();

    return res.status(200).json({
      message: "Reaction updated.",
      likes: existingComment.likes.length,
      dislikes: existingComment.dislikes.length,
    });

  } catch (error) {
    console.error("Comment reaction error:", error);

    return res.status(500).json({
      message: "Unable to update reaction.",
    });
  }
};

// ==========================================
// 6. REPORT COMMENT
// ==========================================

export const reportComment = async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    if (!REPORT_REASONS.includes(reason)) {
      return res.status(400).json({
        message: "Please select a valid report reason.",
      });
    }

    const userId = req.authUser._id;

    const existingComment = await comment.findById(id);

    if (
      !existingComment ||
      isDeletedComment(existingComment) ||
      existingComment.moderationStatus === "Rejected" ||
      existingComment.moderationStatus === "Hidden"
    ) {
      return res.status(404).json({
        message: "Comment not found.",
      });
    }

    const updatedComment = await comment.findOneAndUpdate(
      {
        _id: id,
        "reports.reportedBy": {
          $ne: userId,
        },
      },
      {
        $push: {
          reports: {
            reportedBy: userId,
            reason,
            reportedAt: new Date(),
          },
        },

        $inc: {
          reportCount: 1,
        },

        $set: {
          isReported: true,
          moderationStatus: "Pending",
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedComment) {
      return res.status(409).json({
        message: "You have already reported this comment.",
      });
    }

    return res.status(200).json({
      message: "Comment reported for administrator review.",
      reportCount: updatedComment.reportCount,
      moderationStatus: updatedComment.moderationStatus,
    });

  } catch (error) {
    console.error("Report comment error:", error);

    return res.status(500).json({
      message: "Unable to report comment.",
    });
  }
};

// ==========================================
// 7. TRANSLATE COMMENT
// ==========================================


export const translateComment = async (req, res) => {
  try {
    const { text, sourceLanguage, targetLanguage } = req.body;

    const allowedLanguages = ["en", "hi", "mr"];

    if (
      typeof text !== "string" ||
      !text.trim() ||
      !allowedLanguages.includes(sourceLanguage) ||
      !allowedLanguages.includes(targetLanguage)
    ) {
      return res.status(400).json({
        message: "Please provide valid text and languages.",
      });
    }

    const cleanText = text.trim();

    if (sourceLanguage === targetLanguage) {
      return res.status(200).json({
        translatedText: cleanText,
      });
    }

    if (Buffer.byteLength(cleanText, "utf8") > 500) {
      return res.status(400).json({
        message: "Please translate a shorter comment (maximum 500 bytes).",
      });
    }

    const params = new URLSearchParams({
      q: cleanText,
      langpair: `${sourceLanguage}|${targetLanguage}`,
      mt: "1",
    });

    console.log("Comment translation requested:", {
      sourceLanguage,
      targetLanguage,
    });

    const response = await fetch(
      `https://api.mymemory.translated.net/get?${params.toString()}`,
      {
        signal: AbortSignal.timeout(15000),
      }
    );

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      console.error(
        "MyMemory returned invalid JSON. HTTP status:",
        response.status,
        "Response:",
        responseText.slice(0, 500)
      );

      return res.status(502).json({
        message: "Translation provider returned an invalid response.",
      });
    }

    if (!response.ok) {
      console.error("MyMemory HTTP error:", {
        status: response.status,
        statusText: response.statusText,
        details: data.responseDetails || data.error || "No details provided",
      });

      return res.status(502).json({
        message: "Translation service is temporarily unavailable.",
      });
    }

    let translatedText =
      data.responseData?.translatedText?.trim();

    if (!translatedText && Array.isArray(data.matches)) {
      const validMatch = data.matches.find(
        (match) =>
          typeof match.translation === "string" &&
          match.translation.trim() &&
          !match.translation.startsWith("MYMEMORY WARNING")
      );

      translatedText = validMatch?.translation?.trim();
    }

    if (
      Number(data.responseStatus) !== 200 ||
      !translatedText ||
      translatedText.startsWith("MYMEMORY WARNING")
    ) {
      console.error("MyMemory translation failure:", {
        responseStatus: data.responseStatus,
        responseDetails: data.responseDetails,
      });

      return res.status(502).json({
        message: "Could not translate this comment.",
      });
    }

    return res.status(200).json({
      translatedText,
    });
  } catch (error) {
    console.error("Comment translation error:", {
      message: error.message,
      name: error.name,
    });

    return res.status(502).json({
      message: "Translation failed. Please try again.",
    });
  }
};


// ==========================================
// 8. GET COMMENT EDIT HISTORY
// ==========================================

export const getCommentHistory = async (req, res) => {
  const { id } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    const existingComment = await comment.findById(id);

    if (!existingComment) {
      return res.status(404).json({
        message: "Comment not found.",
      });
    }

    if (
      existingComment.userid.toString() !==
      req.authUser._id.toString()
    ) {
      return res.status(403).json({
        message:
          "You can only view the history of your own comments.",
      });
    }

    const history = await commentHistory
      .find({ commentId: id })
      .populate("editedBy", "name channelname image")
      .sort({ editedAt: -1 });

    return res.status(200).json({
      count: history.length,
      history,
    });

  } catch (error) {
    console.error("Get comment history error:", error);

    return res.status(500).json({
      message: "Unable to retrieve comment history.",
    });
  }
};

// ==========================================
// 9. ADMIN MODERATE COMMENT
// ==========================================

export const moderateComment = async (req, res) => {
  const { id } = req.params;
  const { action } = req.body;

  let session;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    const allowedActions = [
      "Approved",
      "Hidden",
      "Rejected",
    ];

    if (!allowedActions.includes(action)) {
      return res.status(400).json({
        message: "Invalid moderation action.",
      });
    }

    const adminId = req.authUser?._id;

    if (!adminId) {
      return res.status(401).json({
        message: "Authenticated admin not found.",
      });
    }

    session = await mongoose.startSession();

    let result;

    await session.withTransaction(async () => {
      const existingComment = await comment
        .findById(id)
        .session(session);

      if (!existingComment) {
        throw new Error("COMMENT_NOT_FOUND");
      }

      if (!existingComment.isReported) {
        throw new Error("COMMENT_NOT_REPORTED");
      }

      const previousStatus =
        existingComment.moderationStatus;

      existingComment.moderationStatus = action;

      await existingComment.save({ session });

      const historyRecord =
        await commentModerationHistory.create(
          [
            {
              commentId: existingComment._id,
              adminId,
              action,
              previousStatus,
              newStatus: action,
              moderatedAt: new Date(),
            },
          ],
          { session }
        );

      result = {
        moderationStatus: existingComment.moderationStatus,
        historyId: historyRecord[0]._id,
        previousStatus,
      };
    });

    return res.status(200).json({
      message: `Comment ${action.toLowerCase()} successfully.`,
      ...result,
    });

  } catch (error) {
    if (error.message === "COMMENT_NOT_FOUND") {
      return res.status(404).json({
        message: "Comment not found.",
      });
    }

    if (error.message === "COMMENT_NOT_REPORTED") {
      return res.status(400).json({
        message: "This comment has not been reported.",
      });
    }

    console.error("Moderate comment error:", error);

    return res.status(500).json({
      message: "Unable to moderate comment.",
    });

  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// ==========================================
// 10. GET REPORTED COMMENTS
// ==========================================

export const getReportedComments = async (req, res) => {
  try {
    const reportedComments = await comment
      .find({
        isReported: true,
        moderationStatus: "Pending",
      })
      .populate(
        "userid",
        "name channelname image location"
      )
      .populate(
        "reports.reportedBy",
        "name channelname image"
      )
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      count: reportedComments.length,
      comments: reportedComments,
    });

  } catch (error) {
    console.error("Get reported comments error:", error);

    return res.status(500).json({
      message: "Unable to retrieve reported comments.",
    });
  }
};

// ==========================================
// 11. GET COMMENT MODERATION HISTORY
// ==========================================

export const getModerationHistory = async (req, res) => {
  const { id } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid comment ID.",
      });
    }

    const history = await commentModerationHistory
      .find({ commentId: id })
      .populate("adminId", "name channelname image")
      .sort({ moderatedAt: -1 });

    return res.status(200).json({
      count: history.length,
      history,
    });

  } catch (error) {
    console.error("Moderation history error:", error);

    return res.status(500).json({
      message: "Unable to retrieve moderation history.",
    });
  }
};
