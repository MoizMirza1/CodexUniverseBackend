import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import apiRoutes from './routes';
import { errorHandler } from './middleware/error.middleware';
import { apiRateLimiter } from './middleware/rateLimit.middleware';

const app = express();

const allowedOrigins = env.FRONTEND_URL.split(',').map((o) => o.trim());

app.set('trust proxy', 1);
app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);

      const isExplicitlyAllowed = allowedOrigins.includes(origin);
      const isLocalSubdomain = /^http:\/\/([a-z0-9-]+\.)?localhost:\d+$/.test(origin);
      const isVercelPreview = /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin);
      const isCodexSubdomain = /^https:\/\/([a-z0-9-]+\.)?codexuniverse\.com$/.test(origin);

      if (isExplicitlyAllowed || isLocalSubdomain || isVercelPreview || isCodexSubdomain) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use('/api/v1', apiRateLimiter, apiRoutes);

app.use(errorHandler);

export default app;
