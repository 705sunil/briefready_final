export type SampleCategoryId =
  | "ecommerce"
  | "mobile-app"
  | "college-event"
  | "social-campaign"
  | "website-redesign";

export interface SampleRequestOption {
  id: SampleCategoryId;
  emoji: string;
  title: string;
  description: string;
  text: string;
}

export const SAMPLE_REQUESTS: readonly SampleRequestOption[] = [
  {
    id: "ecommerce",
    emoji: "🛍️",
    title: "E-commerce Website",
    description: "Online store with product catalogue and shopping functionality.",
    text: `Hi there,

We're launching an online store for our small-batch skincare brand and need a clean e-commerce website built before the holiday shopping season.

Right now we sell through Instagram DMs and local pop-ups, and it's getting hard to manage orders. We need a homepage, a product catalog for around 25 SKUs with category filters, individual product pages with reviews, and a way to run promo discount codes. It definitely needs to feel premium and work smoothly on mobile since most of our buyers come from Instagram.

We have product photos and brand colors ready, and we'd love to get this live within the next 4 to 5 weeks. Let us know what budget range makes sense for a fast launch!`,
  },
  {
    id: "mobile-app",
    emoji: "📱",
    title: "Mobile Application",
    description: "Habit and workout companion application.",
    text: `Hey team,

We want to build a mobile application for iOS and Android that helps busy professionals track daily hydration, short workouts, and stretch reminders.

Users should be able to pick a daily routine, get friendly push notification nudges, track streaks on a simple dashboard, and share weekly progress cards with friends. We want the UI to feel super lightweight, calm, and motivating—not cluttered like big fitness apps.

We already have a rough Figma concept for 5 screens, and we're hoping to test a beta version with around 200 early users in Q3. Budget is flexible if we keep V1 focused on the core experience.`,
  },
  {
    id: "college-event",
    emoji: "🎓",
    title: "College Event Management",
    description: "Annual campus technical and cultural fest management system.",
    text: `Hello,

Our university student council is organizing our annual 3-day college tech and cultural fest next month, expecting around 1,500 attendees across multiple departments and visiting colleges.

We need a central event portal where students can browse the event schedule, view speaker and workshop details, register for individual competitions or team hackathons, and download pass confirmations. Organizers also need an easy way to update schedule changes quickly during the fest.

We have the fest logo, list of 18 events, and faculty coordinator sign-off, though ticket pricing tiers for external guests are still being discussed. Hoping to launch registrations in two weeks.`,
  },
  {
    id: "social-campaign",
    emoji: "📢",
    title: "Social Media Campaign",
    description: "Social media content and marketing campaign for a new brand.",
    text: `Hi!

We're rolling out a new eco-friendly commuter backpack and need a 6-week social media marketing campaign across Instagram and LinkedIn to drive pre-orders and brand awareness.

We're looking for engaging short-form Reels, carousel posts highlighting product features, launch countdown stories, and some influencer/creator collaboration ideas to help things gain traction quickly. We want strong ROI and consistent visual storytelling that matches our outdoorsy brand vibe.

We have studio photos of the backpack and a 15% early-bird offer ready. Our founder can approve posts twice a week, and we'd like to kick off early next month.`,
  },
  {
    id: "website-redesign",
    emoji: "🏢",
    title: "Business Website Redesign",
    description: "Redesign an outdated company website.",
    text: `Hi team,

We want to revamp our company website so it looks much more modern and trustworthy for enterprise buyers, while still feeling approachable for smaller customers. Right now our site is on an older template and conversions have been flat.

We definitely need a new homepage, a few product/services pages, a case studies area, and an easy way for leads to book a discovery call or request a quote. Ideally we can also integrate this with our CRM and email tools once we finalize which ones we're sticking with.

Our target is to launch sometime next month before our industry conference, though a phased rollout could work if needed. Budget is flexible depending on what makes the most sense—maybe something lean to start, with room to expand later. We have some old copy and a rough brand deck, and our marketing lead can review drafts weekly.`,
  },
] as const;

export const DEFAULT_SAMPLE_REQUEST = SAMPLE_REQUESTS[0].text;
