const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3001;

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Security Middleware
const allowedOrigins = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['http://localhost:5173', 'http://localhost:3000'];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// Body Parsing - Single definition with limits
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Import and use routes
const productRoutes = require('./routes/products')(supabase);
const collectionRoutes = require('./routes/collections')(supabase);
const authRoutes = require('./routes/auth')(supabase);
const reviewRoutes = require('./routes/reviews')(supabase);
const orderRoutes = require('./routes/orders-fixed')(supabase);

app.use('/api/products', productRoutes);
app.use('/api/collections', collectionRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/orders', orderRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(`[ERROR] ${req.method} ${req.url}:`, err.stack);
  
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';
  
  res.status(status).json({
    error: true,
    message: process.env.NODE_ENV === 'production' ? message : err.stack,
    timestamp: new Date().toISOString()
  });
});

app.listen(port, () => {
  console.log(`Backend server is running on http://localhost:${port}`);
});