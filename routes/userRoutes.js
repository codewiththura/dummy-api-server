import express from "express";

/**
 * Factory creating Express router for user CRUD routes.
 *
 * @param {object} options
 * @param {Array<object>} options.users - In-memory users collection.
 * @param {object} options.storageService - Storage service for cleaning up avatar blobs.
 * @param {Function} options.sanitizeUser - Strips sensitive fields and attaches `_id`.
 * @returns {import("express").Router}
 */
export function createUserRouter({ users, storageService, sanitizeUser }) {
  const router = express.Router();

  const findUserIndex = (idParam) =>
    users.findIndex((u) => u.id === Number(idParam));

  // GET /api/users
  router.get("/", (req, res) => {
    return res.json(users.map(sanitizeUser));
  });

  // GET /api/users/:id
  router.get("/:id", (req, res) => {
    const user = users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json(sanitizeUser(user));
  });

  // PUT /api/users/:id
  router.put("/:id", (req, res) => {
    const index = findUserIndex(req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: "User not found" });
    }

    // Prevent clients from overriding immutable IDs
    const { id: _ignoredId, _id: _ignoredMongoId, ...updates } = req.body || {};

    users[index] = {
      ...users[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    return res.json(sanitizeUser(users[index]));
  });

  // DELETE /api/users/:id
  router.delete("/:id", (req, res) => {
    const index = findUserIndex(req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: "User not found" });
    }

    const [deletedUser] = users.splice(index, 1);

    if (storageService.isVercelBlobUrl(deletedUser.avatarUrl)) {
      storageService.deleteBlob(deletedUser.avatarUrl).catch((err) => {
        console.error(
          "Failed to delete user avatar blob from Vercel storage:",
          err,
        );
      });
    }

    return res.json({
      success: true,
      deletedUser: sanitizeUser(deletedUser),
    });
  });

  return router;
}

export default createUserRouter;
