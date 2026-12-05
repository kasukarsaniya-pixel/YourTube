
import express from "express";
import {
  createSubscriptionOrder,
  verifySubscriptionPayment,
  getSubscriptionStatus,
  getPaymentHistory,
} from "../controllers/subscription.js";
import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

routes.use(requireTrustedDevice);

routes.post("/create-order", createSubscriptionOrder);
routes.post("/verify-payment", verifySubscriptionPayment);
routes.get("/status", getSubscriptionStatus);
routes.get("/history", getPaymentHistory);

export default routes;
