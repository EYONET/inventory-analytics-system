import express, { Request, Response } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';

dotenv.config();

import authRoutes from './routes/auth.routes';
import productRoutes from './routes/product.routes';
import orderRoutes from './routes/order.routes';
import analyticsRoutes from './routes/analytics.routes';
import staffRoutes from './routes/staff.routes';
import superAdminRoutes from './routes/superAdmin.routes';
import prisma from './config/prisma';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalRateLimiter } from './middleware/rateLimiter';

const app = express();
const PORT = process.env.PORT || 5000;

// ─── Global Middleware ────────────────────────────────────────────────────────

app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Store-Id'],
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// HTTP request logger (compact in production, verbose in development)
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// General rate limiter on all /api/* routes
app.use('/api', generalRateLimiter);

// ─── Health Check ─────────────────────────────────────────────────────────────

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'Retail SaaS Multi-Tenant Engine',
        database: 'connected',
      },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connection failed',
      },
    });
  }
});

// ─── API Routes ───────────────────────────────────────────────────────────────

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/super-admin', superAdminRoutes);

// ─── Error Handling (must be LAST) ───────────────────────────────────────────

app.use(notFoundHandler);
app.use(errorHandler);

// ─── Server Startup ───────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` Retail SaaS Engine running on http://localhost:${PORT}`);
  console.log(` Environment  : ${process.env.NODE_ENV || 'development'}`);
  console.log(` Rate Limiting: Enabled (10 auth / 300 general per min)`);
  console.log(` Error Handler: Centralized (AppError + Zod + Prisma)`);
  console.log(`=======================================================`);
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

const shutdown = async () => {
  console.log('\nGracefully shutting down server...');
  server.close(async () => {
    await prisma.$disconnect();
    console.log('Database connection closed. Process exited.');
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export default app;
