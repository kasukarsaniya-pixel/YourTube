
import express from "express";
import {
  handlelike,
  getallLikedVideo,
} from "../controllers/like.js";
import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

// All like-related operations require a trusted device
routes.use(requireTrustedDevice);

routes.get("/:userId", getallLikedVideo);
routes.post("/:videoId", handlelike);

export default routes;
