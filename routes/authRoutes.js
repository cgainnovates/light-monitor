const express = require('express');
const { body } = require('express-validator');
const { register, login, logout } = require('../controllers/authController');

const router = express.Router();

// Validation runs before the controller ever touches the DB -
// cheap sanity checks so bad data never gets that far.
router.post(
  '/register',
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('email').isEmail().withMessage('Valid email required'),
    body('phoneNumber')
      .matches(/^(\+234|0)[789][01]\d{8}$/)
      .withMessage('Enter a valid Nigerian phone number'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  register
);

router.post('/login', login);
router.post('/logout', logout);

module.exports = router;
