
import { useEffect, useState } from "react";
import { useUser } from "../lib/AuthContext";
import axiosInstance from "../lib/axiosinstance";

declare global {
  interface Window {
    Razorpay: any;
  }
}

const plans = [
  {
    name: "Free",
    price: 0,
    downloads: "1 download per day",
    features: ["Basic video access", "Standard video player"],
  },
  {
    name: "Bronze",
    price: 99,
    downloads: "5 downloads per day",
    features: ["All Free features", "5 daily downloads", "30-day validity"],
  },
  {
    name: "Silver",
    price: 199,
    downloads: "10 downloads per day",
    features: ["All Bronze features", "10 daily downloads", "30-day validity"],
  },
  {
    name: "Gold",
    price: 299,
    downloads: "20 downloads per day",
    features: ["All Silver features", "20 daily downloads", "30-day validity"],
  },
];

export default function Subscription() {
  const { user } = useUser();

  const [loadingPlan, setLoadingPlan] = useState("");
  const [subscription, setSubscription] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Fetch subscription status from backend
  const fetchSubscription = async () => {
    if (!user?._id) {
      setLoadingStatus(false);
      return;
    }

    try {
      setLoadingStatus(true);

      const response = await axiosInstance.get(
        "/subscription/status"
      );

      setSubscription(response.data);
    } catch (error) {
      console.error("Unable to fetch subscription:", error);
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    fetchSubscription();
  }, [user?._id]);

  const handleSubscribe = async (plan: string) => {
    if (!user?._id) {
      alert("Please log in before subscribing.");
      return;
    }

    if (plan === "Free") {
      alert("The Free plan is available automatically.");
      return;
    }

    try {
      setLoadingPlan(plan);

      if (!window.Razorpay) {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";

        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () =>
            reject(new Error("Unable to load Razorpay Checkout"));
          document.body.appendChild(script);
        });
      }

      const response = await axiosInstance.post(
        "/subscription/create-order",
        {
          
          plan,
        }
      );

      const { orderId, amount, currency, keyId } = response.data;

      const options = {
        key: keyId,
        amount,
        currency,
        name: "YourTube",
        description: `${plan} Subscription`,
        order_id: orderId,

        handler: async (paymentResponse: any) => {
          try {
            const verification = await axiosInstance.post(
              "/subscription/verify-payment",
              {
                
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
              }
            );

            alert(
              verification.data.message ||
                "Subscription activated successfully!"
            );

            await fetchSubscription();
            setLoadingPlan("");
          } catch (error: any) {
            console.error("Payment verification error:", error);
            alert(
              error.response?.data?.message ||
                "Payment verification failed. Please contact support."
            );
            setLoadingPlan("");
          }
        },

        modal: {
          ondismiss: () => {
            setLoadingPlan("");
          },
        },

        theme: {
          color: "#ff0000",
        },
      };

      const checkout = new window.Razorpay(options);

      checkout.on("payment.failed", (error: any) => {
        console.error("Payment failed:", error);
        alert("Payment failed. Please try again.");
        setLoadingPlan("");
      });

      checkout.open();
    } catch (error: any) {
      console.error("Subscription error:", error);
      alert(
        error.response?.data?.message ||
          error.message ||
          "Unable to start subscription. Please try again."
      );
      setLoadingPlan("");
    }
  };

  const currentPlan = subscription?.plan || "Free";

  return (
    <div
      style={{
        padding: "40px 20px",
        maxWidth: "1100px",
        margin: "auto",
        color: "inherit",
      }}
    >
      <h1 style={{ textAlign: "center", fontSize: "32px" }}>
        Choose Your Subscription
      </h1>

      <p style={{ textAlign: "center", marginBottom: "25px" }}>
        Choose a plan that suits your video watching and downloading needs.
      </p>

      {/* Current subscription details */}
      <div
        style={{
          border: "1px solid #888",
          borderRadius: "12px",
          padding: "20px",
          marginBottom: "35px",
          textAlign: "center",
        }}
      >
        <h2 style={{ fontSize: "22px" }}>Your Current Subscription</h2>

        {loadingStatus ? (
          <p>Loading subscription details...</p>
        ) : (
          <>
            <h3 style={{ fontSize: "28px", margin: "10px" }}>
              {currentPlan} Plan
            </h3>

            <p>
              Status: <strong>{subscription?.status || "Active"}</strong>
            </p>

            {subscription?.startDate && (
              <p>
                Start date:{" "}
                {new Date(subscription.startDate).toLocaleDateString()}
              </p>
            )}

            {subscription?.endDate && (
              <p>
                Expiry date:{" "}
                {new Date(subscription.endDate).toLocaleDateString()}
              </p>
            )}
          </>
        )}
      </div>

      {/* Subscription plan cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "20px",
        }}
      >
        {plans.map((plan) => (
          <div
            key={plan.name}
            style={{
              border: "1px solid #888",
              borderRadius: "12px",
              padding: "24px",
              textAlign: "center",
              boxShadow: "0 3px 12px rgba(0,0,0,0.08)",
            }}
          >
            <h2 style={{ fontSize: "24px" }}>{plan.name}</h2>

            <h3 style={{ fontSize: "30px", margin: "15px 0" }}>
              ₹{plan.price}
              <span style={{ fontSize: "14px" }}>
                {plan.price ? " / 30 days" : " / free"}
              </span>
            </h3>

            <p>{plan.downloads}</p>

            <ul
              style={{
                textAlign: "left",
                lineHeight: "2",
                paddingLeft: "20px",
              }}
            >
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>

            <button
              onClick={() => handleSubscribe(plan.name)}
              disabled={
                loadingPlan !== "" ||
                loadingStatus ||
                currentPlan === plan.name
              }
              style={{
                width: "100%",
                padding: "12px",
                border: "none",
                borderRadius: "7px",
                background: currentPlan === plan.name ? "#555" : "#e62117",
                color: "white",
                cursor: "pointer",
                marginTop: "15px",
              }}
            >
              {loadingPlan === plan.name
                ? "Processing..."
                : currentPlan === plan.name
                  ? "Current Plan"
                  : plan.name === "Free"
                    ? "Free Plan"
                    : "Subscribe Now"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
