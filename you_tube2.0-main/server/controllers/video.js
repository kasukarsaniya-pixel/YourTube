
import video from "../Modals/video.js";
import download from "../Modals/download.js";
import user from "../Modals/Auth.js";
import { subscriptionPlans } from "../config/subscriptionPlans.js";
import path from "path";
import fs from "fs";
import mongoose from "mongoose";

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

// Get the UTC timestamp corresponding to midnight IST.
const getISTDayStart = (date = new Date()) => {
  const istDate = getISTDate(date);
  const [year, month, day] = istDate.split("-").map(Number);

  // IST is UTC + 05:30.
  return new Date(
    Date.UTC(year, month - 1, day) - 5 * 60 * 60 * 1000 - 30 * 60 * 1000
  );
};

// Upload video.
export const uploadvideo = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      message: "Please upload a video file",
    });
  }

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
    const thumbnailPath = path.join(thumbnailDir, thumbnailName);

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

    const thumbnailUrl = `uploads/thumbnails/${thumbnailName}`;

    const file = new video({
      videotitle: req.body.videotitle,
      filename: req.file.originalname,
      filepath: `uploads/${req.file.filename}`,
      filetype: req.file.mimetype,
      filesize: req.file.size,
      videochanel: req.body.videochanel,
      uploader: req.authUser._id,
      category: req.body.category || "Other",
      thumbnail: thumbnailUrl,
    });

    await file.save();

    return res.status(201).json({
      message: "File uploaded successfully",
      video: file,
    });
  } catch (error) {
    console.error("Upload error:", error);

    return res.status(500).json({
      message: "Something went wrong while uploading video",
    });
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

// Reset daily usage when a new IST day begins.
const resetDailyUsageIfNeeded = async (currentUser) => {
  const today = getISTDate();

  const lastDownloadDay = currentUser.lastDownloadDate
    ? getISTDate(new Date(currentUser.lastDownloadDate))
    : null;

  if (lastDownloadDay !== today) {
    currentUser.dailyDownloadCount = 0;
    await currentUser.save();
  }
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

    const filepath = path.resolve(file.filepath);

    if (!fs.existsSync(filepath)) {
      return res.status(404).json({
        message: "Video file not found on server",
      });
    }

    const plan = await getDownloadQuota(currentUser);
    const limit = plan.dailyDownloadLimit;

    // Atomically reserve a slot.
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

    return res.download(filepath, file.filename, async (error) => {
      try {
        if (error) {
          await download.findByIdAndUpdate(downloadRecord._id, {
            $set: {
              status: "Failed",
              failureReason: error.message || "Download interrupted",
              completedAt: null,
            },
          });

          await restoreDownloadSlot(userId);

          console.error("Download transfer failed:", error);

          if (!res.headersSent && !res.destroyed) {
            return res.status(500).json({
              message: "Download failed. Please try again.",
            });
          }
        } else {
          await download.findByIdAndUpdate(downloadRecord._id, {
            $set: {
              status: "Completed",
              completedAt: new Date(),
              failureReason: null,
            },
          });
        }
      } catch (updateError) {
        console.error("Download status update error:", updateError);
      }
    });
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
        message: "Something went wrong",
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
