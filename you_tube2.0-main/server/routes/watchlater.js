
import express from "express";

import {
  getallwatchlater,
  handlewatchlater,
} from "../controllers/watchlater.js";

import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

routes.use(requireTrustedDevice);

routes.get("/:userId", getallwatchlater);

routes.post("/:videoId", handlewatchlater);

export default routes;
