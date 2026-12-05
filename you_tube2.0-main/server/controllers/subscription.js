
import dotenv from "dotenv";
dotenv.config();

import Razorpay from "razorpay";
import crypto from "crypto";
import mongoose from "mongoose";

import users from "../Modals/Auth.js";
import payment from "../Modals/payment.js";
import { subscriptionPlans } from "../config/subscriptionPlans.js";

const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim();
const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

const razorpay = new Razorpay({
  key_id: razorpayKeyId,
  key_secret: razorpayKeySecret,
});

console.log("Razorpay configuration:", {
  keyIdLoaded: Boolean(razorpayKeyId),
  secretLoaded: Boolean(razorpayKeySecret),
  keyPrefix: razorpayKeyId?.slice(0, 8),
});
// Downgrade expired subscriptions.
const updateExpiredSubscription = async (user) => {
  const paidPlans = ["Bronze", "Silver", "Gold"];

  if (
    paidPlans.includes(user.subscriptionPlan) &&
    user.subscriptionEndDate &&
    new Date(user.subscriptionEndDate) <= new Date()
  ) {
    user.subscriptionPlan = "Free";
    user.subscriptionStatus = "Active";
    user.subscriptionStartDate = null;
    user.subscriptionEndDate = null;

    await user.save();
    return true;
  }

  return false;
};

// Get the signed-in user's subscription.
export const getSubscriptionStatus = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const user = await users.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    await updateExpiredSubscription(user);

    return res.status(200).json({
      plan: user.subscriptionPlan,
      status: user.subscriptionStatus,
      startDate: user.subscriptionStartDate,
      endDate: user.subscriptionEndDate,
      message: "Subscription details fetched successfully.",
    });
  } catch (error) {
    console.error("Subscription status error:", error);
    return res.status(500).json({
      message: "Unable to fetch subscription status.",
    });
  }
};

// Create an order for the signed-in user.
export const createSubscriptionOrder = async (req, res) => {
  try {
    const userId = req.authUser._id;
    const { plan } = req.body;

    if (!["Bronze", "Silver", "Gold"].includes(plan)) {
      return res.status(400).json({
        message: "A valid subscription plan is required.",
      });
    }

    const existingUser = await users.findById(userId);

    if (!existingUser) {
      return res.status(404).json({ message: "User not found." });
    }

    await updateExpiredSubscription(existingUser);

    const selectedPlan = subscriptionPlans[plan];

    if (!selectedPlan || !Number.isFinite(selectedPlan.price) || selectedPlan.price <= 0) {
      return res.status(400).json({
        message: "The selected subscription plan is not configured correctly.",
      });
    }

    const order = await razorpay.orders.create({
      amount: Math.round(selectedPlan.price * 100),
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
    });

    await payment.create({
      userId,
      plan,
      amount: selectedPlan.price,
      razorpayOrderId: order.id,
      status: "Created",
    });

    return res.status(201).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error("Create order error:", error);
    return res.status(500).json({
      message: "Unable to create payment order.",
    });
  }
};

// Verify payment and activate the subscription exactly once.
export const verifySubscriptionPayment = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        message: "Payment verification details are missing.",
      });
    }

    const paymentRecord = await payment.findOne({
      razorpayOrderId: razorpay_order_id,
      userId,
    });

    if (!paymentRecord) {
      return res.status(404).json({
        message: "Payment order not found.",
      });
    }

    if (paymentRecord.status === "Paid") {
      return res.status(409).json({
        message: "This payment has already been used.",
      });
    }

    if (paymentRecord.status !== "Created") {
      return res.status(400).json({
        message: "This payment cannot be verified.",
      });
    }

    // Verify the Razorpay signature.
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const validSignatureFormat =
      typeof razorpay_signature === "string" &&
      /^[a-f0-9]{64}$/i.test(razorpay_signature);

    const signaturesMatch =
      validSignatureFormat &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "hex"),
        Buffer.from(razorpay_signature, "hex")
      );

    if (!signaturesMatch) {
      paymentRecord.status = "Failed";
      await paymentRecord.save();

      return res.status(400).json({
        message: "Invalid payment signature.",
      });
    }

    // Confirm the payment directly with Razorpay.
    const razorpayPayment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    if (
      razorpayPayment.order_id !== razorpay_order_id ||
      razorpayPayment.status !== "captured" ||
      razorpayPayment.amount !== Math.round(paymentRecord.amount * 100) ||
      razorpayPayment.currency !== "INR"
    ) {
      return res.status(400).json({
        message: "Payment is not successfully captured.",
      });
    }

    // Update the payment and subscription together.
    // The transaction prevents duplicate activation if requests arrive together.
    const session = await mongoose.startSession();
    let activatedSubscription;

    try {
      await session.withTransaction(async () => {
        const claimedPayment = await payment.findOneAndUpdate(
          {
            _id: paymentRecord._id,
            status: "Created",
            razorpayPaymentId: null,
          },
          {
            $set: {
              razorpayPaymentId: razorpay_payment_id,
              status: "Paid",
              paidAt: new Date(),
            },
          },
          {
            new: true,
            session,
          }
        );

        if (!claimedPayment) {
          const duplicateError = new Error(
            "This payment has already been used."
          );
          duplicateError.code = "PAYMENT_ALREADY_USED";
          throw duplicateError;
        }

        const user = await users.findById(userId).session(session);

        if (!user) {
          throw new Error("User not found.");
        }

        const now = new Date();

        const hasActivePaidPlan =
          ["Bronze", "Silver", "Gold"].includes(user.subscriptionPlan) &&
          user.subscriptionStatus === "Active" &&
          user.subscriptionEndDate &&
          new Date(user.subscriptionEndDate) > now;

        const currentEndDate = hasActivePaidPlan
          ? new Date(user.subscriptionEndDate)
          : now;

        const endDate = new Date(currentEndDate);
        endDate.setDate(
          endDate.getDate() +
            subscriptionPlans[claimedPayment.plan].duration
        );

        user.subscriptionPlan = claimedPayment.plan;
        user.subscriptionStartDate = now;
        user.subscriptionEndDate = endDate;
        user.subscriptionStatus = "Active";

        await user.save({ session });

        activatedSubscription = {
          plan: user.subscriptionPlan,
          startDate: user.subscriptionStartDate,
          endDate: user.subscriptionEndDate,
          status: user.subscriptionStatus,
        };
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({
      message: "Subscription activated successfully.",
      subscription: activatedSubscription,
    });
  } catch (error) {
    if (error.code === "PAYMENT_ALREADY_USED" || error.code === 11000) {
      return res.status(409).json({
        message: "This payment has already been used.",
      });
    }

    console.error("Payment verification error:", error);

    return res.status(500).json({
      message: "Payment verification failed.",
    });
  }
};

// Get payment history for the signed-in user.
export const getPaymentHistory = async (req, res) => {
  try {
    const userId = req.authUser._id;

    const paymentHistory = await payment
      .find({ userId })
      .sort({ createdAt: -1 })
      .select(
        "plan amount razorpayOrderId razorpayPaymentId status createdAt paidAt"
      );

    return res.status(200).json({
      message: "Payment history fetched successfully.",
      payments: paymentHistory,
    });
  } catch (error) {
    console.error("Payment history error:", error);

    return res.status(500).json({
      message: "Unable to fetch payment history.",
    });
  }
};
