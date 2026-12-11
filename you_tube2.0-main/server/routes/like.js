
import express from "express";

import {
  handlelike,
  handledislike,
  getallLikedVideo,
  getallDislikedVideo,
} from "../controllers/like.js";

import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

// All like and dislike operations require a trusted device
routes.use(requireTrustedDevice);

// Get user's disliked videos
routes.get("/disliked/:userId", getallDislikedVideo);

// Get user's liked videos
routes.get("/:userId", getallLikedVideo);

// Like a video
routes.post("/:videoId", handlelike);

// Dislike a video
routes.post("/dislike/:videoId", handledislike);

export default routes;
