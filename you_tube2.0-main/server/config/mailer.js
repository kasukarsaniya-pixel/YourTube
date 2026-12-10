
export const sendOTPEmail = async (email, otp) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    throw new Error("Brevo environment variables are missing.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      sender: {
        name: "YourTube",
        email: senderEmail
      },
      to: [{ email }],
      subject: "Your YourTube Login Verification Code",
      textContent: `Your YourTube verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`
    })
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Brevo API error:", response.status, result);
    throw new Error(result.message || "Brevo email sending failed");
  }

  console.log("OTP email accepted by Brevo:", result.messageId);
  return result;
};
