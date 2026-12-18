/**
 * Ensures a record includes both `id` and MongoDB-compatible `_id` with the same value.
 *
 * @template {object} T
 * @param {T|null|undefined} record
 * @returns {(T & { id: *, _id: * })|null}
 */
export function withMongoId(record) {
  if (!record) return null;
  const resolvedId = record.id ?? record._id;
  return {
    ...record,
    id: resolvedId,
    _id: resolvedId,
  };
}

/**
 * Strips sensitive fields (password) from a user record and ensures `_id` is present.
 *
 * @param {object|null|undefined} user
 * @returns {object|null}
 */
export function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return withMongoId(safeUser);
}

/**
 * Formats a populated post author summary with both `id` and `_id`.
 *
 * @param {object|null|undefined} user - Matched user record, if found.
 * @param {number} [fallbackUserId=0] - Fallback user ID when author record is missing.
 * @returns {object}
 */
export function formatAuthor(user, fallbackUserId = 0) {
  if (!user) {
    return withMongoId({
      id: fallbackUserId || 0,
      name: "Unknown Author",
    });
  }

  return withMongoId({
    id: user.id,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl,
  });
}

/**
 * Formats a post for API responses, including `_id`, populated `author` (with `_id`),
 * and viewer-specific `isLiked` / `isSaved` flags.
 *
 * @param {object|null|undefined} post
 * @param {Array<object>} [users=[]] - Users collection used to populate `author`.
 * @param {number|string|null} [currentUserId=null] - Active viewer's user ID.
 * @returns {object|null}
 */
export function formatPost(post, users = [], currentUserId = null) {
  if (!post) return null;

  const authorUser = users.find((u) => u.id === Number(post.userId));
  const likesList = Array.isArray(post.likes) ? post.likes : [];
  const savedList = Array.isArray(post.savedBy) ? post.savedBy : [];
  const viewerId = currentUserId ? Number(currentUserId) : null;

  return withMongoId({
    ...post,
    isArchived: Boolean(post.isArchived),
    userId: post.userId,
    author: formatAuthor(authorUser, post.userId),
    likes: likesList,
    likesCount: likesList.length,
    isLiked: viewerId ? likesList.includes(viewerId) : false,
    savedBy: savedList,
    isSaved: viewerId
      ? savedList.includes(viewerId) || Boolean(post.isSaved)
      : false,
  });
}

/**
 * Formats a comment for API responses, ensuring `_id` is included.
 *
 * @param {object|null|undefined} comment
 * @returns {object|null}
 */
export function formatComment(comment) {
  return withMongoId(comment);
}
