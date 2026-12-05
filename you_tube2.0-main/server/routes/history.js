
import express from "express";
import {
  getallhistoryVideo,
  handlehistory,
  handleview,
} from "../controllers/history.js";
import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

routes.use(requireTrustedDevice);

routes.get("/:userId", getallhistoryVideo);
routes.post("/views/:videoId", handleview);
routes.post("/:videoId", handlehistory);

export default routes;
