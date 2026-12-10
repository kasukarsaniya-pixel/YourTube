
import express from "express";

import {
  getallvideo,
  uploadvideo,
  downloadvideo,
  checkdownload,
  getDownloadHistory,
  getDownloadUsage,
  deleteVideo,
} from "../controllers/video.js";

import upload from "../filehelper/filehelper.js";
import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

// Public video feed
routes.get("/getall", getallvideo);

// All remaining routes require a trusted device
routes.use(requireTrustedDevice);

// Upload video
routes.post("/upload", upload.single("file"), uploadvideo);

// Delete video (only the uploader can delete)
routes.delete("/delete/:id", deleteVideo);

// Download video
routes.get("/download/:id", downloadvideo);

// Download status
routes.get("/download/status/:userId/:videoId", checkdownload);

// Download history
routes.get("/download/history/:userId", getDownloadHistory);

// Download usage
routes.get("/download/usage/:userId", getDownloadUsage);

export default routes;
