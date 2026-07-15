require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb+srv://root:root@cluster0.ordklei.mongodb.net/examportal?appName=Cluster0';

// ─── Middleware ───
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(session({
  secret: process.env.SESSION_SECRET || 'examforge-secret-2024-x9k2',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: MONGO_URI, collectionName: 'sessions', ttl: 86400 }),
  cookie: { maxAge: 86400000, httpOnly: true, sameSite: 'lax' }
}));

// ─── MongoDB Connection ───
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    // Auto-create a default department if none exists to prevent empty dropdowns on initial setup
    mongoose.model('Department').countDocuments().then(count => {
      if(count === 0) mongoose.model('Department').create({ name: 'General' });
    });
  })
  .catch(e => console.error('MongoDB error:', e.message));

// ─── Mongoose Models ───
const departmentSchema = new mongoose.Schema({ name: { type: String, required: true, unique: true } });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'student'], default: 'student' },
  department: { type: String, required: true, default: 'General' },
  studentId: { type: String }, 
  profilePhoto: { type: String }, // Base64 Image
  createdAt: { type: Date, default: Date.now }
});

userSchema.pre('save', async function(next) {
  if (this.isNew && this.role === 'student' && !this.studentId) {
    const count = await mongoose.model('User').countDocuments({ role: 'student' });
    this.studentId = 'ST' + String(count + 1).padStart(4, '0');
  }
  next();
});

const examSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  department: { type: String, default: 'All' },
  duration: { type: Number, required: true, min: 1 },
  passingPercentage: { type: Number, default: 40, min: 0, max: 100 },
  questions: [{
    type: { type: String, enum: ['mcq', 'file'], default: 'mcq' },
    questionText: { type: String, required: true },
    questionFile: { type: String }, 
    options: [{ type: String }],
    correctAnswer: { type: Number, default: 0 },
    marks: { type: Number, default: 1, min: 1 }
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

const submissionSchema = new mongoose.Schema({
  exam: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  answers: [{ 
    questionIndex: Number, 
    selectedAnswer: { type: Number, default: -1 },
    answerFile: { type: String } 
  }],
  score: { type: Number, default: 0 },
  totalMarks: { type: Number, default: 0 },
  percentage: { type: Number, default: 0 },
  passed: { type: Boolean, default: false },
  needsManualGrading: { type: Boolean, default: false }, 
  startedAt: { type: Date, default: Date.now },
  submittedAt: Date,
  timeTaken: Number,
  isSubmitted: { type: Boolean, default: false }
});

const videoSchema = new mongoose.Schema({
  title: { type: String, required: true },
  youtubeUrl: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const messageSchema = new mongoose.Schema({
  subject: { type: String, required: true },
  body: { type: String, required: true },
  toStudent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fromAdmin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt:
