import express from "express";

/**
 * Removes all comments belonging to a deleted post in place,
 * keeping the shared `comments` array reference intact.
 *
 * @param {Array<object>} comments
 * @param {number} postId
 */
function deleteCommentsForPost(comments, postId) {
  for (let i = comments.length - 1; i >= 0; i -= 1) {
    if (comments[i].postId === postId) {
      comments.splice(i, 1);
    }
  }
}

/**
 * Factory creating Express router for post CRUD, archive, like, and save routes.
 *
 * @param {object} options
 * @param {Array<object>} options.posts - In-memory posts collection.
 * @param {Array<object>} options.comments - In-memory comments collection.
 * @param {object} options.storageService - Storage service for cleaning up blobs.
 * @param {Function} options.formatPost - Formatter returning post with `_id` and populated `author`.
 * @param {Function} options.getActiveUserId - Resolves active user ID with fallback.
 * @param {Function} options.getCurrentUserId - Returns current session user ID (or null).
 * @returns {import("express").Router}
 */
export function createPostRouter({
  posts,
  comments,
  storageService,
  formatPost,
  getActiveUserId,
  getCurrentUserId,
}) {
  const router = express.Router();

  const resolveViewerId = (req) =>
    req.user?.id || req.userId || getCurrentUserId();

  const findPostIndex = (idParam) =>
    posts.findIndex((p) => p.id === Number(idParam));

  const findPostOr404 = (req, res) => {
    const post = posts.find((p) => p.id === Number(req.params.id));
    if (!post) {
      res.status(404).json({ error: "Post not found" });
      return null;
    }
    return post;
  };

  const isOwner = (post, userId) => Number(post.userId) === Number(userId);

  // GET /api/posts
  router.get("/", (req, res) => {
    const currentUserId = resolveViewerId(req);
    const requestedUserId = req.query.userId ? Number(req.query.userId) : null;
    const isArchivedQuery =
      req.query.archived === "true" ||
      req.query.isArchived === "true" ||
      req.query.includeArchived === "true";

    let filtered = posts;

    if (requestedUserId) {
      filtered = filtered.filter((p) => Number(p.userId) === requestedUserId);
    }

    // Archived posts are private to the logged-in author
    if (isArchivedQuery) {
      filtered = filtered.filter(
        (p) =>
          Boolean(p.isArchived) && Number(p.userId) === Number(currentUserId),
      );
    } else {
      filtered = filtered.filter((p) => !p.isArchived);
    }

    const viewerForFormat = requestedUserId || currentUserId;
    return res.json(filtered.map((p) => formatPost(p, viewerForFormat)));
  });

  // GET /api/posts/:id
  router.get("/:id", (req, res) => {
    const post = findPostOr404(req, res);
    if (!post) return;

    const currentUserId = resolveViewerId(req);
    if (post.isArchived && !isOwner(post, currentUserId)) {
      return res
        .status(403)
        .json({ error: "Archived post can only be viewed by its author" });
    }

    return res.json(formatPost(post, currentUserId));
  });

  // POST /api/posts
  router.post("/", (req, res) => {
    const { title, body, imageUrl } = req.body || {};
    if (!title) {
      return res.status(400).json({ error: "Title is required" });
    }

    const currentUserId = getActiveUserId(req);
    const now = new Date().toISOString();
    const newPost = {
      id: Date.now(),
      userId: currentUserId,
      title,
      body: body || "",
      imageUrl: imageUrl || `https://picsum.photos/seed/${Date.now()}/600/350`,
      likes: [],
      likesCount: 0,
      savedBy: [],
      isSaved: false,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    posts.unshift(newPost);
    return res.status(201).json(formatPost(newPost, currentUserId));
  });

  // PUT /api/posts/:id
  router.put("/:id", (req, res) => {
    const post = findPostOr404(req, res);
    if (!post) return;

    const currentUserId = getActiveUserId(req);
    if (!isOwner(post, currentUserId)) {
      return res
        .status(403)
        .json({ error: "Unauthorized: You can only edit your own posts" });
    }

    const { title, body, imageUrl, isArchived } = req.body || {};
    if (title !== undefined) post.title = title;
    if (body !== undefined) post.body = body;
    if (imageUrl !== undefined) post.imageUrl = imageUrl;
    if (isArchived !== undefined) post.isArchived = Boolean(isArchived);

    post.updatedAt = new Date().toISOString();
    return res.json(formatPost(post, currentUserId));
  });

  // POST /api/posts/:id/archive
  router.post("/:id/archive", (req, res) => {
    const post = findPostOr404(req, res);
    if (!post) return;

    const currentUserId = getActiveUserId(req);
    if (!isOwner(post, currentUserId)) {
      return res
        .status(403)
        .json({ error: "Unauthorized: You can only archive your own posts" });
    }

    if (req.body && req.body.isArchived !== undefined) {
      post.isArchived = Boolean(req.body.isArchived);
    } else {
      post.isArchived = !post.isArchived;
    }

    post.updatedAt = new Date().toISOString();
    return res.json(formatPost(post, currentUserId));
  });

  // DELETE /api/posts/:id
  router.delete("/:id", (req, res) => {
    const postIndex = findPostIndex(req.params.id);
    if (postIndex === -1) {
      return res.status(404).json({ error: "Post not found" });
    }

    const post = posts[postIndex];
    const currentUserId = getActiveUserId(req);
    if (!isOwner(post, currentUserId)) {
      return res
        .status(403)
        .json({ error: "Unauthorized: You can only delete your own posts" });
    }

    const [deletedPost] = posts.splice(postIndex, 1);
    deleteCommentsForPost(comments, deletedPost.id);

    if (storageService.isVercelBlobUrl(deletedPost.imageUrl)) {
      storageService.deleteBlob(deletedPost.imageUrl).catch((err) => {
        console.error("Failed to delete post blob from Vercel storage:", err);
      });
    }

    return res.json({
      success: true,
      deletedPostId: deletedPost.id,
      deletedPost: formatPost(deletedPost, currentUserId),
    });
  });

  // POST /api/posts/:id/like
  router.post("/:id/like", (req, res) => {
    const post = findPostOr404(req, res);
    if (!post) return;

    const userId = Number(req.body?.userId || getActiveUserId(req));
    const likeIdx = post.likes.indexOf(userId);

    if (likeIdx > -1) {
      post.likes.splice(likeIdx, 1);
    } else {
      post.likes.push(userId);
    }

    post.likesCount = post.likes.length;
    post.updatedAt = new Date().toISOString();
    return res.json(formatPost(post, userId));
  });

  // POST /api/posts/:id/save
  router.post("/:id/save", (req, res) => {
    const post = findPostOr404(req, res);
    if (!post) return;

    const userId = Number(req.body?.userId || getActiveUserId(req));
    const saveIdx = post.savedBy.indexOf(userId);

    if (saveIdx > -1) {
      post.savedBy.splice(saveIdx, 1);
      post.isSaved = false;
    } else {
      post.savedBy.push(userId);
      post.isSaved = true;
    }

    post.updatedAt = new Date().toISOString();
    return res.json(formatPost(post, userId));
  });

  return router;
}

export default createPostRouter;
