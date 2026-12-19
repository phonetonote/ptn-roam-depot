import { test } from "node:test";
import assert from "node:assert/strict";
import { itemToNode, type FeedItem } from "./feed.ts";

const item = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  id: "abc123",
  date_published: "2026-01-01T12:00:00Z",
  url: "https://app.phonetonote.com/feed/abc123.json",
  content_text: "  foo  ",
  _ptr_sender_type: "sms",
  ...overrides,
});

test("plain text is trimmed and tagged", () => {
  assert.deepEqual(itemToNode(item(), "phonetonote"), {
    text: "foo #phonetonote",
    children: [],
    uid: "abc123",
  });
});

test("an existing #...toroam tag is not doubled", () => {
  assert.equal(itemToNode(item({ content_text: "idea #phonetoroam" }), "phonetonote").text, "idea #phonetoroam");
});

test("a link with open graph data nests its image and properties", () => {
  const node = itemToNode(
    item({
      content_text: "read this https://example.com/article",
      attachments: [
        {
          _ptr_media_type: "link",
          url: "https://example.com/article",
          title: "An example article",
          _ptr_open_graph_description: " a description ",
          _ptr_open_graph_site_name: "Example",
          _ptr_open_graph_type: "article",
          _ptr_open_graph_image_url: "https://example.com/og.png",
        },
      ],
    }),
    ""
  );

  assert.equal(node.text, "read this https://example.com/article");
  assert.deepEqual(
    node.children.map((child) => child.text),
    [
      "![](https://example.com/og.png)",
      "title:: An example article",
      "open graph description:: a description",
      "open graph site name:: Example",
      "open graph type:: article",
    ]
  );
});

test("an image becomes the block, with its caption as a child", () => {
  const node = itemToNode(
    item({
      content_text: "",
      attachments: [{ _ptr_media_type: "image", url: "https://example.com/photo.jpg", title: "sunset" }],
    }),
    ""
  );

  assert.equal(node.text, "![](https://example.com/photo.jpg)");
  assert.deepEqual(node.children, [{ text: "sunset", children: [] }]);
});

test("an image without a caption has no children", () => {
  const node = itemToNode(
    item({ content_text: "", attachments: [{ _ptr_media_type: "image", url: "https://example.com/photo.jpg" }] }),
    ""
  );

  assert.deepEqual(node.children, []);
});
