const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protects routes that require a logged-in user (e.g. dashboard, payment init).
// Reads the JWT from either the httpOnly cookie or the Authorization header,
// so it works for both the server-rendered dashboard and any future API/mobile client.
async function protect(req, res, next) {
  let token;

  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, please log in' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Session invalid or expired, please log in again' });
  }
}

module.exports = { protect };
