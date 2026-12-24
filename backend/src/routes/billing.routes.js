import { Router } from 'express';
import {
  cancelSubscription,
  createCheckout,
  getBilling,
  verifyPayment,
} from '../controllers/billing.controller.js';
import { asyncHandler } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Note: POST /api/billing/webhook is mounted in app.js before the JSON parser
// so the raw body can be verified against the Razorpay signature.
router.use(requireAuth);

router.get('/', asyncHandler(getBilling));
router.post('/checkout', asyncHandler(createCheckout));
router.post('/verify', asyncHandler(verifyPayment));
router.post('/cancel', asyncHandler(cancelSubscription));

export default router;
