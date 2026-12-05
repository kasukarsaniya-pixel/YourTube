
import express from "express";

import {
  deletecomment,
  getallcomment,
  postcomment,
  editcomment,
  reactToComment,
  reportComment,
  translateComment,
  getCommentHistory,
  getReportedComments,
  moderateComment,
  getModerationHistory,
} from "../controllers/comment.js";

import requireTrustedDevice from "../middleware/requireTrustedDevice.js";
import requireAdmin from "../middleware/requireAdmin.js";
import { rateLimit } from "express-rate-limit";

const routes = express.Router();

const commentLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many comments. Please try again after one minute.",
  },
});

// Public comment retrieval
routes.get("/:videoid", getallcomment);

// Admin-only moderation routes
routes.get(
  "/admin/reported",
  requireTrustedDevice,
  requireAdmin,
  getReportedComments
);

routes.patch(
  "/admin/:id/moderate",
  requireTrustedDevice,
  requireAdmin,
  moderateComment
);

routes.get(
  "/admin/:id/history",
  requireTrustedDevice,
  requireAdmin,
  getModerationHistory
);

// User comment actions
routes.get("/history/:id", requireTrustedDevice, getCommentHistory);

routes.post(
  "/postcomment",
  requireTrustedDevice,
  commentLimiter,
  postcomment
);

routes.delete(
  "/deletecomment/:id",
  requireTrustedDevice,
  deletecomment
);

routes.post("/editcomment/:id", requireTrustedDevice, editcomment);

routes.post("/react/:id", requireTrustedDevice, reactToComment);

routes.post("/report/:id", requireTrustedDevice, reportComment);

routes.post("/translate", requireTrustedDevice, translateComment);

export default routes;
