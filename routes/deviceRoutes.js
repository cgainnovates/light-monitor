const express = require('express');
const { checkNumberStatus, getActiveNumbers } = require('../controllers/deviceController');

const router = express.Router();

// NOTE: In production, these should NOT be public - add an API key check
// (see middleware/deviceAuth.js note in README) so random people can't
// scrape your entire user list. Left open here since this part is "static"
// for now per your current build stage.
router.get('/check-number/:phoneNumber', checkNumberStatus);
router.get('/active-numbers', getActiveNumbers);

module.exports = router;
