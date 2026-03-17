const mongoose = require('mongoose');

const logSchema = new mongoose.Schema({
  action: {
    type: String,
    required: true,
    enum: [
      'login', 'logout', 'register', 
      'course_create', 'course_update', 'course_delete',
      'course_publish', 'course_reject',
      'user_create', 'user_update', 'user_delete',
      'profile_update', 'password_change',
      'enrollment', 'completion', 'rating'
    ]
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

// Индексы для быстрого поиска
logSchema.index({ action: 1, timestamp: -1 });
logSchema.index({ userId: 1, timestamp: -1 });
logSchema.index({ userRole: 1, timestamp: -1 });

module.exports = mongoose.model('Log', logSchema);