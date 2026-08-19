const mongoose = require('mongoose');

// Establishes the MongoDB connection.
// Mongoose is used because the two collections we need right now (Users, Payments)
// are naturally document-shaped, and Mongoose gives us schema validation
// without the ceremony of a full SQL migration setup.
async function connectDB() {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    console.error(`Database connection failed: ${err.message}`);
    process.exit(1); // fail fast - no point running the server without a DB
  }
}

module.exports = connectDB;
