const jwt = require('jsonwebtoken');

// Signs a JWT containing the user's ID. Kept short and stateless -
// no session store needed, which keeps the backend simple for a solo/small project.
function generateToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

module.exports = generateToken;
