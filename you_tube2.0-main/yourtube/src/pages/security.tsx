import { useEffect, useState } from "react";
import { auth } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import axiosInstance from "../lib/axiosinstance";

type Device = {
  deviceId: string;
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
  addedAt?: string;
  lastUsedAt?: string;
};

type LoginRecord = {
  _id: string;
  ipAddress?: string;
  browser?: string;
  operatingSystem?: string;
  deviceName?: string;
  loginAt?: string;
  location?: {
    city?: string;
    state?: string;
    country?: string;
  };
};

const getFriendlyDeviceName = (
  deviceName?: string,
  userAgent?: string
) => {
  const ua = userAgent || deviceName || "";

  let browser = "Unknown browser";
  let os = "Unknown OS";

  if (/Edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/Chrome\//i.test(ua)) browser = "Google Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Mozilla Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  if (browser === "Unknown browser" && os === "Unknown OS") {
    return deviceName || "Unknown device";
  }

  return `${browser} – ${os}`;
};

export default function Security() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginRecord[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState("");

  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");

  const [removing, setRemoving] = useState("");

  const getAuthToken = async () => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      throw new Error("Please sign in to continue.");
    }

    return currentUser.getIdToken();
  };

  const getDevices = async () => {
    try {
      setLoading(true);
      setError("");

      const token = await getAuthToken();

      const response = await axiosInstance.get("/user/devices", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setDevices(response.data.devices || []);
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load trusted devices."
      );
    } finally {
      setLoading(false);
    }
  };

  const getLoginHistory = async () => {
    try {
      setHistoryLoading(true);
      setHistoryError("");

      const token = await getAuthToken();

      const response = await axiosInstance.get(
        "/user/login-history",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setLoginHistory(response.data.history || []);
    } catch (err: any) {
      setHistoryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load login history."
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const refreshSecurityData = () => {
    getDevices();
    getLoginHistory();
  };

  useEffect(() => {
  setCurrentDeviceId(
    localStorage.getItem("yourtube_device_id") || ""
  );

  const unsubscribe = onAuthStateChanged(auth, (user) => {
    if (user) {
      refreshSecurityData();
    } else {
      setError("Please sign in to view your trusted devices.");
      setHistoryError("Please sign in to view your login history.");

      setLoading(false);
      setHistoryLoading(false);
    }
  });

  return () => unsubscribe();
}, []);

  const removeDevice = async (deviceId: string) => {
    const confirmed = window.confirm(
      "Remove this trusted device? It may need OTP verification the next time it signs in."
    );

    if (!confirmed) return;

    try {
      setRemoving(deviceId);
      setError("");

      const token = await getAuthToken();

      const response = await axiosInstance.delete(
        `/user/devices/${encodeURIComponent(deviceId)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setDevices(response.data.devices || []);
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          "Unable to remove this device."
      );
    } finally {
      setRemoving("");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-4 sm:p-6">
      <div className="max-w-4xl mx-auto">

        {/* Page heading */}
        <h1 className="text-2xl font-bold mb-2">
          Security & Devices
        </h1>

        <p className="text-muted-foreground mb-8">
          Monitor your account activity and manage trusted devices.
        </p>

        {/* Trusted devices */}
        <section className="mb-10">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div>
              <h2 className="text-xl font-semibold">
                Trusted Devices
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Devices allowed to sign in without another OTP verification.
              </p>
            </div>

            <button
              onClick={getDevices}
              disabled={loading}
              className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {loading && <p>Loading devices...</p>}

          {error && (
            <p className="text-red-500 mb-4">{error}</p>
          )}

          {!loading && !error && devices.length === 0 && (
            <div className="border border-border rounded-lg p-5">
              No trusted devices found.
            </div>
          )}

          <div className="space-y-4">
            {devices.map((device) => (
              <div
                key={device.deviceId}
                className="border border-border rounded-lg p-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-semibold">
                    {getFriendlyDeviceName(
                      device.deviceName,
                      device.userAgent
                    )}
                  </h3>

                  {device.deviceId === currentDeviceId && (
                    <span className="rounded-full bg-green-600 px-3 py-1 text-xs text-white">
                      Current Device
                    </span>
                  )}
                </div>

                <p className="text-sm text-muted-foreground mt-2">
                  IP address: {device.ipAddress || "Not available"}
                </p>

                <p className="text-sm text-muted-foreground mt-1">
                  Added:{" "}
                  {device.addedAt
                    ? new Date(device.addedAt).toLocaleString()
                    : "Not available"}
                </p>

                <p className="text-sm text-muted-foreground mt-1">
                  Last used:{" "}
                  {device.lastUsedAt
                    ? new Date(device.lastUsedAt).toLocaleString()
                    : "Not available"}
                </p>

                <button
                  onClick={() => removeDevice(device.deviceId)}
                  disabled={removing === device.deviceId}
                  className="mt-4 rounded-md bg-red-600 px-4 py-2 text-white disabled:opacity-50"
                >
                  {removing === device.deviceId
                    ? "Removing..."
                    : "Remove device"}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Login history */}
        <section>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div>
              <h2 className="text-xl font-semibold">
                Login History
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Review recent successful sign-ins to your account.
              </p>
            </div>

            <button
              onClick={getLoginHistory}
              disabled={historyLoading}
              className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
            >
              {historyLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {historyLoading && <p>Loading login history...</p>}

          {historyError && (
            <p className="text-red-500 mb-4">{historyError}</p>
          )}

          {!historyLoading &&
            !historyError &&
            loginHistory.length === 0 && (
              <div className="border border-border rounded-lg p-5">
                No login history found.
              </div>
            )}

          <div className="space-y-4">
            {loginHistory.map((record) => (
              <div
                key={record._id}
                className="border border-border rounded-lg p-4"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-green-500">●</span>
                  <h3 className="font-semibold">
                    {record.deviceName || "Unknown device"}
                  </h3>
                </div>

                <p className="text-sm text-muted-foreground">
                  Browser: {record.browser || "Unknown"}
                </p>

                <p className="text-sm text-muted-foreground mt-1">
                  Operating system:{" "}
                  {record.operatingSystem || "Unknown"}
                </p>

                <p className="text-sm text-muted-foreground mt-1">
                  IP address: {record.ipAddress || "Unknown"}
                </p>

                <p className="text-sm text-muted-foreground mt-1">
                  Location:{" "}
                  {[
                    record.location?.city,
                    record.location?.state,
                    record.location?.country,
                  ]
                    .filter(
                      (value) => value && value !== "Unknown"
                    )
                    .join(", ") || "Not available"}
                </p>

                <p className="text-sm text-muted-foreground mt-2">
                  Login time:{" "}
                  {record.loginAt
                    ? new Date(record.loginAt).toLocaleString()
                    : "Not available"}
                </p>
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}