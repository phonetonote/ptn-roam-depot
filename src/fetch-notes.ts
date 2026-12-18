import { PTN_KEY_HEADER, SERVER_URL, SHARED_HEADERS } from "./constants";
import { findOrCreateParentUid } from "./find-or-create-parent-uid";

import createBlock from "roamjs-components/writes/createBlock";
import getCreateTimeByBlockUid from "roamjs-components/queries/getCreateTimeByBlockUid";

import { reduceFeedItems } from "./reduce-messages";
import { startingOrder } from "./starting-order";
import { FeedAttachment, FeedItem, itemToNode } from "ptn-helpers";
import { InputType, PTNSettings } from "./types";
import { InputTextNode } from "roamjs-components/types";
import { cleanAttachment } from "./clean-attachment";

// fetch, unlike axios, neither JSON-encodes the body nor sets its Content-Type, so the
// server would not parse it, and it resolves on 4xx/5xx. This does all three like axios did.
const ptnRequest = async (ptnKey: string, path: string, method = "GET", body?: object) => {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method,
    mode: "cors",
    headers: { ...SHARED_HEADERS, [PTN_KEY_HEADER]: ptnKey },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} failed with ${res.status}`);
  return res;
};

export const fetchNotes = async (
  ptnKey: string,
  roamId: string,
  settings: PTNSettings | undefined
) => {
  const { smartblockTemplate, hashtag: hashtagFromSetting } = settings || {};
  // The key goes in a header, not the URL, so it stays out of server request logs.
  ptnRequest(ptnKey, "/feed.json")
    .then((res) => res.json())
    .then(async (data) => {
      const feedItems: FeedItem[] = data["items"];
      for (let i = 0; i < feedItems.length; i++) {
        const feedItem: FeedItem = feedItems[i];
        await ptnRequest(
          ptnKey,
          `/feed/${feedItem.id}.json?roam_id=${roamId}&sender_source=roam_depot`,
          "PATCH",
          { status: "syncing" }
        );
      }

      const messageMap = feedItems.reduce(reduceFeedItems, {});

      for (const pageName of Object.keys(messageMap)) {
        for (const senderType of Object.keys(messageMap[pageName]) as InputType[]) {
          const feedItems: FeedItem[] = messageMap[pageName][senderType];
          const date = new Date(feedItems[0].date_published),
            parentUid = await findOrCreateParentUid(
              date,
              settings?.[`${senderType}ParentBlock`] || settings?.parentBlockTitle,
              window.roamAlphaAPI,
              createBlock
            );
          for (const [i, feedItem] of Array.from(feedItems.entries())) {
            if (feedItem.attachments) {
              for (let j = 0; j < feedItem.attachments.length; j++) {
                const attachment = { ...feedItem.attachments[j] };
                const cleanedAttachment = await cleanAttachment(attachment);
                if (cleanedAttachment) {
                  feedItem.attachments[j] = cleanedAttachment;
                }
              }
            }
            const hashtag = settings?.[`${senderType}Hashtag`] || hashtagFromSetting || "";
            const node: InputTextNode = itemToNode(feedItem, hashtag);

            const existingBlock = node?.uid && (await getCreateTimeByBlockUid(`${node.uid}`));

            if (!node.uid || !existingBlock) {
              const hasSmartBlockTemplate = smartblockTemplate && smartblockTemplate.length > 0;

              const orderOffset = hasSmartBlockTemplate ? i * 2 : i;

              if (hasSmartBlockTemplate) {
                const smartBlockId = window.roamAlphaAPI.util.generateUID();
                window.roamAlphaAPI.createBlock({
                  location: {
                    "parent-uid": parentUid,
                    order: startingOrder(parentUid, window.roamAlphaAPI) + orderOffset + 1,
                  },
                  block: { string: "", uid: smartBlockId },
                });

                window.roamjs?.extension?.smartblocks?.triggerSmartblock({
                  srcName: smartblockTemplate,
                  targetUid: smartBlockId,
                  variables: {
                    rawText: feedItem?.content_text || "",
                    hashtag,
                    senderType: senderType,
                    attachmentText:
                      feedItem.attachments
                        ?.map((attachment: FeedAttachment) => attachment.title)
                        .join(", ") || "",
                    attachmentUrl:
                      feedItem.attachments
                        ?.map((attachment: FeedAttachment) => attachment.url)
                        .join(", ") || "",
                  },
                });
              } else {
                await createBlock({
                  node,
                  parentUid,
                  order: startingOrder(parentUid, window.roamAlphaAPI) + orderOffset,
                });
              }
            }

            await ptnRequest(ptnKey, `/feed/${feedItem.id}.json`, "PATCH", {
              status: "synced",
              synced_by: "roam",
            });
          }
        }
      }
    })
    .catch((e) => {
      console.log("ptn error", e);
    });
};
