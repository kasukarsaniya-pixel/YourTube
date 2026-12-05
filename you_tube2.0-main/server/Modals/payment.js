
import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },

  plan: {
    type: String,
    enum: ["Bronze", "Silver", "Gold"],
    required: true,
  },

  amount: {
    type: Number,
    required: true,
  },

  razorpayOrderId: {
    type: String,
    required: true,
    unique: true,
  },

  razorpayPaymentId: {
    type: String,
    default: null,
  },

  status: {
    type: String,
    enum: ["Created", "Paid", "Failed"],
    default: "Created",
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },

  paidAt: {
    type: Date,
    default: null,
  },
});

// A payment ID can belong to only one payment record.
paymentSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: "string" },
    },
  }
);

export default mongoose.model("payment", paymentSchema);
