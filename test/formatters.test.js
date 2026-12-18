import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  withMongoId,
  sanitizeUser,
  formatAuthor,
  formatPost,
  formatComment,
} from "../utils/formatters.js";

describe("Response Formatters & _id Consistency", () => {
  const sampleUsers = [
    {
      id: 1,
      name: "Thura",
      username: "thura",
      email: "thura@example.com",
      password: "secret",
      avatarUrl: "https://example.com/avatar.jpg",
    },
  ];

  test("withMongoId ensures both id and _id are present and handles null", () => {
    assert.equal(withMongoId(null), null);
    assert.equal(withMongoId(undefined), null);
    assert.deepEqual(withMongoId({ id: 42, title: "Hello" }), {
      id: 42,
      _id: 42,
      title: "Hello",
    });
    assert.deepEqual(withMongoId({ _id: 99, title: "From _id" }), {
      id: 99,
      _id: 99,
      title: "From _id",
    });
  });

  test("sanitizeUser removes password and includes _id", () => {
    const result = sanitizeUser(sampleUsers[0]);
    assert.equal(result.id, 1);
    assert.equal(result._id, 1);
    assert.equal(result.password, undefined);
    assert.equal(result.name, "Thura");
    assert.equal(sanitizeUser(null), null);
  });

  test("formatAuthor includes _id for both matched and fallback authors", () => {
    const matched = formatAuthor(sampleUsers[0]);
    assert.deepEqual(matched, {
      id: 1,
      _id: 1,
      name: "Thura",
      username: "thura",
      avatarUrl: "https://example.com/avatar.jpg",
    });

    const fallback = formatAuthor(null, 99);
    assert.deepEqual(fallback, {
      id: 99,
      _id: 99,
      name: "Unknown Author",
    });
  });

  test("formatPost includes _id on post and on populated author", () => {
    const rawPost = {
      id: 10,
      userId: 1,
      title: "Sample Post",
      body: "Post body",
      likes: [1, 2],
      savedBy: [1],
      isArchived: false,
    };

    const formatted = formatPost(rawPost, sampleUsers, 1);
    assert.equal(formatted.id, 10);
    assert.equal(formatted._id, 10);
    assert.equal(formatted.author.id, 1);
    assert.equal(formatted.author._id, 1);
    assert.equal(formatted.likesCount, 2);
    assert.equal(formatted.isLiked, true);
    assert.equal(formatted.isSaved, true);
  });

  test("formatComment includes _id matching id", () => {
    const rawComment = {
      id: 101,
      postId: 1,
      userId: 1,
      name: "Thura",
      email: "thura@example.com",
      body: "Nice post!",
    };

    const formatted = formatComment(rawComment);
    assert.equal(formatted.id, 101);
    assert.equal(formatted._id, 101);
    assert.equal(formatComment(null), null);
  });
});
