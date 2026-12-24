import { Router } from 'express';
import { env } from '../config/env.js';
import { PRICE, TRIAL_DAYS, TRIAL_LINK_LIMIT } from '../config/constants.js';

const router = Router();

router.get('/config', (req, res) => {
  res.json({
    shortBaseUrl: env.shortBaseUrl,
    shortHost: env.shortHost,
    googleAuthEnabled: env.googleAuthEnabled,
    paymentsMock: env.paymentsMock,
    razorpayConfigured: env.razorpayConfigured,
    price: PRICE,
    trialDays: TRIAL_DAYS,
    trialLinkLimit: TRIAL_LINK_LIMIT,
  });
});

export default router;
