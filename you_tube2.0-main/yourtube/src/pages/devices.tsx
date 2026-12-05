
import { useEffect, useState } from "react";
import axiosInstance from "../lib/axiosinstance";
import { useUser } from "../lib/AuthContext";

interface TrustedDevice {
  deviceId: string;
  deviceName?: string;
  userAgent?: string;
  ipAddress?: string;
  addedAt?: string;
  lastUsedAt?: string;
}

export default function Devices() {
  const { user } = useUser();

  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revoking, setRevoking] = useState("");

  const fetchDevices = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axiosInstance.get("/user/devices");

      setDevices(response.data.devices || []);
    } catch (err: any) {
      console.error("Unable to fetch devices:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load trusted devices."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setCurrentDeviceId(
        localStorage.getItem("yourtube_device_id") || ""
      );

      fetchDevices();
    } else {
      setDevices([]);
      setCurrentDeviceId("");
      setLoading(false);
    }
  }, [user]);

  const handleRevoke = async (deviceId: string) => {
    if (
      !window.confirm(
        "Are you sure you want to remove this device?"
      )
    ) {
      return;
    }

    try {
      setRevoking(deviceId);

      await axiosInstance.delete(
        `/user/devices/${encodeURIComponent(deviceId)}`
      );

      setDevices((previous) =>
        previous.filter((device) => device.deviceId !== deviceId)
      );
    } catch (err: any) {
      alert(
        err.response?.data?.message ||
          "Unable to remove this device."
      );
    } finally {
      setRevoking("");
    }
  };

  if (!user) {
    return (
      <main className="p-6 text-foreground">
        Please sign in to manage your devices.
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-6 text-foreground">
      <div>
        <h1 className="text-2xl font-bold">Device Management</h1>

        <p className="text-muted-foreground mt-2">
          View and manage devices trusted for your YourTube account.
        </p>
      </div>

      {loading ? (
        <p>Loading devices...</p>
      ) : error ? (
        <div className="space-y-3">
          <p className="text-red-500">{error}</p>

          <button
            onClick={fetchDevices}
            className="px-4 py-2 rounded bg-primary text-primary-foreground"
          >
            Try again
          </button>
        </div>
      ) : devices.length === 0 ? (
        <p>No trusted devices found.</p>
      ) : (
        <div className="space-y-4">
          {devices.map((device) => (
            <div
              key={device.deviceId}
              className="border border-border rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-semibold">
                  {device.deviceName || "Unknown device"}
                </h2>

                {device.deviceId === currentDeviceId && (
                  <span className="rounded-full bg-green-600 px-3 py-1 text-xs text-white">
                    Current Device
                  </span>
                )}
              </div>

              <p className="text-sm text-muted-foreground break-all">
                {device.userAgent ||
                  "Browser information unavailable"}
              </p>

              <div className="text-sm space-y-1">
                <p>
                  <strong>IP address:</strong>{" "}
                  {device.ipAddress || "Unavailable"}
                </p>

                <p>
                  <strong>Added:</strong>{" "}
                  {device.addedAt
                    ? new Date(device.addedAt).toLocaleString()
                    : "Unavailable"}
                </p>

                <p>
                  <strong>Last active:</strong>{" "}
                  {device.lastUsedAt
                    ? new Date(device.lastUsedAt).toLocaleString()
                    : "Unavailable"}
                </p>
              </div>

              <button
                onClick={() => handleRevoke(device.deviceId)}
                disabled={revoking === device.deviceId}
                className="px-4 py-2 rounded-lg bg-red-600 text-white disabled:opacity-50"
              >
                {revoking === device.deviceId
                  ? "Removing..."
                  : "Remove device"}
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
