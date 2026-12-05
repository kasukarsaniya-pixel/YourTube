
import { useEffect, useState } from "react";
import Link from "next/link";
import { useUser } from "../lib/AuthContext";
import axiosInstance from "../lib/axiosinstance";

interface Payment {
  _id: string;
  plan: string;
  amount: number;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  status: "Created" | "Paid" | "Failed";
  createdAt: string;
  paidAt: string | null;
}

export default function PaymentHistory() {
  const { user } = useUser();

  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchPaymentHistory = async () => {
      if (!user?._id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await axiosInstance.get("/subscription/history");
        setPayments(response.data.payments || []);
      } catch (err) {
        console.error("Payment history error:", err);
        setError("Unable to load payment history. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchPaymentHistory();
  }, [user?._id]);

  const formatDate = (date: string | null) => {
    if (!date) return "Not available";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  if (!user) {
    return (
      <main className="min-h-screen bg-gray-50 p-6 text-gray-900 dark:bg-gray-950 dark:text-white">
        <h1 className="text-2xl font-bold">Payment History</h1>
        <p className="mt-4 text-gray-600 dark:text-gray-400">
          Please log in to view your payment history.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-gray-50 px-4 py-8 text-gray-900 dark:bg-gray-950 dark:text-white md:px-8">
      <div className="mx-auto w-full max-w-5xl px-4">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Payment History
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              View your subscription transactions.
            </p>
          </div>

          <Link
            href="/subscription"
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            View Plans
          </Link>
        </div>

        {loading ? (
          <div className="rounded-xl bg-white p-8 text-center text-gray-800 shadow-sm dark:bg-gray-900 dark:text-gray-200">
            Loading payment history...
          </div>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center text-red-600 shadow-sm dark:bg-gray-900 dark:text-red-400">
            {error}
          </div>
        ) : payments.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center shadow-sm dark:bg-gray-900">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
              No payments yet
            </h2>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Your subscription transactions will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {payments.map((item) => (
              <div
                key={item._id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900 md:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                      {item.plan} Plan
                    </h2>

                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Amount: ₹{item.amount}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-sm font-semibold ${
                      item.status === "Paid"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                        : item.status === "Failed"
                        ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                        : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300"
                    }`}
                  >
                    {item.status === "Created" ? "Pending" : item.status}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 border-t border-gray-200 pt-4 text-sm dark:border-gray-700 sm:grid-cols-2">
                  <div>
                    <p className="text-gray-500 dark:text-gray-400">
                      Order ID
                    </p>
                    <p className="mt-1 break-all font-medium text-gray-800 dark:text-gray-200">
                      {item.razorpayOrderId}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500 dark:text-gray-400">
                      Payment ID
                    </p>
                    <p className="mt-1 break-all font-medium text-gray-800 dark:text-gray-200">
                      {item.razorpayPaymentId || "Not available"}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500 dark:text-gray-400">
                      Order Date
                    </p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {formatDate(item.createdAt)}
                    </p>
                  </div>

                  <div>
                    <p className="text-gray-500 dark:text-gray-400">
                      Payment Date
                    </p>
                    <p className="mt-1 font-medium text-gray-800 dark:text-gray-200">
                      {formatDate(item.paidAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
