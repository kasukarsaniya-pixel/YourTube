import crypto from "crypto";
import users from "../Modals/Auth.js";
import LoginHistory from "../Modals/LoginHistory.js";
import { verifyFirebaseToken } from "../config/firebaseAdmin.js";
import { sendOTPEmail } from "../config/mailer.js";

const OTP_DURATION = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

// Convert browser information into a readable device name
const getDeviceName = (userAgent = "") => {
  let browser = "Unknown browser";
  let os = "Unknown OS";

  if (/Edg\//i.test(userAgent)) browser = "Microsoft Edge";
  else if (/Chrome\//i.test(userAgent)) browser = "Google Chrome";
  else if (/Firefox\//i.test(userAgent)) browser = "Mozilla Firefox";
  else if (/Safari\//i.test(userAgent)) browser = "Safari";

  if (/Windows/i.test(userAgent)) os = "Windows";
  else if (/Android/i.test(userAgent)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(userAgent)) os = "iOS";
  else if (/Mac OS X|Macintosh/i.test(userAgent)) os = "macOS";
  else if (/Linux/i.test(userAgent)) os = "Linux";

  return `${browser} – ${os}`;
};

// Get the client's IP address
const getClientIp = (req) => {
  const forwardedFor = req.headers["x-forwarded-for"];

  let ip = forwardedFor
    ? forwardedFor.split(",")[0].trim()
    : req.ip || req.socket?.remoteAddress || "Unknown";

  if (ip.startsWith("::ffff:")) {
    ip = ip.substring(7);
  }

  if (ip === "::1" || ip === "127.0.0.1" || ip === "::") {
    return "Local development";
  }

  return ip;
};

// Get approximate location using the client's public IP
const getIpLocation = async (ipAddress) => {
  const defaultLocation = {
    city: "Unknown",
    state: "Unknown",
    country: "Unknown",
  };

  try {
    const cleanIp = String(ipAddress || "")
      .replace(/^::ffff:/i, "")
      .trim();

    const isPublicIp =
      cleanIp &&
      cleanIp !== "Unknown" &&
      cleanIp !== "Local development" &&
      cleanIp !== "127.0.0.1" &&
      cleanIp !== "::1" &&
      !cleanIp.startsWith("192.168.") &&
      !cleanIp.startsWith("10.") &&
      !cleanIp.startsWith("172.16.");

    if (!isPublicIp) return defaultLocation;

    const response = await fetch(
      `https://ipapi.co/${encodeURIComponent(cleanIp)}/json/`
    );

    if (!response.ok) return defaultLocation;

    const data = await response.json();

    if (data.error) return defaultLocation;

    return {
      city: data.city || "Unknown",
      state: data.region || "Unknown",
      country: data.country_name || "Unknown",
    };
  } catch (error) {
    console.error("IP location lookup failed:", error.message);
    return defaultLocation;
  }
};

// Compare two known locations
const isSameLocation = (first, second) => {
  if (!first || !second) return false;

  const firstValues = [
    first.city,
    first.state,
    first.country,
  ];

  const secondValues = [
    second.city,
    second.state,
    second.country,
  ];

  if (
    firstValues.some((value) => !value || value === "Unknown") ||
    secondValues.some((value) => !value || value === "Unknown")
  ) {
    return false;
  }

  return firstValues.every(
    (value, index) =>
      String(value).toLowerCase() ===
      String(secondValues[index]).toLowerCase()
  );
};

// Save successful login activity
const saveLoginHistory = async (user, req, deviceId) => {
  try {
    const userAgent = req.headers["user-agent"] || "";
    const ipAddress = getClientIp(req);
    const location = await getIpLocation(ipAddress);

    let browser = "Unknown";
    let operatingSystem = "Unknown";

    if (/Edg\//i.test(userAgent)) browser = "Microsoft Edge";
    else if (/Chrome\//i.test(userAgent)) browser = "Google Chrome";
    else if (/Firefox\//i.test(userAgent)) browser = "Mozilla Firefox";
    else if (/Safari\//i.test(userAgent)) browser = "Safari";

    if (/Windows/i.test(userAgent)) operatingSystem = "Windows";
    else if (/Android/i.test(userAgent)) operatingSystem = "Android";
    else if (/iPhone|iPad|iPod/i.test(userAgent)) operatingSystem = "iOS";
    else if (/Mac OS X|Macintosh/i.test(userAgent)) operatingSystem = "macOS";
    else if (/Linux/i.test(userAgent)) operatingSystem = "Linux";

    await LoginHistory.create({
      userId: user._id,
      ipAddress,
      browser,
      operatingSystem,
      deviceName: getDeviceName(userAgent),
      deviceId,
      location,
      loginAt: new Date(),
    });
  } catch (error) {
    console.error("Save login history error:", error.message);
  }
};

// Hash OTP securely
const hashOTP = (otp) =>
  crypto
    .createHmac("sha256", process.env.OTP_SECRET)
    .update(otp)
    .digest("hex");

// Clear OTP information
const clearOTP = (user) => {
  user.otpHash = null;
  user.otpDeviceId = null;
  user.otpIpAddress = null;
  user.otpLocation = {
    city: null,
    state: null,
    country: null,
  };
  user.otpExpiresAt = null;
  user.otpAttempts = 0;
};

// Google login and new-device verification
export const login = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication token required",
      });
    }

    const deviceId = req.headers["x-device-id"];

    if (
      !deviceId ||
      typeof deviceId !== "string" ||
      deviceId.length > 200
    ) {
      return res.status(400).json({
        message: "Device identification required",
      });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await verifyFirebaseToken(token);
    const email = decodedToken.email?.toLowerCase();

    if (!email || decodedToken.email_verified !== true) {
      return res.status(401).json({
        message: "A verified Google email is required",
      });
    }

    let existingUser = await users.findOne({ email });

    if (!existingUser) {
      existingUser = await users.create({
        email,
        name: decodedToken.name || "",
        image: decodedToken.picture || "https://github.com/shadcn.png",
      });
    }
    // Remove invalid trusted-device entries
    existingUser.trustedDevices = (
      existingUser.trustedDevices || []
    ).filter(
      (device) =>
        device &&
        typeof device.deviceId === "string" &&
        device.deviceId.trim() !== ""
   );
    
    const currentIpAddress = getClientIp(req);
    const currentLocation = await getIpLocation(currentIpAddress);

    const trustedDevices = existingUser.trustedDevices || [];

    const trustedDevice = trustedDevices.find(
      (device) => device.deviceId === deviceId
    );

    const sameIp =
      trustedDevice &&
      trustedDevice.ipAddress === currentIpAddress;

    const sameLocation =
      trustedDevice &&
      isSameLocation(trustedDevice.location, currentLocation);

    const currentLocationUnknown =
      currentLocation.city === "Unknown" ||
      currentLocation.state === "Unknown" ||
      currentLocation.country === "Unknown";

    const isTrustedDevice =
      trustedDevice &&
      sameIp &&
      (sameLocation || currentLocationUnknown);

    if (isTrustedDevice) {
      trustedDevice.lastUsedAt = new Date();
      trustedDevice.deviceName = getDeviceName(
        req.headers["user-agent"] || ""
      );
      trustedDevice.userAgent = req.headers["user-agent"] || "";

      await existingUser.save();
      await saveLoginHistory(existingUser, req, deviceId);

      return res.status(200).json({
        requiresOtp: false,
        result: existingUser,
      });
    }

    // Check whether an OTP is already active for this device
    const activeOtpForSameDevice =
      existingUser.otpHash &&
      existingUser.otpDeviceId === deviceId &&
      existingUser.otpExpiresAt &&
      existingUser.otpExpiresAt.getTime() > Date.now() &&
      existingUser.otpAttempts < MAX_OTP_ATTEMPTS;

    if (activeOtpForSameDevice) {
      const sameOtpIp =
        existingUser.otpIpAddress === currentIpAddress;

      const sameOtpLocation =
        isSameLocation(existingUser.otpLocation, currentLocation);

      const locationUnknown =
        currentLocation.city === "Unknown" ||
        currentLocation.state === "Unknown" ||
        currentLocation.country === "Unknown";

      if (sameOtpIp && (sameOtpLocation || locationUnknown)) {
        return res.status(200).json({
          requiresOtp: true,
          message:
            "A verification code has already been sent. Check your email.",
        });
      }

      // IP or known location changed: clear the old OTP
      clearOTP(existingUser);
      await existingUser.save();
    }

    // Clear an active OTP belonging to another device.
// The new device will receive a fresh OTP below.
const activeOtpForOtherDevice =
  existingUser.otpHash &&
  existingUser.otpDeviceId !== deviceId &&
  existingUser.otpExpiresAt &&
  existingUser.otpExpiresAt.getTime() > Date.now();

if (activeOtpForOtherDevice) {
  clearOTP(existingUser);
}

    // Generate a new OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    existingUser.otpHash = hashOTP(otp);
    existingUser.otpDeviceId = deviceId;
    existingUser.otpIpAddress = currentIpAddress;
    existingUser.otpLocation = currentLocation;
    existingUser.otpExpiresAt = new Date(Date.now() + OTP_DURATION);
    existingUser.otpAttempts = 0;

    await existingUser.save();

    try {
      await sendOTPEmail(email, otp);
    } catch (emailError) {
      clearOTP(existingUser);
      await existingUser.save();

      console.error("OTP email error:", emailError.message);

      return res.status(500).json({
        message: "Could not send verification email. Please try again.",
      });
    }

    return res.status(200).json({
      requiresOtp: true,
      message: "A verification code has been sent to your email.",
    });
  } catch (error) {
    console.error("Login verification error:", error);

    return res.status(401).json({
      message: "Login verification failed.",
    });
  }
};

// Verify OTP and trust the new device
export const verifyOTP = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication token required",
      });
    }

    const deviceId = req.body.deviceId;
    const otp = req.body.otp;

    if (
      typeof deviceId !== "string" ||
      !deviceId ||
      deviceId.length > 200 ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    ) {
      return res.status(400).json({
        message: "Valid OTP and device ID are required.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await verifyFirebaseToken(token);
    const email = decodedToken.email?.toLowerCase();

    if (!email || decodedToken.email_verified !== true) {
      return res.status(401).json({
        message: "A verified Google email is required.",
      });
    }

    const existingUser = await users.findOne({ email });

    if (!existingUser || !existingUser.otpHash) {
      return res.status(400).json({
        message: "No active verification request. Please sign in again.",
      });
    }

    if (existingUser.otpDeviceId !== deviceId) {
      return res.status(403).json({
        message: "This verification code belongs to another device.",
      });
    }

    // Ensure OTP is verified from the same IP address
    const currentIpAddress = getClientIp(req);

    if (existingUser.otpIpAddress !== currentIpAddress) {
      clearOTP(existingUser);
      await existingUser.save();

      return res.status(403).json({
        message:
          "Your IP address changed during verification. Please sign in again.",
      });
    }

    // Check approximate location during verification
    const currentLocation = await getIpLocation(currentIpAddress);

    if (
      existingUser.otpLocation &&
      existingUser.otpLocation.city &&
      existingUser.otpLocation.city !== "Unknown" &&
      !isSameLocation(existingUser.otpLocation, currentLocation)
    ) {
      clearOTP(existingUser);
      await existingUser.save();

      return res.status(403).json({
        message:
          "Your location changed during verification. Please sign in again.",
      });
    }

    if (
      !existingUser.otpExpiresAt ||
      existingUser.otpExpiresAt.getTime() < Date.now()
    ) {
      clearOTP(existingUser);
      await existingUser.save();

      return res.status(400).json({
        message: "Verification code expired. Please sign in again.",
      });
    }

    if (existingUser.otpAttempts >= MAX_OTP_ATTEMPTS) {
      clearOTP(existingUser);
      await existingUser.save();

      return res.status(429).json({
        message: "Too many attempts. Please sign in again.",
      });
    }

    const submittedHash = hashOTP(otp);
    const storedHash = Buffer.from(existingUser.otpHash, "hex");
    const submittedBuffer = Buffer.from(submittedHash, "hex");

    const matches =
      storedHash.length === submittedBuffer.length &&
      crypto.timingSafeEqual(storedHash, submittedBuffer);

    if (!matches) {
      existingUser.otpAttempts += 1;

      if (existingUser.otpAttempts >= MAX_OTP_ATTEMPTS) {
        clearOTP(existingUser);
      }

      await existingUser.save();

      return res.status(400).json({
        message: "Incorrect verification code.",
      });
    }

    // Save readable device information
    const userAgent = req.headers["user-agent"] || "";
    const deviceName = getDeviceName(userAgent);
    const ipAddress = getClientIp(req);
    const verifiedLocation =
      existingUser.otpLocation || currentLocation;

    const alreadyTrusted = existingUser.trustedDevices.find(
      (device) => device.deviceId === deviceId
    );

    if (alreadyTrusted) {
      alreadyTrusted.lastUsedAt = new Date();
      alreadyTrusted.deviceName = deviceName;
      alreadyTrusted.userAgent = userAgent;
      alreadyTrusted.ipAddress = ipAddress;
      alreadyTrusted.location = verifiedLocation;
    } else {
      existingUser.trustedDevices.push({
        deviceId,
        deviceName,
        userAgent,
        ipAddress,
        location: verifiedLocation,
        addedAt: new Date(),
        lastUsedAt: new Date(),
      });
    }

    clearOTP(existingUser);
    await existingUser.save();

    await saveLoginHistory(existingUser, req, deviceId);

    return res.status(200).json({
      requiresOtp: false,
      result: existingUser,
      message: "Device verified successfully.",
    });
  } catch (error) {
    console.error("OTP verification error:", error);

    return res.status(401).json({
      message: "Authentication or OTP verification failed.",
    });
  }
};

// Update user profile
export const updateprofile = async (req, res) => {
  try {
    const userId = req.authUser._id;
    const { id } = req.params;
    const { channelname, description } = req.body;

    if (userId.toString() !== id) {
      return res.status(403).json({
        message: "You cannot update another user's profile.",
      });
    }

    const updatedUser = await users.findByIdAndUpdate(
      userId,
      { channelname, description },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      message: "Profile updated successfully.",
      result: updatedUser,
    });
  } catch (error) {
    console.error("Profile update error:", error);

    return res.status(500).json({
      message: "Unable to update profile.",
    });
  }
};

// Get trusted devices for the logged-in user
export const getTrustedDevices = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await verifyFirebaseToken(token);
    const email = decodedToken.email?.toLowerCase();

    if (!email || decodedToken.email_verified !== true) {
      return res.status(401).json({
        message: "Verified email required.",
      });
    }

    const user = await users.findOne({ email }).select("trustedDevices");

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      devices: user.trustedDevices,
    });
  } catch (error) {
    console.error("Get trusted devices error:", error.message);

    return res.status(500).json({
      message: "Unable to retrieve devices.",
    });
  }
};

// Remove a trusted device
export const revokeTrustedDevice = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const deviceId = req.params.deviceId;

    if (!deviceId || deviceId.length > 200) {
      return res.status(400).json({
        message: "Invalid device ID.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await verifyFirebaseToken(token);
    const email = decodedToken.email?.toLowerCase();

    if (!email || decodedToken.email_verified !== true) {
      return res.status(401).json({
        message: "Verified email required.",
      });
    }

    const user = await users.findOneAndUpdate(
      { email },
      { $pull: { trustedDevices: { deviceId } } },
      { new: true }
    ).select("trustedDevices");

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      message: "Device removed from trusted devices.",
      devices: user.trustedDevices,
    });
  } catch (error) {
    console.error("Revoke trusted device error:", error.message);

    return res.status(500).json({
      message: "Unable to remove device.",
    });
  }
};

// Search registered users for comment @mentions
export const searchUsers = async (req, res) => {
  try {
    const q = req.query.q?.trim();

    if (!q || q.length > 30) {
      return res.status(400).json({
        message: "Enter a valid username to search.",
      });
    }

    const safeQuery = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const searchRegex = new RegExp(safeQuery, "i");

    const matchingUsers = await users.find({
      _id: { $ne: req.authUser._id },
      $or: [
        { channelname: searchRegex },
        { name: searchRegex },
      ],
    })
      .select("_id name channelname image")
      .limit(8)
      .lean();

    return res.status(200).json({
      users: matchingUsers,
    });
  } catch (error) {
    console.error("User search error:", error.message);

    return res.status(500).json({
      message: "Unable to search users.",
    });
  }
};

// Get the logged-in user's preferred language
export const getPreferredLanguage = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const user = await users
      .findById(userId)
      .select("preferredLanguage")
      .lean();

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      preferredLanguage: user.preferredLanguage || "en",
    });
  } catch (error) {
    console.error("Get preferred language error:", error.message);

    return res.status(500).json({
      message: "Unable to retrieve preferred language.",
    });
  }
};

// Update the logged-in user's preferred language
export const updatePreferredLanguage = async (req, res) => {
  try {
    const userId = req.authUser._id;
    const { preferredLanguage } = req.body;

    const supportedLanguages = ["en", "hi", "mr"];

    if (
      typeof preferredLanguage !== "string" ||
      !supportedLanguages.includes(preferredLanguage)
    ) {
      return res.status(400).json({
        message: "Choose English, Hindi, or Marathi.",
      });
    }

    const updatedUser = await users.findByIdAndUpdate(
      userId,
      { $set: { preferredLanguage } },
      { new: true, runValidators: true }
    ).select("preferredLanguage");

    if (!updatedUser) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      message: "Preferred language updated successfully.",
      preferredLanguage: updatedUser.preferredLanguage,
    });
  } catch (error) {
    console.error("Update preferred language error:", error.message);

    return res.status(500).json({
      message: "Unable to update preferred language.",
    });
  }
};

// Get public channel profile by user ID
export const getChannelById = async (req, res) => {
  try {
    const channel = await users
      .findById(req.params.id)
      .select("_id name channelname description image joinedon subscribers")
      .lean();

    if (!channel) {
      return res.status(404).json({
        message: "Channel not found.",
      });
    }

    const currentUserId = req.authUser?._id?.toString();
    const subscribers = channel.subscribers || [];

    return res.status(200).json({
      channel: {
        ...channel,
        subscriberCount: subscribers.length,
        isSubscribed: currentUserId
          ? subscribers.some(
              (id) => id.toString() === currentUserId
            )
          : false,
      },
    });
  } catch (error) {
    console.error("Get channel error:", error.message);

    return res.status(500).json({
      message: "Unable to retrieve channel.",
    });
  }
};

// Subscribe or unsubscribe from a channel
export const toggleChannelSubscription = async (req, res) => {
  try {
    const { id: channelId } = req.params;
    const currentUserId = req.authUser._id;

    if (currentUserId.toString() === channelId) {
      return res.status(400).json({
        message: "You cannot subscribe to your own channel.",
      });
    }

    const channel = await users.findById(channelId);

    if (!channel) {
      return res.status(404).json({
        message: "Channel not found.",
      });
    }

    const alreadySubscribed = channel.subscribers.some(
      (subscriberId) =>
        subscriberId.toString() === currentUserId.toString()
    );

    if (alreadySubscribed) {
      channel.subscribers.pull(currentUserId);
    } else {
      channel.subscribers.addToSet(currentUserId);
    }

    await channel.save();

    return res.status(200).json({
      subscribed: !alreadySubscribed,
      subscriberCount: channel.subscribers.length,
      message: alreadySubscribed
        ? "Unsubscribed successfully."
        : "Subscribed successfully.",
    });
  } catch (error) {
    console.error("Channel subscription error:", error);

    return res.status(500).json({
      message: "Unable to update channel subscription.",
    });
  }
};

// Get the current user's subscription status for a channel
export const getChannelSubscriptionStatus = async (req, res) => {
  try {
    const { id: channelId } = req.params;
    const currentUserId = req.authUser._id.toString();

    const channel = await users
      .findById(channelId)
      .select("_id subscribers")
      .lean();

    if (!channel) {
      return res.status(404).json({
        message: "Channel not found.",
      });
    }

    const subscribers = channel.subscribers || [];

    return res.status(200).json({
      isSubscribed: subscribers.some(
        (subscriberId) =>
          subscriberId.toString() === currentUserId
      ),
      subscriberCount: subscribers.length,
    });
  } catch (error) {
    console.error("Subscription status error:", error);

    return res.status(500).json({
      message: "Unable to retrieve subscription status.",
    });
  }
};

// Get the logged-in user's theme preference
export const getThemePreference = async (req, res) => {
  try {
    const user = await users
      .findById(req.authUser._id)
      .select("themePreference")
      .lean();

    if (!user) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      themePreference: user.themePreference || "auto",
    });
  } catch (error) {
    console.error("Get theme preference error:", error);

    return res.status(500).json({
      message: "Unable to retrieve theme preference.",
    });
  }
};

// Update the logged-in user's theme preference
export const updateThemePreference = async (req, res) => {
  try {
    const { themePreference } = req.body;

    const allowedThemes = ["auto", "light", "dark"];

    if (
      typeof themePreference !== "string" ||
      !allowedThemes.includes(themePreference)
    ) {
      return res.status(400).json({
        message: "Choose auto, light, or dark theme.",
      });
    }

    const updatedUser = await users
      .findByIdAndUpdate(
        req.authUser._id,
        { $set: { themePreference } },
        { new: true, runValidators: true }
      )
      .select("themePreference");

    if (!updatedUser) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.status(200).json({
      message: "Theme preference updated successfully.",
      themePreference: updatedUser.themePreference,
    });
  } catch (error) {
    console.error("Update theme preference error:", error);

    return res.status(500).json({
      message: "Unable to update theme preference.",
    });
  }
};

// Get login history of the logged-in user
export const getLoginHistory = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const history = await LoginHistory.find({ userId })
      .sort({ loginAt: -1 })
      .limit(50)
      .select("ipAddress browser operatingSystem deviceName location loginAt")
      .lean();

    return res.status(200).json({
      message: "Login history retrieved successfully.",
      history,
    });
  } catch (error) {
    console.error("Get login history error:", error);

    return res.status(500).json({
      message: "Unable to retrieve login history.",
    });
  }
};