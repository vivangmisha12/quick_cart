const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { globalApiLimiter } = require('./middleware/rateLimiter');

const app = express();
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY_HOPS, 10);
app.set('trust proxy', Number.isFinite(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1);

// Whitelisted origins for Web, Mobile APK (Capacitor), and Admin portals
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://localhost',         // Capacitor Android (https scheme)
  'capacitor://localhost',     // Capacitor iOS
  'http://localhost',          // Capacitor fallback
];

// Append any configured production frontend origins from environment variables
if (process.env.FRONTEND_URL) {
  process.env.FRONTEND_URL.split(',').forEach((url) => {
    const trimmed = url.trim().replace(/\/$/, '');
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}
if (process.env.ALLOWED_ORIGINS) {
  process.env.ALLOWED_ORIGINS.split(',').forEach((url) => {
    const trimmed = url.trim().replace(/\/$/, '');
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

// Middleware
app.use(compression({
  threshold: 1024, // Compress responses larger than 1 KB
}));
app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (mobile apps, server-to-server webhooks, curl, postman)
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.trim().replace(/\/$/, '');
    const isAllowed = allowedOrigins.includes(normalizedOrigin) ||
      /^https:\/\/.*\.onrender\.com$/.test(normalizedOrigin) ||
      /^https:\/\/.*\.vercel\.app$/.test(normalizedOrigin);

    if (isAllowed) {
      return callback(null, true);
    }

    console.warn(`[CORS Blocked] Unauthorized origin attempted access: ${origin}`);
    return callback(new Error(`CORS Error: Origin ${origin} not allowed by Access-Control-Allow-Origin`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Razorpay-Signature'],
  exposedHeaders: ['RateLimit', 'RateLimit-Policy', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After'],
}));
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    if (req.originalUrl && req.originalUrl.includes('/razorpay/webhook')) {
      req.rawBody = buf.toString('utf8');
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static file hosting for uploads and category images
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use('/category-images', express.static(path.join(__dirname, '../../frontend/public/category-images')));

// Cached MongoDB Connection for Serverless & Long-running instances
let cachedConnection = null;

const connectDB = async () => {
  if (mongoose.connection.readyState >= 1) {
    return mongoose.connection;
  }
  if (!process.env.MONGODB_URI) {
    console.warn('⚠️ MONGODB_URI is not set in environment variables');
    return null;
  }
  if (!cachedConnection) {
    cachedConnection = mongoose.connect(process.env.MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    }).then((conn) => {
      console.log('MongoDB connected successfully');
      return conn;
    }).catch((err) => {
      cachedConnection = null;
      console.error('MongoDB connection error:', err.message);
      throw err;
    });
  }
  return cachedConnection;
};

// Database connection middleware
app.use(async (req, res, next) => {
  try {
    if (process.env.MONGODB_URI && mongoose.connection.readyState < 1) {
      await connectDB();
    }
    next();
  } catch (err) {
    console.error('Database connection failed on request:', err.message);
    res.status(503).json({
      message: 'Database connection failed. Please ensure MONGODB_URI is valid in environment variables.',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// Health check endpoint
app.get(['/api/health', '/health'], (req, res) => {
  res.json({
    status: 'ok',
    service: 'Progicart Backend API',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'connecting/disconnected',
    timestamp: new Date().toISOString()
  });
});

// Base API route
app.get(['/api', '/'], (req, res) => {
  res.json({
    message: '⚡ Welcome to Progicart API',
    version: '1.0.0',
    documentation: 'Everything delivered in 10 minutes'
  });
});

// Apply baseline DoS rate limiting across API and unprefixed endpoints
app.use(globalApiLimiter);

// Register routes (both with and without /api prefix for maximum Vercel rewrite compatibility)
const registerRoutes = (prefix = '') => {
  app.use(`${prefix}/auth`, require('./routes/auth'));
  app.use(`${prefix}/products`, require('./routes/products'));
  app.use(`${prefix}/cart`, require('./routes/cart'));
  app.use(`${prefix}/orders`, require('./routes/orders'));
  app.use(`${prefix}/categories`, require('./routes/categories'));
  app.use(`${prefix}/users`, require('./routes/users'));
  app.use(`${prefix}/banners`, require('./routes/banners'));
  app.use(`${prefix}/location`, require('./routes/location'));
};

registerRoutes('/api');
registerRoutes('');

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({ 
    message: 'Internal Server Error', 
    error: process.env.NODE_ENV === 'development' ? err.message : undefined 
  });
});

module.exports = { app, connectDB };

