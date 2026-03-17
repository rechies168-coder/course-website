const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  question: {
    type: String,
    required: true
  },
  options: [{
    type: String,
    required: true
  }],
  correctAnswer: {
    type: Number,
    required: true,
    min: 0
  }
});

const testSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  questions: [questionSchema],
  attempts: [{
    userId: mongoose.Schema.Types.ObjectId,
    score: Number,
    maxScore: Number,
    completedAt: Date,
    answers: [{
      questionIndex: Number,
      selectedAnswer: Number,
      isCorrect: Boolean
    }]
  }]
});

const enrollmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  enrolledAt: {
    type: Date,
    default: Date.now
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  lastVisited: Date,
  completed: {
    type: Boolean,
    default: false
  },
  completedAt: Date
});

const courseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  content: {
    type: String,
    required: true
  },
  category: {
    type: String,
    required: true,
    enum: [
      'programming', 'design', 'marketing', 'business', 
      'languages', 'cooking', 'sports', 'music', 
      'photography', 'health', 'science', 'other'
    ],
    default: 'other'
  },
  tags: [{
    type: String,
    trim: true
  }],
  youtubeUrl: String,
  images: [{
    filename: String,
    originalName: String,
    path: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  tests: [testSchema],
  
  // Автор и модерация
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  authorUsername: String,
  
  status: {
    type: String,
    enum: ['draft', 'pending', 'published', 'rejected'],
    default: 'pending'
  },
  moderatorNotes: String,
  moderatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  moderatedAt: Date,
  
  // Статистика
  statistics: {
    views: {
      type: Number,
      default: 0
    },
    enrollments: {
      type: Number,
      default: 0
    },
    avgRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    ratings: [{
      userId: mongoose.Schema.Types.ObjectId,
      rating: Number,
      comment: String,
      createdAt: Date
    }],
    completions: {
      type: Number,
      default: 0
    }
  },
  
  // Подписчики
  enrollments: [enrollmentSchema],
  
  // Даты
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  publishedAt: Date,
  
  // Дополнительно
  difficulty: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    default: 'beginner'
  },
  estimatedTime: Number, // в часах
  isFeatured: {
    type: Boolean,
    default: false
  },
  requirements: [String]
});

// Обновление updatedAt
courseSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  if (this.status === 'published' && !this.publishedAt) {
    this.publishedAt = Date.now();
  }
  next();
});

// Автоматическое обновление username автора
courseSchema.pre('save', async function(next) {
  if (this.isModified('author') || !this.authorUsername) {
    try {
      const User = mongoose.model('User');
      const author = await User.findById(this.author);
      if (author) {
        this.authorUsername = author.username;
      }
    } catch (error) {
      // Игнорируем ошибку при обновлении
    }
  }
  next();
});

module.exports = mongoose.model('Course', courseSchema);