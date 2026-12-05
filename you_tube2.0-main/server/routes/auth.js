
import express from "express";

import {
  login,
  updateprofile,
  verifyOTP,
  getTrustedDevices,
  revokeTrustedDevice,
  searchUsers,
  getPreferredLanguage,
  updatePreferredLanguage,
  getChannelById,
  toggleChannelSubscription,
  getChannelSubscriptionStatus,
  getThemePreference,
  updateThemePreference,
  getLoginHistory,
} from "../controllers/auth.js";

import requireTrustedDevice from "../middleware/requireTrustedDevice.js";

const routes = express.Router();

// Login and OTP must remain accessible to new devices
routes.post("/login", login);
routes.post("/verify-otp", verifyOTP);

// Public channel profile
routes.get("/channel/:id", getChannelById);

// Protected channel subscription routes
routes.get(
  "/channel/:id/subscription-status",
  requireTrustedDevice,
  getChannelSubscriptionStatus
);

routes.post(
  "/channel/:id/subscribe",
  requireTrustedDevice,
  toggleChannelSubscription
);

// Protected account and device-management routes
routes.patch("/update/:id", requireTrustedDevice, updateprofile);

routes.get("/devices", requireTrustedDevice, getTrustedDevices);

routes.delete(
  "/devices/:deviceId",
  requireTrustedDevice,
  revokeTrustedDevice
);
// Login history
routes.get(
  "/login-history",
  requireTrustedDevice,
  getLoginHistory
);

// Search users for @mentions
routes.get("/users/search", requireTrustedDevice, searchUsers);

// Preferred language routes
routes.get(
  "/preferred-language",
  requireTrustedDevice,
  getPreferredLanguage
);

routes.put(
  "/preferred-language",
  requireTrustedDevice,
  updatePreferredLanguage
);
// Theme preference routes
routes.get(
  "/theme",
  requireTrustedDevice,
  getThemePreference
);

routes.put(
  "/theme",
  requireTrustedDevice,
  updateThemePreference
);

export default routes;
