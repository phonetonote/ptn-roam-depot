import type { FeedItem } from "./feed";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const ordinal = (day: number) => {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  const suffix = ["th", "st", "nd", "rd"][day % 10] ?? "th";
  return `${day}${suffix}`;
};

// Roam's daily page title for the date in local time, e.g. "January 1st, 2026".
export const toRoamDate = (d: Date) =>
  isNaN(d.valueOf()) ? "" : `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())}, ${d.getFullYear()}`;

export const reduceFeedItems = (
  obj: Record<string, Record<string, FeedItem[]>>,
  feedItem: FeedItem
) => {
  const date = new Date(feedItem.date_published),
    pageName = toRoamDate(date),
    senderType = feedItem._ptr_sender_type;

  if (!obj.hasOwnProperty(pageName)) {
    obj[pageName] = {};
  }

  if (!obj[pageName][senderType]) {
    obj[pageName][senderType] = [];
  }

  obj[pageName][senderType].push(feedItem);
  return obj;
};
