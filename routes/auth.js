import express from 'express';
import { auth } from '../middlewares/auth.js'; 

//const express = require("express");
//const router = express.Router();
//import express from 'express';
import { body } from 'express-validator';

import {
  register,
  login,
  refresh,
  logout,
  me,
  updateMe,
  changePassword,
  forgotPassword,
  resetPassword,
  verifyEmail
} from '../controllers/authController.js';


const router = express.Router();


//1.Register
router.post('/register', [
  body('email').isEmail(),
  body('username').notEmpty(),
  body('password').isLength({ min: 6 }),
  body('name').optional().isString(),
], register);

//2.Login
router.post('/login', [
  body('identifier').notEmpty(),
  body('password').notEmpty(),
], login);


//3.Refresh
router.post('/refresh', refresh);

//4.Logout
router.post('/logout', logout);

//5.get profileData
router.get('/me', auth, me);


//6.updateDetails
router.patch('/me', auth, updateMe);

//7.Change password
router.patch('/password', auth, changePassword);

//8.Forgot password
router.post('/forgot-password', forgotPassword);

//9.Reset password
router.post('/reset-password', resetPassword);

//10.Verify email
router.post('/verify-email', verifyEmail);





export default router;

//module.exports = router;
