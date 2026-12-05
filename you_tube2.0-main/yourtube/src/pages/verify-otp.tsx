import { useState } from "react";
import { useRouter } from "next/router";
import { useUser } from "../lib/AuthContext";

export default function VerifyOTP() {
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  const {
    verifyOTP,
    isOtpRequired,
    otpMessage,
    otpError,
    logout,
  } = useUser();

  const handleVerify = async () => {
    if (otp.length !== 6) return;

    setSubmitting(true);
    const success = await verifyOTP(otp);
    setSubmitting(false);

    if (success) {
      router.replace("/");
    }
  };

  return (
    <main style={{ maxWidth: "400px", margin: "80px auto", padding: "20px" }}>
      <h1>Verify your login</h1>

      {isOtpRequired ? (
        <>
          <p>{otpMessage}</p>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, ""))
            }
            placeholder="Enter 6-digit OTP"
          />

          <button
            onClick={handleVerify}
            disabled={submitting || otp.length !== 6}
          >
            {submitting ? "Verifying..." : "Verify OTP"}
          </button>

          {otpError && <p style={{ color: "red" }}>{otpError}</p>}

          <button onClick={() => logout()}>
            Cancel and log out
          </button>
        </>
      ) : (
        <p>No verification is pending. Please sign in again.</p>
      )}
    </main>
  );
}