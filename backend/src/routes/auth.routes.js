import { Router } from 'express';
import passport from '../config/passport.js';
import { env } from '../config/env.js';
import {
  googleCallbackHandler,
  googleUnavailable,
  login,
  logout,
  me,
  signup,
} from '../controllers/auth.controller.js';
import { asyncHandler } from '../lib/http.js';
import { optionalAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.post('/signup', authLimiter, asyncHandler(signup));
router.post('/login', authLimiter, asyncHandler(login));
router.post('/logout', logout);
router.get('/me', optionalAuth, asyncHandler(me));

// Google OAuth is optional. When keys are missing the route explains that and
// sends the browser back to the login page; the frontend hides the button.
router.get('/google', (req, res, next) => {
  if (!env.googleAuthEnabled) {
    googleUnavailable(req, res);
    return;
  }
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
  })(req, res, next);
});

router.get('/google/callback', (req, res, next) => {
  if (!env.googleAuthEnabled) {
    res.redirect(`${env.clientUrl}/login?error=google`);
    return;
  }
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${env.clientUrl}/login?error=google`,
  })(req, res, (error) => {
    if (error) {
      next(error);
      return;
    }
    googleCallbackHandler(req, res);
  });
});

export default router;
