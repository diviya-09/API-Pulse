import { Router } from "express";
import { register, login, demo } from "../controllers/authController.js";
const router = Router();
router.post("/register", register);
router.post("/login", login);
router.post("/demo", demo);
export default router;
