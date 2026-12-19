// The feed shape is defined by ptn-rails app/views/messages/_feed_item.json.jbuilder
// (and _feed_attachment.json.jbuilder for attachments). Keep these types in step with it.

export const FEED_LINK_KEYS = [
  "title",
  "_ptr_open_graph_description",
  "_ptr_open_graph_site_name",
  "_ptr_open_graph_type",
] as const;

export type FeedLinkKey = (typeof FEED_LINK_KEYS)[number];

export type FeedAttachment = {
  [feedLinkKey in FeedLinkKey]?: string;
} & {
  _ptr_media_type: string;
  _ptr_open_graph_image_url?: string;
  url?: string;
};

export type FeedItem = {
  id: string;
  date_published: string;
  url: string;
  content_text: string;
  attachments?: FeedAttachment[];
  _ptr_sender_type: string;
};

export type PtnNode = {
  text: string;
  children: PtnNode[];
  uid?: string;
};

const leaf = (text: string): PtnNode => ({ text, children: [] });

// Turns a feed item into the block (and child blocks) written to Roam. Media types with no
// branch here (video, pdf) keep the item's own text.
export const itemToNode = (feedItem: FeedItem, hashtag: string): PtnNode => {
  const children: PtnNode[] = [];
  const attachments = feedItem.attachments ?? [];
  let text = feedItem.content_text ?? "";

  if (attachments.length > 1 && attachments[0]._ptr_media_type === "text") {
    attachments.forEach((attachment) => children.push(leaf(attachment.title ?? "")));
  } else {
    const attachment = attachments[0];

    if (attachment?._ptr_media_type === "link") {
      if (attachment._ptr_open_graph_image_url) {
        children.push(leaf(`![](${attachment._ptr_open_graph_image_url})`));
      }
      FEED_LINK_KEYS.forEach((key) => {
        const value = attachment[key];
        if (value) {
          children.push(leaf(`${key.replace("_ptr_", "").replace(/_/g, " ")}:: ${value.trim()}`));
        }
      });
    } else if (attachment?._ptr_media_type === "text") {
      if (attachment.title) children.push(leaf(attachment.title));
    } else if (attachment?._ptr_media_type === "image") {
      text = `![](${attachment.url})`;
      if (attachment.title) children.push(leaf(attachment.title)); // the caption
    } else if (attachment?._ptr_media_type === "audio") {
      const title = feedItem.content_text?.trim()?.length > 0 ? feedItem.content_text : "Audio Recording";
      text = `[${title}](${attachment.url})`;
    } else if (attachment?._ptr_media_type === "document" && attachment.url) {
      text = `[${attachment.title || "document attachment"}](${attachment.url})`;
    }
  }

  // A lone child with no text of its own becomes the block itself.
  if (text.trim() === "" && children.length === 1 && children[0].children.length === 0) {
    text = children[0].text;
    children.length = 0;
  }

  text = text.trim();
  const alreadyTagged = /#\w+to(roam|note)/.test(text);
  if (hashtag && !alreadyTagged) {
    text = `${text} #${hashtag}`;
  }

  return { text, children, uid: feedItem.id };
};
