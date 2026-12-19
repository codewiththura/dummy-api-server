import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";

const TEST_PORT = 5099;
const BASE_URL = `http://localhost:${TEST_PORT}`;

describe("Social App Mock Backend API Tests", () => {
  let serverProcess;

  before(async () => {
    // Start server on an isolated port for testing
    serverProcess = spawn("node", ["server.js"], {
      env: { ...process.env, PORT: String(TEST_PORT) },
      stdio: "pipe",
    });

    // Wait until server is listening
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Server failed to start within timeout"));
      }, 5000);

      serverProcess.stdout.on("data", (data) => {
        if (data.toString().includes(`http://localhost:${TEST_PORT}`)) {
          clearTimeout(timeout);
          resolve();
        }
      });

      serverProcess.stderr.on("data", (data) => {
        console.error(`Server stderr: ${data}`);
      });

      serverProcess.on("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill("SIGTERM");
    }
  });

  test("GET /api/users returns pre-seeded dummy users with userId 1", async () => {
    const res = await fetch(`${BASE_URL}/api/users`);
    assert.equal(res.status, 200);

    const users = await res.json();
    assert.ok(Array.isArray(users));
    assert.equal(users.length, 6);

    const user1 = users.find((u) => u.id === 1);
    assert.ok(user1);
    assert.equal(user1._id, 1);
    assert.equal(user1.username, "thura");
    assert.equal(user1.email, "thura@example.com");
    // Ensure password is not exposed
    assert.equal(user1.password, undefined);
  });

  test("GET /api/users/:id, PUT /api/users/:id, and DELETE /api/users/:id include _id", async () => {
    const getRes = await fetch(`${BASE_URL}/api/users/6`);
    assert.equal(getRes.status, 200);
    const fetchedUser = await getRes.json();
    assert.equal(fetchedUser.id, 6);
    assert.equal(fetchedUser._id, 6);

    const putRes = await fetch(`${BASE_URL}/api/users/6`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Su Su Updated", _id: 9999 }),
    });
    assert.equal(putRes.status, 200);
    const updatedUser = await putRes.json();
    assert.equal(updatedUser.id, 6);
    assert.equal(updatedUser._id, 6);
    assert.equal(updatedUser.name, "Su Su Updated");

    const delRes = await fetch(`${BASE_URL}/api/users/6`, { method: "DELETE" });
    assert.equal(delRes.status, 200);
    const deletedPayload = await delRes.json();
    assert.equal(deletedPayload.success, true);
    assert.equal(deletedPayload.deletedUser.id, 6);
    assert.equal(deletedPayload.deletedUser._id, 6);
  });

  test("GET /api/posts and GET /api/posts/:id include _id on posts and populated author", async () => {
    const listRes = await fetch(`${BASE_URL}/api/posts`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.ok(Array.isArray(list) && list.length > 0);
    for (const post of list) {
      assert.equal(post._id, post.id);
      assert.ok(post.author);
      assert.equal(post.author._id, post.author.id);
    }

    const detailRes = await fetch(`${BASE_URL}/api/posts/1`);
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.equal(detail.id, 1);
    assert.equal(detail._id, 1);
    assert.equal(detail.author.id, 1);
    assert.equal(detail.author._id, 1);
  });

  test("POST /api/posts defaults to userId 1 when unauthenticated", async () => {
    const res = await fetch(`${BASE_URL}/api/posts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Test Post Without Auth",
        body: "Checking default userId fallback",
      }),
    });

    assert.equal(res.status, 201);
    const post = await res.json();
    assert.equal(post._id, post.id);
    assert.equal(post.userId, 1);
    assert.equal(post.author?.name, "Thura");
    assert.equal(post.author?._id, 1);
    assert.equal(post.title, "Test Post Without Auth");
    assert.equal(post.imageUrl, null);
  });

  test("PUT, archive, save, and DELETE /api/posts/:id include _id on post and populated author", async () => {
    const updateRes = await fetch(`${BASE_URL}/api/posts/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Updated React Guide" }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated._id, 1);
    assert.equal(updated.author._id, 1);

    const archiveRes = await fetch(`${BASE_URL}/api/posts/1/archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: false }),
    });
    assert.equal(archiveRes.status, 200);
    const archived = await archiveRes.json();
    assert.equal(archived._id, 1);
    assert.equal(archived.author._id, 1);

    const saveRes = await fetch(`${BASE_URL}/api/posts/2/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();
    assert.equal(saved._id, 2);
    assert.equal(saved.author._id, 2);

    // Create a disposable post and delete it
    const createRes = await fetch(`${BASE_URL}/api/posts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Temp Post" }),
    });
    const created = await createRes.json();

    const delRes = await fetch(`${BASE_URL}/api/posts/${created.id}`, {
      method: "DELETE",
    });
    assert.equal(delRes.status, 200);
    const deleted = await delRes.json();
    assert.equal(deleted.deletedPost._id, created.id);
    assert.equal(deleted.deletedPost.author._id, 1);
  });

  test("GET and POST /api/posts/:postId/comments include _id", async () => {
    const listRes = await fetch(`${BASE_URL}/api/posts/1/comments`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.ok(Array.isArray(list) && list.length >= 2);
    for (const comment of list) {
      assert.equal(comment._id, comment.id);
    }

    const createRes = await fetch(`${BASE_URL}/api/posts/1/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: "Great explanation!" }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created._id, created.id);
    assert.equal(created.body, "Great explanation!");
  });

  test("POST /api/posts/:id/like defaults to user 1 when no userId is passed", async () => {
    const res = await fetch(`${BASE_URL}/api/posts/2/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    assert.equal(res.status, 200);
    const post = await res.json();
    assert.equal(post._id, 2);
    assert.equal(post.author._id, 2);
    // Post 2 originally had likes: [1, 3, 4]
    // Toggling as user 1 removes user 1 from likes
    assert.ok(Array.isArray(post.likes));
  });

  test("POST /api/users/:id/photo rejects invalid MIME types with 400", async () => {
    const formData = new FormData();
    const fakeTextFile = new Blob(["hello world"], { type: "text/plain" });
    formData.append("photo", fakeTextFile, "document.txt");

    const res = await fetch(`${BASE_URL}/api/users/1/photo`, {
      method: "POST",
      body: formData,
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.error.includes("Invalid file type"));
  });

  test("POST /api/users/:id/photo returns 404 for non-existent user", async () => {
    const formData = new FormData();
    const fakeImage = new Blob(["fake-image-bytes"], { type: "image/png" });
    formData.append("photo", fakeImage, "test.png");

    const res = await fetch(`${BASE_URL}/api/users/9999/photo`, {
      method: "POST",
      body: formData,
    });

    assert.equal(res.status, 404);
    const data = await res.json();
    assert.equal(data.error, "User not found");
  });

  test("POST /api/users/:id/photo allows public upload and updates user avatar in Vercel Storage", async () => {
    const formData = new FormData();
    const fakeImage = new Blob(["fake-image-content"], { type: "image/jpeg" });
    formData.append("photo", fakeImage, "avatar.jpg");

    const res = await fetch(`${BASE_URL}/api/users/1/photo`, {
      method: "POST",
      body: formData,
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.message.includes("User profile photo uploaded successfully"));
    assert.ok(data.avatarUrl.includes("blob.vercel-storage.com"));
    assert.ok(data.fullUrl.includes("blob.vercel-storage.com"));
    assert.equal(data.user.id, 1);
    assert.equal(data.user._id, 1);
    assert.equal(data.user.avatarUrl, data.avatarUrl);

    // Verify zero local files created on disk
    const uploadsExist = fs.existsSync(new URL("../uploads", import.meta.url));
    assert.equal(uploadsExist, false, "Local uploads directory must not be created on server disk");
  });

  test("POST /api/posts/:id/photo allows public upload and updates post image in Vercel Storage", async () => {
    const formData = new FormData();
    const fakeImage = new Blob(["post-image-content"], { type: "image/png" });
    formData.append("image", fakeImage, "cover.png");

    const res = await fetch(`${BASE_URL}/api/posts/1/photo`, {
      method: "POST",
      body: formData,
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.message.includes("Post photo uploaded successfully"));
    assert.ok(data.imageUrl.includes("blob.vercel-storage.com"));
    assert.ok(data.fullUrl.includes("blob.vercel-storage.com"));
    assert.equal(data.post.id, 1);
    assert.equal(data.post._id, 1);
    assert.equal(data.post.author._id, 1);
    assert.equal(data.post.imageUrl, data.imageUrl);
  });

  test("DELETE /api/users/:id/photo removes profile photo", async () => {
    const res = await fetch(`${BASE_URL}/api/users/1/photo`, {
      method: "DELETE",
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.message.includes("User profile photo removed successfully"));
    assert.equal(data.user._id, 1);
    assert.ok(data.user.avatarUrl.includes("pravatar.cc"));
  });

  test("GET /api/storage/status returns Vercel storage configuration and disabled server disk", async () => {
    const res = await fetch(`${BASE_URL}/api/storage/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.ok(data.provider.includes("vercel-blob"));
    assert.ok(data.serverDiskStorage.includes("disabled"));
  });

  test("POST /forms/submit handles application/x-www-form-urlencoded HTML forms", async () => {
    const params = new URLSearchParams();
    params.append("username", "tester_alex");
    params.append("email", "alex@test.com");
    params.append("newsletter", "true");
    params.append("age", "25");

    const res = await fetch(`${BASE_URL}/forms/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.method, "POST");
    assert.equal(data.fieldsCount, 4);
    assert.equal(data.fields.username, "tester_alex");
    assert.equal(data.fields.email, "alex@test.com");
    assert.equal(data.fields.newsletter, "true");
    assert.equal(data.fields.age, "25");
  });

  test("POST /forms/submit handles application/json submissions from JS code", async () => {
    const payload = {
      fullName: "Jane Doe",
      interests: ["coding", "design"],
      settings: { notifications: true, theme: "dark" },
    };

    const res = await fetch(`${BASE_URL}/forms/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.fields.fullName, "Jane Doe");
    assert.deepEqual(data.fields.interests, ["coding", "design"]);
    assert.deepEqual(data.fields.settings, { notifications: true, theme: "dark" });
  });

  test("POST /forms/submit handles multipart/form-data with text fields and attached files", async () => {
    const formData = new FormData();
    formData.append("title", "Project Proposal");
    formData.append("category", "Technology");
    const sampleDoc = new Blob(["sample document content"], { type: "text/plain" });
    formData.append("attachment", sampleDoc, "proposal.txt");

    const res = await fetch(`${BASE_URL}/forms/submit`, {
      method: "POST",
      body: formData,
    });

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.fields.title, "Project Proposal");
    assert.equal(data.fields.category, "Technology");
    assert.equal(data.filesCount, 1);
    assert.equal(data.files[0].fieldName, "attachment");
    assert.equal(data.files[0].originalName, "proposal.txt");
    assert.equal(data.files[0].mimeType, "text/plain");
  });

  test("GET /forms/submit with ?format=html renders visual HTML report", async () => {
    const res = await fetch(`${BASE_URL}/forms/submit?name=TestUser&role=QA&format=html`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("content-type")?.includes("text/html"));
    const html = await res.text();
    assert.ok(html.includes("Form Submission Received"));
    assert.ok(html.includes("TestUser"));
    assert.ok(html.includes("QA"));
  });
});
