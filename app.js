const express = require('express');
const path = require('path');
const app = express();
const ejsMate = require('ejs-mate');
const wrapAsync = require('./public/utils/wrapAsync');
const ExpressError = require('./public/utils/ExpressError');
const mongoose = require('mongoose');
const session = require('express-session');
const flash = require('connect-flash');
const passport = require('passport');
const localStrategy = require('passport-local');
const axios = require('axios');
const multer = require('multer');
const fs = require('fs');
const FormData = require('form-data');
const methodOverride = require('method-override');
const sendMail = require('./public/utils/sendMail');
require('dotenv').config();

// MODELS
const User = require('./models/user');
const Contact = require('./models/contact');
const Photo = require('./models/photo');

// MIDDLEWARE
const { isLoggedin } = require('./middleware');

// CONFIG
const PORT = 3000;
const MONGO_URL = "mongodb://127.0.0.1:27017/DeepNetwork";

// 🟢 Mongoose connection
async function main() {
  await mongoose.connect(MONGO_URL);
  console.log("✅ Connected to Mongoose DB");
}
main().catch(err => console.log(err));

// VIEW ENGINE SETUP
app.engine('ejs', ejsMate);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MIDDLEWARES
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));

// 🟢 Ensure uploads folder exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
  console.log("📁 Created uploads directory");
}

// Serve uploaded images
app.use('/uploads', express.static(uploadDir));

// 🟢 Session setup
const sessionOptions = {
  secret: "hElloWorld123!",
  resave: false,
  saveUninitialized: false,
  cookie: {
    expires: Date.now() + 1000 * 60 * 60 * 24 * 7,
    maxAge: 1000 * 60 * 60 * 24 * 3,
    httpOnly: true
  }
};
app.use(session(sessionOptions));
app.use(flash());

// 🟢 Passport setup
app.use(passport.initialize());
app.use(passport.session());
passport.use(new localStrategy(
  { usernameField: 'email' },           // <-- important change
  User.authenticate()
));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// Global middleware for flash messages
app.use((req, res, next) => {
  res.locals.success = req.flash('success');
  res.locals.error = req.flash('error');
  res.locals.currentUser = req.user;
  next();
});

// 🟢 Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage });


// ====================== ROUTES ======================

app.get('/', (req, res) => res.render('index'));

app.get('/about', (req, res) => res.render('about'));

app.get('/contact', (req, res) => res.render('contact'));

app.get('/signup', (req, res) => res.render('signup'));

app.post('/register', wrapAsync(async (req, res) => {
  const { phone, username, email, password } = req.body;
  const user = new User({ username, phone, email });
  await User.register(user, password);
  req.flash('success', 'Welcome to RestoreAI! Please log in.');
  res.redirect('/login');
}));

app.get('/login', (req, res) => res.render('login'));

app.post('/login', passport.authenticate('local', {
  failureFlash: true,
  failureRedirect: '/login'
}), (req, res) => {
  req.flash('success', 'Welcome back!');
  res.redirect('/');
});

app.get('/logout', (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    req.flash('success', 'Goodbye!');
    res.redirect('/');
  });
});

// 🧠 AI Restore page
app.get('/restore', isLoggedin, (req, res) => {
  res.render('restore', { restoredUrl: null });
});

// 🧠 Restore route (send to Flask, save to MongoDB)
app.post('/restore', isLoggedin, upload.single('image'), wrapAsync(async (req, res) => {
  if (!req.file) {
    req.flash('error', 'Please upload an image.');
    return res.redirect('/restore');
  }

  // Read image as buffer
  const imageBuffer = fs.readFileSync(req.file.path);

  const formData = new FormData();
  formData.append('image', imageBuffer, {
    filename: req.file.originalname,
    contentType: req.file.mimetype
  });
  formData.append('mode', req.body.mode);

  // Send to Flask
  const flaskResponse = await axios.post('http://127.0.0.1:5000/restore', formData, {
    headers: formData.getHeaders(),
    responseType: 'arraybuffer'
  });

  const restoredBase64 = Buffer.from(flaskResponse.data).toString('base64');
  const restoredUrl = `data:image/png;base64,${restoredBase64}`;

  // Save to MongoDB
  const photo = new Photo({
    user: req.user._id,
    originalPhotoUrl: `/uploads/${req.file.filename}`,
    restoredPhotoUrl: restoredUrl,
    status: 'restored'
  });

  await photo.save();

  req.flash('success', '✅ Photo restored and saved successfully!');
  res.render('restore', { restoredUrl });
}));

// 🖼️ History page
app.get('/myphotos', isLoggedin, wrapAsync(async (req, res) => {
  const photos = await Photo.find({ user: req.user._id }).sort({ uploadedAt: -1 });
  res.render('history', { photos });
}));

// history delete route
app.delete('/photos/:id', wrapAsync(async (req, res) => {
    await Photo.findByIdAndDelete(req.params.id);
    req.flash('success', 'Photo deleted successfully.');
    res.redirect('/myphotos');
}));



// 📩 Contact form
app.post('/contact', wrapAsync(async (req, res) => {
  const { name, email, subject, message } = req.body;
  await Contact.create({ name, email, subject, message });
  await sendMail({ name, email, subject, message });
  req.flash('success', 'Your message has been sent successfully!');
  res.redirect('/contact');
}));

// demo route
app.get('/demo', (req, res) => {
  res.render('demo', {
    originalUrl: '/images/ui eg original img.jpeg',    // path to your "before" image
    restoredUrl: '/images/ui eg restored img.jpeg',     // path to your "after" image
  });
});


// 🧱 Error handler
app.use((err, req, res, next) => {
  const { statusCode = 500, message = 'Something went wrong' } = err;
  console.error(err.stack);
  res.status(statusCode).render('error', { message });
});

// SERVER START
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
