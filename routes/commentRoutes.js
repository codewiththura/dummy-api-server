import express from "express";

/**
 * Factory creating Express router for post comment routes.
 * Expected to be mounted at `/api/posts/:postId/comments` with `mergeParams`.
 *
 * @param {object} options
 * @param {Array<object>} options.comments - In-memory comments collection.
 * @param {Array<object>} options.users - In-memory users collection.
 * @param {Function} options.formatComment - Formatter returning comment with `_id`.
 * @param {Function} options.getActiveUserId - Resolves active user ID with fallback.
 * @returns {import("express").Router}
 */
export function createCommentRouter({
  comments,
  users,
  formatComment,
  getActiveUserId,
}) {
  const router = express.Router({ mergeParams: true });

  // GET /api/posts/:postId/comments
  router.get("/", (req, res) => {
    const postId = Number(req.params.postId);
    const postComments = comments.filter((c) => c.postId === postId);
    return res.json(postComments.map(formatComment));
  });

  // POST /api/posts/:postId/comments
  router.post("/", (req, res) => {
    const { body, name, email } = req.body || {};
    if (!body) {
      return res.status(400).json({ error: "Comment body is required" });
    }

    const userId = getActiveUserId(req);
    const user = users.find((u) => u.id === Number(userId));

    const newComment = {
      id: Date.now(),
      postId: Number(req.params.postId),
      userId,
      name: name || (user ? user.name : "Anonymous"),
      email: email || (user ? user.email : "user@example.com"),
      body,
      createdAt: new Date().toISOString(),
    };

    comments.push(newComment);
    return res.status(201).json(formatComment(newComment));
  });

  return router;
}

export default createCommentRouter;
