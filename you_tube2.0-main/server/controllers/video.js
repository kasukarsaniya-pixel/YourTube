
import video from "../Modals/video.js";
import download from "../Modals/download.js";
import user from "../Modals/Auth.js";
import comment from "../Modals/comment.js";
import like from "../Modals/like.js";
import { subscriptionPlans } from "../config/subscriptionPlans.js";
import cloudinary from "../config/loudinary.js";
import path from "path";
import fs from "fs";
import mongoose from "mongoose";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

// Get today's date in India (YYYY-MM-DD).
const getISTDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

// Get the user's current download plan.
const getDownloadQuota = async (currentUser) => {
  if (
    ["Bronze", "Silver", "Gold"].includes(currentUser.subscriptionPlan) &&
    currentUser.subscriptionEndDate &&
    new Date(currentUser.subscriptionEndDate) <= new Date()
  ) {
    currentUser.subscriptionPlan = "Free";
    currentUser.subscriptionStatus = "Active";
    currentUser.subscriptionStartDate = null;
    currentUser.subscriptionEndDate = null;

    await currentUser.save();
  }

  return (
    subscriptionPlans[currentUser.subscriptionPlan] ||
    subscriptionPlans.Free
  );
};

// Reserve one download slot atomically.
const reserveDownloadSlot = async (userId, limit) => {
  const now = new Date();
  const today = getISTDate(now);

  return user.updateOne(
    {
      _id: userId,
      $or: [
        { lastDownloadDate: null },
        {
          $expr: {
            $ne: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$lastDownloadDate",
                  timezone: "Asia/Kolkata",
                },
              },
              today,
            ],
          },
        },
        {
          dailyDownloadCount: { $lt: limit },
        },
      ],
    },
    [
      {
        $set: {
          dailyDownloadCount: {
            $cond: [
              {
                $eq: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$lastDownloadDate",
                      timezone: "Asia/Kolkata",
                    },
                  },
                  today,
                ],
              },
              {
                $add: [
                  { $ifNull: ["$dailyDownloadCount", 0] },
                  1,
                ],
              },
              1,
            ],
          },
          lastDownloadDate: now,
        },
      },
    ]
  );
};

// Restore one reserved download slot after a failed transfer.
const restoreDownloadSlot = async (userId) => {
  const today = getISTDate();

  await user.updateOne(
    {
      _id: userId,
      dailyDownloadCount: { $gt: 0 },
      $expr: {
        $eq: [
          {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$lastDownloadDate",
              timezone: "Asia/Kolkata",
            },
          },
          today,
        ],
      },
    },
    {
      $inc: { dailyDownloadCount: -1 },
    }
  );
};

// Upload video and generate thumbnail.
export const uploadvideo = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      message: "Please upload a video file",
    });
  }

  let videoUpload;
  let thumbnailUpload;
  let thumbnailPath;

  try {
    const ffmpeg = (await import("fluent-ffmpeg")).default;
    const ffmpegPath = (await import("ffmpeg-static")).default;

    ffmpeg.setFfmpegPath(ffmpegPath);

    const uploadDir = path.dirname(req.file.path);
    const thumbnailDir = path.join(uploadDir, "thumbnails");

    if (!fs.existsSync(thumbnailDir)) {
      fs.mkdirSync(thumbnailDir, { recursive: true });
    }

    const thumbnailName = `${path.parse(req.file.filename).name}.jpg`;
    thumbnailPath = path.join(thumbnailDir, thumbnailName);

    // Generate thumbnail using FFmpeg.
    await new Promise((resolve, reject) => {
      ffmpeg(req.file.path)
        .screenshots({
          timestamps: ["1"],
          filename: thumbnailName,
          folder: thumbnailDir,
          size: "640x360",
        })
        .on("end", resolve)
        .on("error", reject);
    });

    // Upload video to Cloudinary.
    videoUpload = await cloudinary.uploader.upload(req.file.path, {
      resource_type: "video",
      folder: "yourtube/videos",
    });

    // Upload generated thumbnail to Cloudinary.
    thumbnailUpload = await cloudinary.uploader.upload(thumbnailPath, {
      resource_type: "image",
      folder: "yourtube/thumbnails",
    });

    // Save Cloudinary URLs in MongoDB.
    const file = new video({
      videotitle: req.body.videotitle,
      filename: req.file.originalname,
      filepath: videoUpload.secure_url,
      filetype: req.file.mimetype,
      filesize: req.file.size,
      videochanel: req.body.videochanel,
      uploader: req.authUser._id,
      category: req.body.category || "Other",
      thumbnail: thumbnailUpload.secure_url,
    });

    await file.save();

    return res.status(201).json({
      message: "File uploaded successfully",
      video: file,
    });
  } catch (error) {
    console.error("Upload error:", error);

    // Remove uploaded Cloudinary files if saving failed.
    if (videoUpload?.public_id) {
      try {
        await cloudinary.uploader.destroy(videoUpload.public_id, {
          resource_type: "video",
        });
      } catch (cleanupError) {
        console.error("Cloudinary video cleanup error:", cleanupError);
      }
    }

    if (thumbnailUpload?.public_id) {
      try {
        await cloudinary.uploader.destroy(thumbnailUpload.public_id);
      } catch (cleanupError) {
        console.error("Cloudinary thumbnail cleanup error:", cleanupError);
      }
    }

    return res.status(500).json({
      message: "Something went wrong while uploading video",
    });
  } finally {
    // Remove temporary local files.
    for (const filePath of [req.file.path, thumbnailPath]) {
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (cleanupError) {
          console.error("Temporary file cleanup error:", cleanupError);
        }
      }
    }
  }
};

// Get all videos - public route.
export const getallvideo = async (req, res) => {
  try {
    const files = await video.find();

    return res.status(200).json(files);
  } catch (error) {
    console.error("Fetch videos error:", error);

    return res.status(500).json({
      message: "Unable to fetch videos",
    });
  }
};

// Download video.
export const downloadvideo = async (req, res) => {
  let userId;
  let downloadRecord;
  let quotaReserved = false;

  try {
    userId = req.authUser._id;
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid video ID",
      });
    }

    const currentUser = await user.findById(userId);

    if (!currentUser) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const file = await video.findById(id);

    if (!file) {
      return res.status(404).json({
        message: "Video not found",
      });
    }

    // Prevent repeat downloads.
    const existingDownload = await download.findOne({
      userId,
      videoId: id,
      status: { $ne: "Failed" },
    });

    if (existingDownload) {
      return res.status(409).json({
        message: "You have already downloaded this video.",
        alreadyDownloaded: true,
      });
    }

    const isCloudinaryFile = file.filepath.startsWith("https://");

    let localFilePath = null;

    if (isCloudinaryFile) {
      // Only allow Cloudinary video URLs.
      const cloudUrl = new URL(file.filepath);

      if (
        cloudUrl.protocol !== "https:" ||
        cloudUrl.hostname !== "res.cloudinary.com"
      ) {
        return res.status(400).json({
          message: "Invalid video storage URL",
        });
      }
    } else {
      // Support existing locally stored videos.
      const uploadDir =
        process.env.UPLOAD_DIR || path.resolve("uploads");

      const storedName = file.filepath
        .replace(/^uploads[\\/]/, "");

      localFilePath = path.resolve(uploadDir, storedName);

      if (
        !localFilePath.startsWith(path.resolve(uploadDir) + path.sep) ||
        !fs.existsSync(localFilePath)
      ) {
        return res.status(404).json({
          message: "Video file not found on server",
        });
      }
    }

    const plan = await getDownloadQuota(currentUser);
    const limit = plan.dailyDownloadLimit;

    // Reserve a download slot.
    const reservation = await reserveDownloadSlot(userId, limit);

    if (reservation.modifiedCount !== 1) {
      return res.status(429).json({
        message: "Daily download limit reached",
        remainingDownloads: 0,
        dailyLimit: limit,
      });
    }

    quotaReserved = true;

    // Create or update the download record.
    downloadRecord = await download.findOneAndUpdate(
      { userId, videoId: id },
      {
        $set: {
          status: "Pending",
          downloadedAt: new Date(),
          completedAt: null,
          failureReason: null,
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    let sourceStream;

    if (isCloudinaryFile) {
      // Fetch the video from Cloudinary.
      const remoteResponse = await fetch(file.filepath);

      if (!remoteResponse.ok || !remoteResponse.body) {
        throw new Error("Unable to retrieve video from Cloudinary");
      }

      sourceStream = Readable.fromWeb(remoteResponse.body);

      res.setHeader(
        "Content-Type",
        remoteResponse.headers.get("content-type") ||
          "application/octet-stream"
      );

      const contentLength = remoteResponse.headers.get("content-length");

      if (contentLength) {
        res.setHeader("Content-Length", contentLength);
      }
    } else {
      sourceStream = fs.createReadStream(localFilePath);

      res.setHeader(
        "Content-Type",
        file.filetype || "application/octet-stream"
      );

      const stats = fs.statSync(localFilePath);
      res.setHeader("Content-Length", stats.size);
    }

    // Set download filename.
    const safeFilename = path
      .basename(file.filename || "video.mp4")
      .replace(/["\r\n]/g, "_");

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilename}"`
    );

    // Stream the file and track completion.
    try {
      await pipeline(sourceStream, res);

      await download.findByIdAndUpdate(downloadRecord._id, {
        $set: {
          status: "Completed",
          completedAt: new Date(),
          failureReason: null,
        },
      });
    } catch (transferError) {
      await download.findByIdAndUpdate(downloadRecord._id, {
        $set: {
          status: "Failed",
          failureReason:
            transferError.message || "Download interrupted",
          completedAt: null,
        },
      });

      await restoreDownloadSlot(userId);

      console.error("Download transfer failed:", transferError);
    }
  } catch (error) {
    console.error("Download error:", error);

    if (quotaReserved && userId) {
      try {
        await restoreDownloadSlot(userId);

        if (downloadRecord) {
          await download.findByIdAndUpdate(downloadRecord._id, {
            $set: {
              status: "Failed",
              failureReason: error.message || "Download failed",
              completedAt: null,
            },
          });
        }
      } catch (rollbackError) {
        console.error("Quota rollback error:", rollbackError);
      }
    }

    if (!res.headersSent && !res.destroyed) {
      return res.status(500).json({
        message: "Something went wrong while downloading video",
      });
    }
  }
};

// Check download status.
export const checkdownload = async (req, res) => {
  try {
    const userId = req.authUser._id;
    const { videoId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(400).json({
        message: "Invalid video ID",
      });
    }

    const existingDownload = await download.findOne({
      userId,
      videoId,
      status: { $ne: "Failed" },
    });

    return res.status(200).json({
      downloaded: Boolean(existingDownload),
    });
  } catch (error) {
    console.error("Check download error:", error);

    return res.status(500).json({
      message: "Unable to check download history",
    });
  }
};

// Get download history.
export const getDownloadHistory = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const history = await download
      .find({ userId })
      .populate("videoId")
      .sort({ downloadedAt: -1 });

    return res.status(200).json({
      message: "Download history fetched successfully",
      downloads: history,
    });
  } catch (error) {
    console.error("Download history error:", error);

    return res.status(500).json({
      message: "Unable to fetch download history",
    });
  }
};

// Get daily download usage.
export const getDownloadUsage = async (req, res) => {
  try {
    const currentUser = await user.findById(req.authUser._id);

    if (!currentUser) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const plan = await getDownloadQuota(currentUser);

    const today = getISTDate();

    const lastDownloadDay = currentUser.lastDownloadDate
      ? getISTDate(new Date(currentUser.lastDownloadDate))
      : null;

    const used =
      lastDownloadDay === today
        ? currentUser.dailyDownloadCount || 0
        : 0;

    const limit = plan.dailyDownloadLimit;
    const remaining = Math.max(0, limit - used);

    return res.status(200).json({
      plan: currentUser.subscriptionPlan,
      dailyLimit: limit,
      used,
      remaining,
      resetTime: "12:00 AM IST",
    });
  } catch (error) {
    console.error("Download usage error:", error);

    return res.status(500).json({
      message: "Unable to fetch download usage",
    });
  }
};

// Extract a Cloudinary public ID only from a standard Cloudinary URL.
const getCloudinaryPublicId = (fileUrl) => {
  if (!fileUrl) return null;

  try {
    const parsedUrl = new URL(fileUrl);

    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.hostname !== "res.cloudinary.com"
    ) {
      return null;
    }

    const segments = parsedUrl.pathname.split("/").filter(Boolean);
    const uploadIndex = segments.indexOf("upload");

    if (uploadIndex === -1) return null;

    // Remove the upload segment.
    let assetSegments = segments.slice(uploadIndex + 1);

    // Remove a version segment such as v1234567890.
    if (assetSegments[0] && /^v\d+$/.test(assetSegments[0])) {
      assetSegments = assetSegments.slice(1);
    }

    if (assetSegments.length === 0) return null;

    const publicId = assetSegments.join("/");

    // Remove the file extension.
    return publicId.replace(/\.[^/.]+$/, "") || null;
  } catch {
    return null;
  }
};

// Delete a video uploaded by the authenticated user.
export const deleteVideo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video ID",
      });
    }

    const existingVideo = await video.findById(id);

    if (!existingVideo) {
      return res.status(404).json({
        success: false,
        message: "Video not found",
      });
    }

    // Only the original uploader can delete this video.
    if (
      !req.authUser ||
      String(existingVideo.uploader) !== String(req.authUser._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this video",
      });
    }

    // Delete Cloudinary video if it is stored there.
    const videoPublicId = getCloudinaryPublicId(
      existingVideo.filepath
    );

    if (videoPublicId) {
      try {
        await cloudinary.uploader.destroy(videoPublicId, {
          resource_type: "video",
          invalidate: true,
        });
      } catch (cloudinaryError) {
        console.error(
          "Cloudinary video deletion warning:",
          cloudinaryError.message
        );
      }
    }

    // Delete Cloudinary thumbnail if it is stored there.
    const thumbnailPublicId = getCloudinaryPublicId(
      existingVideo.thumbnail
    );

    if (thumbnailPublicId) {
      try {
        await cloudinary.uploader.destroy(thumbnailPublicId, {
          resource_type: "image",
          invalidate: true,
        });
      } catch (cloudinaryError) {
        console.error(
          "Cloudinary thumbnail deletion warning:",
          cloudinaryError.message
        );
      }
    }

    // Delete all comments belonging to this video.
    // Replies are also removed because they share the same videoid.
    await comment.deleteMany({
      videoid: existingVideo._id,
    });

    // Delete all likes belonging to this video.
    await like.deleteMany({
      videoid: existingVideo._id,
    });

    // Delete download-history records for this video.
    await download.deleteMany({
      videoId: existingVideo._id,
    });

    // Delete the video record from MongoDB.
    await video.findByIdAndDelete(existingVideo._id);

    return res.status(200).json({
      success: true,
      message: "Video and associated records deleted successfully",
    });
  } catch (error) {
    console.error("Delete video error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete video",
    });
  }
};
