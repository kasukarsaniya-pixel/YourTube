
import axios from "axios";
import { auth } from "./firebase";
import { signOut } from "firebase/auth";

const axiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000",
});

// Attach Firebase token and device ID to requests
axiosInstance.interceptors.request.use(async (config) => {
  if (typeof window !== "undefined") {
    const firebaseUser = auth.currentUser;

    if (firebaseUser) {
      const idToken = await firebaseUser.getIdToken();
      config.headers.Authorization = `Bearer ${idToken}`;
    }

    const deviceId = localStorage.getItem("yourtube_device_id");

    if (deviceId) {
      config.headers["x-device-id"] = deviceId;
    }
  }

  return config;
});

// Handle revoked devices
axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (
      typeof window !== "undefined" &&
      error.response?.data?.code === "DEVICE_REVOKED"
    ) {
      localStorage.removeItem("yourtube_device_id");

      try {
        await signOut(auth);
      } catch (signOutError) {
        console.error("Sign-out error:", signOutError);
      }

      window.location.href = "/";

    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
