
import nodemailer from "nodemailer";

export const sendOTPEmail = async (email, otp) => {
  const emailUser = process.env.EMAIL_USER;
  const emailPassword = process.env.EMAIL_APP_PASSWORD;

  if (!emailUser || !emailPassword) {
    throw new Error(
      "EMAIL_USER or EMAIL_APP_PASSWORD is missing from the server environment."
    );
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: emailUser,
      pass: emailPassword,
    },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 20000,
  });

  return transporter.sendMail({
    from: emailUser,
    to: email,
    subject: "Your YourTube Login Verification Code",
    text: `Your YourTube verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
  });
};
