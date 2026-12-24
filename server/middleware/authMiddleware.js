const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { CACHE_TTL_SECONDS, getOrSetCache, touchSession } = require('../utils/cache');

const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized' });
  }

  try {
    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const sessionActive = await touchSession(decoded.id);
    if (sessionActive === false) {
      return res.status(401).json({
        code: 'SESSION_INACTIVE',
        message: 'Session expired due to inactivity',
      });
    }

    req.user = await getOrSetCache(
      `session:user:${decoded.id}`,
      CACHE_TTL_SECONDS,
      () => User.findById(decoded.id).select('-password'),
    );

    if (!req.user) {
      return res.status(401).json({ message: 'User not found' });
    }

    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

const authorizeRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'Forbidden: insufficient role' });
  }
  next();
};

module.exports = { protect, authorizeRoles };
