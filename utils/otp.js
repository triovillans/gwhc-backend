import nodemailer from "nodemailer";
export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// 🔹 Reusable Email Sender
export const sendAccountDetailsEmail = async (
  email,
  username,
  password,
  name
) => {
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.EMAIL,
        pass: process.env.EMAIL_PASSWORD,
      },
    });

    const mailOptions = {
      from: `"EliteWeb3" <${process.env.EMAIL}>`,
      to: email,
      subject: "🎉 Welcome to EliteWeb3 - Your Account Details",
      html: `
        <div style="max-width: 480px; margin: auto; padding: 20px; font-family: Arial, sans-serif;
                    border: 1px solid #ddd; border-radius: 10px; background: #fff; box-shadow: 0 3px 10px rgba(0,0,0,0.1)">
          
          <h2 style="color: #007bff; text-align:center;">👋 Welcome, ${name}!</h2>
          <p style="font-size: 15px; text-align:center;">Your account has been successfully created on <strong>EliteWeb3</strong>.</p>

          <div style="margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 8px;">
            <p><strong>Username:</strong> ${username}</p>
            <p><strong>Password:</strong> ${password}</p>
            <p style="color: gray; font-size: 13px;">(Please keep your login credentials safe and do not share them with anyone.)</p>
          </div>

          <a href="${process.env.FRONTEND_URL || ""}/login" 
             style="display:inline-block; text-decoration:none; background:#007bff; color:#fff; padding:10px 20px;
                    border-radius:6px; margin-top:10px;">Login Now</a>

          <p style="margin-top: 20px; font-size: 12px; color: gray;">Thanks for joining us!<br/>- The EliteWeb3 Team</p>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Account details email sent to ${email}`);
  } catch (error) {
    console.log("❌ Error sending account details email:", error);
  }
};

export const sendWithdrawOtpEmail = async (email, username, otp) => {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.EMAIL,
      pass: process.env.EMAIL_PASSWORD,
    },
  });

  const mailOptions = {
    from: `"EliteWeb3" <${process.env.EMAIL}>`,
    to: email,
    subject: "🔐 Withdrawal OTP Verification",
    html: `
      <div style="max-width:460px;margin:auto;padding:20px;border:1px solid #ddd;border-radius:10px;
                  font-family:Arial;">
        <h2 style="color:#007bff;text-align:center;">Withdrawal Security OTP</h2>

        <p>Hello <strong>${username}</strong>,</p>
        <p>Your OTP for completing withdrawal is:</p>

        <h1 style="text-align:center; letter-spacing:2px;">${otp}</h1>

        <p style="font-size:14px;color:gray;">This OTP will expire in 5 minutes.</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
};
