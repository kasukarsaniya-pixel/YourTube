
import { verifyFirebaseToken } from "../config/firebaseAdmin.js";
import users from "../Modals/Auth.js";

const requireTrustedDevice = async (req, res, next) => {
  try {
    // 1. Read Firebase authentication token
    const authorization = req.headers.authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!token) {
      return res.status(401).json({
        code: "AUTH_REQUIRED",
        message: "Please sign in to continue.",
      });
    }

    // 2. Verify Firebase token
    const firebaseUser = await verifyFirebaseToken(token);

    if (!firebaseUser.email || firebaseUser.email_verified !== true) {
      return res.status(401).json({
        code: "INVALID_AUTH",
        message: "Your login session is invalid.",
      });
    }

    // 3. Read and validate device ID
    const deviceId = req.headers["x-device-id"];

    if (
      typeof deviceId !== "string" ||
      !deviceId.trim() ||
      deviceId.length > 200
    ) {
      return res.status(401).json({
        code: "DEVICE_ID_REQUIRED",
        message: "Device information is missing. Please sign in again.",
      });
    }

    // 4. Find the user using lowercase email
    const email = firebaseUser.email.toLowerCase();

    const user = await users.findOne({ email });

    if (!user) {
      return res.status(401).json({
        code: "USER_NOT_FOUND",
        message: "Your account could not be found.",
      });
    }

    // 5. Check whether this device is trusted
    const trustedDevice = user.trustedDevices?.find(
  (device) => device.deviceId === deviceId
);

    if (!trustedDevice) {
      return res.status(403).json({
        code: "DEVICE_REVOKED",
        message:
          "This device is no longer trusted. Please sign in again and verify your email.",
      });
    }

    // 6. Attach authenticated user information
    req.authUser = user;
    req.firebaseUser = firebaseUser;
    req.deviceId = deviceId;

    // Temporary debugging logs
    console.log("Authenticated user role:", user.role);
    console.log("Authenticated user ID:", user._id.toString());

    next();
  } catch (error) {
    console.error("Trusted device authentication error:", error);

    return res.status(401).json({
      code: "AUTH_FAILED",
      message: "Authentication failed. Please sign in again.",
    });
  }
};

export default requireTrustedDevice;
