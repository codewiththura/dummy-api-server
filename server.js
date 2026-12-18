import express from "express";
import cors from "cors";
import { loadEnvFiles } from "./utils/env.js";
import {
  sanitizeUser,
  formatPost as formatPostRecord,
  formatComment,
} from "./utils/formatters.js";
import { createSeedData } from "./data/seedData.js";
import { createUserAuthMiddleware } from "./middleware/auth.js";
import { globalRateLimiter, authRateLimiter } from "./middleware/rateLimiter.js";
import createAuthRouter from "./routes/authRoutes.js";
import createPostRouter from "./routes/postRoutes.js";
import createCommentRouter from "./routes/commentRoutes.js";
import createUserRouter from "./routes/userRoutes.js";
import createUploadRouter from "./routes/uploadRoutes.js";
import formRoutes from "./routes/formRoutes.js";
import defaultStorageService from "./services/storageService.js";

// Automatically load .env.local and .env files for local development
loadEnvFiles();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==========================================
// 1. Rate Limiting
// ==========================================
app.use("/api/", globalRateLimiter);
app.use("/api/auth/login", authRateLimiter);
app.use("/api/auth/register", authRateLimiter);
app.use("/auth/login", authRateLimiter);
app.use("/auth/register", authRateLimiter);

// ==========================================
// 2. In-Memory Database & Session Helpers
// ==========================================
let CURRENT_USER_ID = null;
const { users, posts, comments } = createSeedData();

function getActiveUserId(req) {
  return req?.user?.id || req?.userId || CURRENT_USER_ID || 1;
}

function formatPost(post, currentUserId = CURRENT_USER_ID) {
  return formatPostRecord(post, users, currentUserId);
}

// ==========================================
// 3. Authentication Middleware & Routes
// ==========================================
app.use(createUserAuthMiddleware(users, () => CURRENT_USER_ID));

const authRouter = createAuthRouter({
  users,
  sanitizeUser,
  setCurrentUserId: (id) => {
    CURRENT_USER_ID = id;
  },
  getCurrentUserId: () => CURRENT_USER_ID,
});

// Mounted under both /api/auth and /auth for client and fast testing compatibility
app.use("/api/auth", authRouter);
app.use("/auth", authRouter);

// ==========================================
// 4. Resource Routes (Posts, Comments, Users)
// ==========================================
app.use(
  "/api/posts",
  createPostRouter({
    posts,
    comments,
    storageService: defaultStorageService,
    formatPost,
    getActiveUserId,
    getCurrentUserId: () => CURRENT_USER_ID,
  }),
);

app.use(
  "/api/posts/:postId/comments",
  createCommentRouter({
    comments,
    users,
    formatComment,
    getActiveUserId,
  }),
);

app.use(
  "/api/users",
  createUserRouter({
    users,
    storageService: defaultStorageService,
    sanitizeUser,
  }),
);

// ==========================================
// 5. Photo Uploads & Form Testing Routes
// ==========================================
app.use(
  "/api",
  createUploadRouter({
    users,
    posts,
    storageService: defaultStorageService,
    sanitizeUser,
    formatPost,
    getActiveUserId,
  }),
);

app.use("/api", formRoutes);

// ==========================================
// 6. Start Server
// ==========================================
const server = app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

export {
  app,
  server,
  users,
  posts,
  comments,
  sanitizeUser,
  formatPost,
  formatComment,
  getActiveUserId,
  defaultStorageService,
};
export default app;
