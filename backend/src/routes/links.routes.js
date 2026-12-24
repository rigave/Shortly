import { Router } from 'express';
import {
  createLink,
  deleteLink,
  listLinks,
  updateLink,
} from '../controllers/links.controller.js';
import { asyncHandler } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import { linkCreateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(listLinks));
router.post('/', linkCreateLimiter, asyncHandler(createLink));
router.patch('/:id', asyncHandler(updateLink));
router.delete('/:id', asyncHandler(deleteLink));

export default router;
