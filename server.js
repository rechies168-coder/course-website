require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(cors());

// Настройка загрузки файлов
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadDir = 'uploads/';
    
    if (file.fieldname === 'avatar') {
      uploadDir += 'avatars/';
    } else if (file.fieldname === 'images') {
      uploadDir += 'course-images/';
    }
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Неверный тип файла. Разрешены только изображения.'), false);
    }
  }
});

// Подключение к MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/course_platform', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('✅ MongoDB подключена');
}).catch(err => {
  console.error('❌ Ошибка MongoDB:', err);
});

// Схема пользователя
const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3
  },
  fullName: {
    type: String,
    trim: true
  },
  avatar: {
    type: String,
    default: '/uploads/avatars/default.svg'
  },
  bio: {
    type: String,
    maxlength: 500
  },
  role: {
    type: String,
    enum: ['user', 'admin', 'moderator'],
    default: 'user'
  },
  preferences: {
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light'
    },
    notifications: {
      email: {
        type: Boolean,
        default: true
      },
      courseUpdates: {
        type: Boolean,
        default: true
      }
    }
  },
  statistics: {
    coursesCreated: {
      type: Number,
      default: 0
    },
    coursesEnrolled: {
      type: Number,
      default: 0
    },
    totalVisits: {
      type: Number,
      default: 0
    },
    lastLogin: Date
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Хэширование пароля
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.generateAuthToken = function() {
  return jwt.sign(
    { 
      userId: this._id, 
      email: this.email, 
      role: this.role,
      username: this.username 
    },
    process.env.JWT_SECRET || 'secret',
    { expiresIn: '7d' }
  );
};

const User = mongoose.model('User', userSchema);

// Схема курса с модерацией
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
    isCover: { // Добавляем флаг обложки
      type: Boolean,
      default: false
    }
  }],
  tests: [{
    title: String,
    questions: [{
      question: String,
      options: [String],
      correctAnswer: Number
    }]
  }],
  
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
  publishedAt: Date,
  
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
    completions: {
      type: Number,
      default: 0
    }
  },
  
  enrollments: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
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
    completed: {
      type: Boolean,
      default: false
    },
    completedAt: Date
  }],
  
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  difficulty: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    default: 'beginner'
  },
  estimatedTime: Number
});

const Course = mongoose.model('Course', courseSchema);

// Схема логов
const logSchema = new mongoose.Schema({
  action: {
    type: String,
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  userEmail: String,
  userRole: String,
  targetId: mongoose.Schema.Types.ObjectId,
  targetType: String,
  details: mongoose.Schema.Types.Mixed,
  ipAddress: String,
  userAgent: String,
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const Log = mongoose.model('Log', logSchema);

// Middleware для проверки аутентификации
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '') || 
                  req.cookies?.token || 
                  req.query.token;
    
    if (!token) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    const user = await User.findById(decoded.userId);
    
    if (!user) {
      return res.status(401).json({ error: 'Пользователь не найден' });
    }
    
    req.user = user;
    req.token = token;
    req.userId = user._id;
    req.userRole = user.role;
    
    next();
  } catch (error) {
    res.status(401).json({ error: 'Неверный токен' });
  }
};

// Middleware для проверки роли
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    next();
  };
};

// Создание дефолтного аватара SVG
const createDefaultAvatar = () => {
  const avatarsDir = path.join(__dirname, 'uploads', 'avatars');
  const defaultAvatarPath = path.join(avatarsDir, 'default.svg');
  
  if (!fs.existsSync(avatarsDir)) {
    fs.mkdirSync(avatarsDir, { recursive: true });
  }
  
  if (!fs.existsSync(defaultAvatarPath)) {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="200" height="200" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
  <circle cx="100" cy="100" r="100" fill="#4a6fa5"/>
  <circle cx="100" cy="80" r="40" fill="white"/>
  <path d="M100 120 C60 120, 50 180, 100 180 C150 180, 140 120, 100 120" fill="white"/>
</svg>`;
    
    fs.writeFileSync(defaultAvatarPath, svg);
    console.log('✅ Создан дефолтный аватар');
  }
};

// API маршруты

// Регистрация
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, username, fullName } = req.body;
    
    const existingUser = await User.findOne({ 
      $or: [{ email }, { username }] 
    });
    
    if (existingUser) {
      return res.status(400).json({ 
        error: 'Пользователь с таким email или username уже существует' 
      });
    }
    
    const user = new User({
      email,
      password,
      username,
      fullName,
      avatar: '/uploads/avatars/default.svg' // Явно устанавливаем дефолтный аватар
    });
    
    await user.save();
    
    const token = user.generateAuthToken();
    
    await Log.create({
      action: 'register',
      userEmail: email,
      userRole: 'user',
      details: { username }
    });
    
    res.status(201).json({
      message: 'Регистрация успешна',
      user: {
        id: user._id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        avatar: user.avatar
      },
      token
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Вход
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }
    
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }
    
    user.statistics.lastLogin = new Date();
    user.statistics.totalVisits += 1;
    await user.save();
    
    const token = user.generateAuthToken();
    
    await Log.create({
      action: 'login',
      userId: user._id,
      userEmail: user.email,
      userRole: user.role,
      ipAddress: req.ip
    });
    
    res.json({
      message: 'Вход выполнен успешно',
      user: {
        id: user._id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        avatar: user.avatar,
        preferences: user.preferences
      },
      token
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Информация о текущем пользователе
app.get('/api/auth/me', auth, async (req, res) => {
  try {
    // Если у пользователя нет аватара или путь неверный, устанавливаем дефолтный
    if (!req.user.avatar || !req.user.avatar.includes('/uploads/avatars/')) {
      req.user.avatar = '/uploads/avatars/default.svg';
      await req.user.save();
    }
    
    res.json({
      user: {
        id: req.user._id,
        email: req.user.email,
        username: req.user.username,
        fullName: req.user.fullName,
        role: req.user.role,
        avatar: req.user.avatar,
        bio: req.user.bio,
        preferences: req.user.preferences,
        statistics: req.user.statistics
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Профиль пользователя
app.get('/api/users/profile/:username', async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username })
      .select('-password');
    
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }
    
    // Проверяем аватар
    if (!user.avatar || !user.avatar.includes('/uploads/avatars/')) {
      user.avatar = '/uploads/avatars/default.svg';
    }
    
    const courses = await Course.find({ 
      author: user._id,
      status: 'published' 
    }).select('title description category statistics images createdAt');
    
    res.json({
      user,
      courses,
      stats: {
        totalCourses: courses.length,
        totalEnrollments: courses.reduce((sum, course) => sum + course.statistics.enrollments, 0),
        totalViews: courses.reduce((sum, course) => sum + course.statistics.views, 0)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Обновление профиля
app.put('/api/users/profile', auth, upload.single('avatar'), async (req, res) => {
  try {
    // Обновляем поля
    if (req.body.username) req.user.username = req.body.username;
    if (req.body.fullName) req.user.fullName = req.body.fullName;
    if (req.body.bio !== undefined) req.user.bio = req.body.bio;
    
    if (req.body.preferences) {
      try {
        req.user.preferences = JSON.parse(req.body.preferences);
      } catch (e) {
        req.user.preferences = req.body.preferences;
      }
    }
    
    // Обновляем аватар
    if (req.file) {
      req.user.avatar = `/uploads/avatars/${req.file.filename}`;
    }
    
    await req.user.save();
    
    await Log.create({
      action: 'profile_update',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      details: { updatedFields: Object.keys(req.body) }
    });
    
    res.json({
      message: 'Профиль обновлен',
      user: {
        id: req.user._id,
        username: req.user.username,
        fullName: req.user.fullName,
        avatar: req.user.avatar,
        bio: req.user.bio,
        preferences: req.user.preferences
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Смена пароля
app.post('/api/users/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    const isMatch = await req.user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Текущий пароль неверен' });
    }
    
    req.user.password = newPassword;
    await req.user.save();
    
    await Log.create({
      action: 'password_change',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role
    });
    
    res.json({ message: 'Пароль успешно изменен' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Курсы
app.get('/api/courses', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 12, 
      category, 
      search, 
      author, 
      status = 'published',
      sort = '-createdAt' 
    } = req.query;
    
    const query = { status: 'published' }; // Показываем только опубликованные
    
    if (category && category !== 'all') {
      query.category = category;
    }
    
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $regex: search, $options: 'i' } },
        { authorUsername: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (author) {
      const user = await User.findOne({ username: author });
      if (user) {
        query.author = user._id;
      }
    }
    
    const skip = (page - 1) * limit;
    
    const courses = await Course.find(query)
      .populate('author', 'username avatar')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .select('-content -tests.questions.correctAnswer');
    
    const total = await Course.countDocuments(query);
    
    res.json({
      courses,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Курсы на модерации (для админа/модератора)
app.get('/api/courses/pending', auth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const courses = await Course.find({ status: 'pending' })
      .populate('author', 'username email avatar')
      .sort('-createdAt');
    
    res.json({ courses });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Получить курс по ID
app.get('/api/courses/:id', async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('author', 'username fullName avatar bio');
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Увеличиваем счетчик просмотров
    course.statistics.views += 1;
    await course.save();
    
    // Ищем обложку (первое изображение с isCover: true или первое изображение)
    const coverImage = course.images.find(img => img.isCover) || course.images[0];
    
    res.json({ 
      course,
      coverImage: coverImage || null
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Получить курс для редактирования (с правильными ответами)
app.get('/api/courses/:id/edit', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    if (!course.author.equals(req.user._id) && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    res.json({ course });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Статистика курса
app.get('/api/courses/:id/stats', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('enrollments.userId', 'username');
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    if (!course.author.equals(req.user._id) && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    // Статистика по прогрессу
    const progressStats = {
      notStarted: course.enrollments.filter(e => e.progress === 0).length,
      inProgress: course.enrollments.filter(e => e.progress > 0 && e.progress < 100).length,
      completed: course.enrollments.filter(e => e.progress === 100).length
    };
    
    // Средний прогресс
    const avgProgress = course.enrollments.length > 0
      ? course.enrollments.reduce((sum, e) => sum + e.progress, 0) / course.enrollments.length
      : 0;
    
    res.json({
      basicStats: course.statistics,
      enrollmentStats: {
        total: course.enrollments.length,
        ...progressStats,
        avgProgress: Math.round(avgProgress)
      },
      recentEnrollments: course.enrollments
        .sort((a, b) => new Date(b.enrolledAt) - new Date(a.enrolledAt))
        .slice(0, 10)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Создать курс
app.post('/api/courses', auth, upload.array('images', 10), async (req, res) => {
  try {
    const courseData = req.body;
    
    // Подготовка изображений с учетом обложки
    const images = req.files ? req.files.map((file, index) => ({
      filename: file.filename,
      originalName: file.originalname,
      path: `/uploads/course-images/${file.filename}`,
      isCover: index === 0 // Первое изображение - обложка по умолчанию
    })) : [];
    
    let tests = [];
    if (courseData.tests) {
      try {
        tests = JSON.parse(courseData.tests);
      } catch (e) {
        tests = courseData.tests;
      }
    }
    
    const course = new Course({
      title: courseData.title,
      description: courseData.description,
      content: courseData.content,
      category: courseData.category || 'other',
      tags: courseData.tags ? courseData.tags.split(',').map(tag => tag.trim()).filter(tag => tag) : [],
      youtubeUrl: courseData.youtubeUrl,
      images: images,
      tests: tests,
      author: req.user._id,
      authorUsername: req.user.username,
      difficulty: courseData.difficulty || 'beginner',
      estimatedTime: courseData.estimatedTime ? parseInt(courseData.estimatedTime) : null,
      status: req.user.role === 'admin' ? 'published' : 'pending' // Админы могут публиковать сразу
    });
    
    await course.save();
    
    // Обновляем статистику пользователя
    req.user.statistics.coursesCreated += 1;
    await req.user.save();
    
    await Log.create({
      action: 'course_create',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: course._id,
      targetType: 'course',
      details: { 
        title: course.title,
        status: course.status,
        imagesCount: images.length
      }
    });
    
    res.status(201).json({ 
      message: req.user.role === 'admin' ? 'Курс создан и опубликован' : 'Курс отправлен на модерацию',
      course,
      requiresModeration: req.user.role !== 'admin'
    });
  } catch (error) {
    console.error('Ошибка создания курса:', error);
    res.status(500).json({ error: error.message });
  }
});

// Обновить курс
app.put('/api/courses/:id', auth, upload.array('images', 10), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    const isAuthor = course.author.equals(req.user._id);
    const isAdminOrModerator = req.user.role === 'admin' || req.user.role === 'moderator';
    
    if (!isAuthor && !isAdminOrModerator) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    const courseData = req.body;
    
    // Сохраняем старые значения для логирования
    const oldStatus = course.status;
    const oldTitle = course.title;
    
    // Обновляем поля
    course.title = courseData.title || course.title;
    course.description = courseData.description || course.description;
    course.content = courseData.content || course.content;
    course.category = courseData.category || course.category;
    course.tags = courseData.tags ? courseData.tags.split(',').map(tag => tag.trim()).filter(tag => tag) : course.tags;
    course.youtubeUrl = courseData.youtubeUrl || course.youtubeUrl;
    course.difficulty = courseData.difficulty || course.difficulty;
    course.estimatedTime = courseData.estimatedTime ? parseInt(courseData.estimatedTime) : course.estimatedTime;
    
    if (courseData.tests) {
      try {
        course.tests = JSON.parse(courseData.tests);
      } catch (e) {
        course.tests = courseData.tests;
      }
    }
    
    // Добавляем новые изображения
    if (req.files && req.files.length > 0) {
      const newImages = req.files.map(file => ({
        filename: file.filename,
        originalName: file.originalname,
        path: `/uploads/course-images/${file.filename}`,
        isCover: false // Новые изображения не являются обложкой по умолчанию
      }));
      course.images.push(...newImages);
    }
    
    // Если автор редактирует опубликованный курс - отправляем на модерацию
    if (isAuthor && course.status === 'published') {
      course.status = 'pending';
      course.moderatorNotes = 'Курс отправлен на повторную модерацию после редактирования';
    }
    
    await course.save();
    
    await Log.create({
      action: 'course_update',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: course._id,
      targetType: 'course',
      details: {
        oldTitle,
        newTitle: course.title,
        oldStatus,
        newStatus: course.status,
        editedBy: req.user.role
      }
    });
    
    res.json({ 
      message: 'Курс обновлен', 
      course,
      requiresModeration: isAuthor && oldStatus === 'published'
    });
  } catch (error) {
    console.error('Ошибка обновления курса:', error);
    res.status(500).json({ error: error.message });
  }
});

// Установить обложку курса
app.post('/api/courses/:id/cover', auth, async (req, res) => {
  try {
    const { imageIndex } = req.body;
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    if (!course.author.equals(req.user._id) && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    // Сбрасываем все isCover
    course.images.forEach(img => {
      img.isCover = false;
    });
    
    // Устанавливаем выбранную обложку
    if (course.images[imageIndex]) {
      course.images[imageIndex].isCover = true;
    }
    
    await course.save();
    
    res.json({ 
      message: 'Обложка обновлена',
      coverImage: course.images[imageIndex]
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Модерация курса
app.post('/api/admin/courses/:id/moderate', auth, requireRole('admin', 'moderator'), async (req, res) => {
  try {
    const { action, notes } = req.body;
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Некорректное действие' });
    }
    
    const oldStatus = course.status;
    
    if (action === 'approve') {
      course.status = 'published';
      course.publishedAt = new Date();
    } else {
      course.status = 'rejected';
    }
    
    course.moderatorNotes = notes;
    course.moderatedBy = req.user._id;
    course.moderatedAt = new Date();
    
    await course.save();
    
    await Log.create({
      action: action === 'approve' ? 'course_publish' : 'course_reject',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: course._id,
      targetType: 'course',
      details: {
        action,
        oldStatus,
        newStatus: course.status,
        moderator: req.user.username,
        notes: notes || 'Без примечаний'
      }
    });
    
    res.json({ 
      message: `Курс ${action === 'approve' ? 'одобрен' : 'отклонен'}`,
      course 
    });
  } catch (error) {
    console.error('Ошибка модерации:', error);
    res.status(500).json({ error: error.message });
  }
});

// Удалить изображение курса
app.delete('/api/courses/:id/image/:imageId', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    if (!course.author.equals(req.user._id) && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    const imageIndex = course.images.findIndex(img => 
      img._id.toString() === req.params.imageId || 
      img.filename === req.params.imageId
    );
    
    if (imageIndex === -1) {
      return res.status(404).json({ error: 'Изображение не найдено' });
    }
    
    const image = course.images[imageIndex];
    
    // Удаляем файл
    const filePath = path.join(__dirname, image.path);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    
    // Удаляем из массива
    course.images.splice(imageIndex, 1);
    
    // Если удалили обложку и есть другие изображения, делаем первое обложкой
    if (image.isCover && course.images.length > 0) {
      course.images[0].isCover = true;
    }
    
    await course.save();
    
    res.json({ 
      message: 'Изображение удалено',
      images: course.images
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Удалить курс
app.delete('/api/courses/:id', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка прав
    const isAuthor = course.author.equals(req.user._id);
    const isAdmin = req.user.role === 'admin';
    
    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    
    // Удаление изображений
    course.images.forEach(image => {
      const filePath = path.join(__dirname, image.path);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });
    
    await course.deleteOne();
    
    await Log.create({
      action: 'course_delete',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: req.params.id,
      targetType: 'course',
      details: {
        title: course.title,
        author: course.authorUsername
      }
    });
    
    res.json({ message: 'Курс удален' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Подписка на курс
app.post('/api/courses/:id/enroll', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Проверка статуса курса
    if (course.status !== 'published') {
      return res.status(400).json({ error: 'Курс недоступен для подписки' });
    }
    
    // Проверяем уже подписан
    const alreadyEnrolled = course.enrollments.some(
      enrollment => enrollment.userId && enrollment.userId.equals(req.user._id)
    );
    
    if (alreadyEnrolled) {
      return res.status(400).json({ error: 'Вы уже подписаны на этот курс' });
    }
    
    // Добавляем подписку
    course.enrollments.push({
      userId: req.user._id,
      enrolledAt: new Date()
    });
    
    course.statistics.enrollments += 1;
    await course.save();
    
    // Обновляем статистику пользователя
    req.user.statistics.coursesEnrolled += 1;
    await req.user.save();
    
    await Log.create({
      action: 'enrollment',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: course._id,
      targetType: 'course',
      details: { title: course.title }
    });
    
    res.json({ message: 'Вы успешно подписались на курс' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Завершение курса
app.post('/api/courses/:id/complete', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({ error: 'Курс не найден' });
    }
    
    // Находим подписку пользователя
    const enrollment = course.enrollments.find(
      e => e.userId && e.userId.equals(req.user._id)
    );
    
    if (!enrollment) {
      return res.status(400).json({ error: 'Вы не подписаны на этот курс' });
    }
    
    // Помечаем как завершенный
    enrollment.progress = 100;
    enrollment.completed = true;
    enrollment.completedAt = new Date();
    
    course.statistics.completions += 1;
    await course.save();
    
    await Log.create({
      action: 'completion',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: course._id,
      targetType: 'course',
      details: { title: course.title }
    });
    
    res.json({ message: 'Курс отмечен как пройденный' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Админ статистика
app.get('/api/admin/stats', auth, requireRole('admin'), async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [
      totalUsers,
      totalCourses,
      pendingCourses,
      todayLogins
    ] = await Promise.all([
      User.countDocuments(),
      Course.countDocuments(),
      Course.countDocuments({ status: 'pending' }),
      Log.countDocuments({
        action: 'login',
        timestamp: { $gte: today }
      })
    ]);
    
    const recentLogs = await Log.find()
      .populate('userId', 'username email')
      .sort('-timestamp')
      .limit(10)
      .lean();
    
    const categoryStats = await Course.aggregate([
      { $match: { status: 'published' } },
      { $group: { 
        _id: '$category', 
        count: { $sum: 1 },
        totalViews: { $sum: '$statistics.views' },
        totalEnrollments: { $sum: '$statistics.enrollments' }
      }},
      { $sort: { count: -1 } }
    ]);
    
    res.json({
      stats: {
        totalUsers,
        totalCourses,
        pendingCourses,
        todayLogins
      },
      recentLogs,
      categoryStats
    });
  } catch (error) {
    console.error('Ошибка статистики:', error);
    res.status(500).json({ error: error.message });
  }
});

// Пользователи для админа
app.get('/api/admin/users', auth, requireRole('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role } = req.query;
    const skip = (page - 1) * limit;
    
    const query = {};
    
    if (role && role !== 'all') {
      query.role = role;
    }
    
    if (search) {
      query.$or = [
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } }
      ];
    }
    
    const users = await User.find(query)
      .select('-password')
      .sort('-createdAt')
      .skip(skip)
      .limit(parseInt(limit))
      .lean();
    
    // Проверяем аватары
    users.forEach(user => {
      if (!user.avatar || !user.avatar.includes('/uploads/avatars/')) {
        user.avatar = '/uploads/avatars/default.svg';
      }
    });
    
    const total = await User.countDocuments(query);
    
    res.json({
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Обновление пользователя админом
app.put('/api/admin/users/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }
    
    // Нельзя изменить роль самому себе
    if (user._id.equals(req.user._id) && req.body.role && req.body.role !== user.role) {
      return res.status(400).json({ error: 'Нельзя изменить свою роль' });
    }
    
    if (req.body.role) {
      user.role = req.body.role;
    }
    
    await user.save();
    
    await Log.create({
      action: 'user_update',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: user._id,
      targetType: 'user',
      details: {
        updatedBy: req.user.username,
        updatedFields: req.body
      }
    });
    
    res.json({ 
      message: 'Пользователь обновлен', 
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        avatar: user.avatar
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Удаление пользователя админом
app.delete('/api/admin/users/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }
    
    // Нельзя удалить самого себя
    if (user._id.equals(req.user._id)) {
      return res.status(400).json({ error: 'Нельзя удалить свой аккаунт' });
    }
    
    // Удаляем курсы пользователя
    const courses = await Course.find({ author: user._id });
    for (const course of courses) {
      course.images.forEach(image => {
        const filePath = path.join(__dirname, image.path);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      });
      await course.deleteOne();
    }
    
    await user.deleteOne();
    
    await Log.create({
      action: 'user_delete',
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: req.user.role,
      targetId: user._id,
      targetType: 'user',
      details: {
        deletedUser: user.username,
        deletedCourses: courses.length
      }
    });
    
    res.json({ 
      message: 'Пользователь и его курсы удалены',
      deletedCourses: courses.length 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Логи системы
app.get('/api/admin/logs', auth, requireRole('admin'), async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 50, 
      action, 
      startDate, 
      endDate, 
      search 
    } = req.query;
    const skip = (page - 1) * limit;
    
    const query = {};
    
    if (action && action !== 'all') {
      query.action = action;
    }
    
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) {
        query.timestamp.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.timestamp.$lte = end;
      }
    }
    
    if (search) {
      query.$or = [
        { userEmail: { $regex: search, $options: 'i' } },
        { action: { $regex: search, $options: 'i' } },
        { 'details.title': { $regex: search, $options: 'i' } },
        { 'details.username': { $regex: search, $options: 'i' } }
      ];
    }
    
    const logs = await Log.find(query)
      .populate('userId', 'username email')
      .sort('-timestamp')
      .skip(skip)
      .limit(parseInt(limit))
      .lean();
    
    const total = await Log.countDocuments(query);
    
    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Ошибка загрузки логов:', error);
    res.status(500).json({ error: error.message });
  }
});

// Фикс аватаров для существующих пользователей
app.get('/api/fix-avatars', auth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find({
      $or: [
        { avatar: { $exists: false } },
        { avatar: null },
        { avatar: '' },
        { avatar: { $not: /\/uploads\/avatars\// } }
      ]
    });
    
    let fixed = 0;
    for (const user of users) {
      user.avatar = '/uploads/avatars/default.svg';
      await user.save();
      fixed++;
    }
    
    res.json({ 
      message: `Исправлено ${fixed} аватаров`,
      fixed 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Страницы
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

app.get('/profile/:username', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/course/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'course.html'));
});

app.get('/create-course', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'create-course.html'));
});

app.get('/edit-course/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'edit-course.html'));
});

// Создаем папки и дефолтный аватар при запуске
const createDirectories = () => {
  const dirs = [
    'uploads',
    'uploads/avatars',
    'uploads/course-images'
  ];
  
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
  
  createDefaultAvatar();
};

// Создаем первого админа если нет пользователей
const createFirstAdmin = async () => {
  const count = await User.countDocuments();
  if (count === 0) {
    const admin = new User({
      email: 'admin@example.com',
      password: 'admin123',
      username: 'admin',
      fullName: 'Администратор',
      role: 'admin',
      avatar: '/uploads/avatars/default.svg'
    });
    await admin.save();
    console.log('👑 Создан администратор по умолчанию');
    console.log('📧 Email: admin@example.com');
    console.log('🔑 Пароль: admin123');
    console.log('👤 Аватар: дефолтный SVG');
  }
};
// Добавьте в server.js перед запуском сервера
app.get('/api/status', (req, res) => {
  res.json({ 
    status: 'ok', 
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// Запуск сервера
app.listen(PORT, async () => {
  createDirectories();
  await createFirstAdmin();
  console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
  console.log(`👑 Админ панель: http://localhost:${PORT}/admin`);
  console.log(`👤 Авторизация: http://localhost:${PORT}/login`);
  console.log(`🛠️  Фикс аватаров: http://localhost:${PORT}/api/fix-avatars (требуется токен админа)`);
});