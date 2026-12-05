
import mongoose from "mongoose";

const loginHistorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    index: true,
  },

  ipAddress: {
    type: String,
    default: "Unknown",
  },

  browser: {
    type: String,
    default: "Unknown",
  },

  operatingSystem: {
    type: String,
    default: "Unknown",
  },

  deviceName: {
    type: String,
    default: "Unknown device",
  },

  location: {
    city: {
      type: String,
      default: "Unknown",
    },
    state: {
      type: String,
      default: "Unknown",
    },
    country: {
      type: String,
      default: "Unknown",
    },
  },

  loginAt: {
    type: Date,
    default: Date.now,
  },

  deviceId: {
    type: String,
    default: "",
  },
});

const LoginHistory =
  mongoose.models.LoginHistory ||
  mongoose.model("LoginHistory", loginHistorySchema);

export default LoginHistory;
