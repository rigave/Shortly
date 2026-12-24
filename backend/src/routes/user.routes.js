import { Router } from 'express';
import {
  getProfile,
  updatePassword,
  updateProfile,
} from '../controllers/user.controller.js';
import { asyncHandler } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.get('/profile', asyncHandler(getProfile));
router.patch('/profile', asyncHandler(updateProfile));
router.patch('/password', asyncHandler(updatePassword));

export default router;
