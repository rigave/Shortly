import { Router } from 'express';
import { getAnalytics } from '../controllers/analytics.controller.js';
import { asyncHandler } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, asyncHandler(getAnalytics));

export default router;
