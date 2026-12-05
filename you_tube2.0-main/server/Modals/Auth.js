
import mongoose from "mongoose";

const userschema = mongoose.Schema({
  email: {
    type: String,
    required: true,
  },

  name: String,
  channelname: String,
  description: String,
  image: String,
  // Users who have subscribed to this channel
subscribers: [
  {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
  },
],

  // User role for admin moderation
  role: {
    type: String,
    enum: ["user", "admin"],
    default: "user",
  },

  // User location for comment profiles
  location: {
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    country: { type: String, default: "" },
  },

  // Preferred language for comment translation
  preferredLanguage: {
    type: String,
    enum: ["en", "hi", "mr"],
    default: "en",
  },
  themePreference: {
  type: String,
  enum: ["auto", "light", "dark"],
  default: "auto",
},

  joinedon: {
    type: Date,
    default: Date.now,
  },

  subscriptionPlan: {
    type: String,
    enum: ["Free", "Bronze", "Silver", "Gold"],
    default: "Free",
  },

  subscriptionStartDate: {
    type: Date,
    default: Date.now,
  },

  subscriptionEndDate: {
    type: Date,
    default: null,
  },

  subscriptionStatus: {
    type: String,
    enum: ["Active", "Expired", "Cancelled"],
    default: "Active",
  },

  dailyDownloadCount: {
    type: Number,
    default: 0,
  },

  lastDownloadDate: {
    type: Date,
    default: null,
  },

  trustedDevices: [
    {
      deviceId: {
        type: String,
        required: true,
      },
      deviceName: String,
      userAgent: String,
      ipAddress: String,
      addedAt: {
        type: Date,
        default: Date.now,
      },
      lastUsedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],

  otpHash: {
    type: String,
    default: null,
  },

  otpDeviceId: {
    type: String,
    default: null,
  },
  otpIpAddress: {
  type: String,
  default: null,
},
otpLocation: {
  city: { type: String, default: null },
  state: { type: String, default: null },
  country: { type: String, default: null },
},

  otpExpiresAt: {
    type: Date,
    default: null,
  },

  otpAttempts: {
    type: Number,
    default: 0,
  },
});

export default mongoose.model("user", userschema);
