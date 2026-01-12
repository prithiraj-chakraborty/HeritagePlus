const nodemailer = require('nodemailer');

const sendMail = async ({ name, email, subject, message }) => {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });

  const mailOptions = {
    from: `"Photo Restoration App" <${process.env.EMAIL_USER}>`,
    to: process.env.ADMIN_EMAIL,
    subject: `📩 New Contact Form Submission: ${subject}`,
    html: `
      <h3>New Contact Message Received</h3>
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Subject:</strong> ${subject}</p>
      <p><strong>Message:</strong></p>
      <p>${message}</p>
      <br>
      <p>— Automated message from your AI Photo Restoration App</p>
    `
  };

  await transporter.sendMail(mailOptions);
};

module.exports = sendMail;
