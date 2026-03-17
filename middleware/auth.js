const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Log = require('../models/Log');

// Middleware для проверки аутентификации
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '') || 
                  req.cookies?.token || 
                  req.query.token;
    
    if (!token) {
      throw new Error();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    const user = await User.findById(decoded.userId);
    
    if (!user) {
      throw new Error();
    }

    req.token = token;
    req.user = user;
    req.userId = user._id;
    req.userRole = user.role;
    
    next();
  } catch (error) {
    res.status(401).json({ 
      error: 'Требуется аутентификация',
      redirect: '/login.html'
    });
  }
};

// Middleware для проверки роли
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Требуется аутентификация' });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Недостаточно прав',
        requiredRoles: roles
      });
    }
    
    next();
  };
};

// Middleware для логирования
const logAction = (action, getDetails = null) => {
  return async (req, res, next) => {
    const oldJson = res.json;
    res.json = function(data) {
      res.locals.responseData = data;
      return oldJson.apply(res, arguments);
    };
    
    res.on('finish', async () => {
      try {
        const details = getDetails ? getDetails(req, res.locals.responseData) : {};
        
        await Log.create({
          action,
          userId: req.user?._id,
          userEmail: req.user?.email,
          userRole: req.user?.role,
          targetId: req.params.id || req.body.id,
          targetType: action.includes('course') ? 'course' : 
                     action.includes('user') ? 'user' : null,
          details,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });
      } catch (error) {
        console.error('Ошибка логирования:', error);
      }
    });
    
    next();
  };
};

module.exports = {
  auth,
  requireRole,
  logAction
};