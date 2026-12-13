# HWC design system

## Product character

HWC should feel like a welcome from someone familiar: warm, readable and quietly playful. Content and conversation are the design. Keep the smiling HWC mark and use its three colors deliberately. Avoid generic dashboard grids, oversized gradient banners, ornamental blobs, glass, excessive shadows and emoji as interface icons.

This document defines design intent. The active CSS token file is the implementation source of truth; revise both together when tokens change.

## Color roles

| Token role | Light direction | Dark direction | Use |
| --- | --- | --- | --- |
| Brand lime | `#65e20a` | `#65e20a` | Primary publish/send actions and small progress accents, with dark text |
| Brand yellow | `#f2ef05` | `#f2ef05` | Conversation context, selected highlights and small friendly details, with dark text |
| Brand purple | `#8400ff` | `#8400ff` | Brand identity and light-theme active accents; use a lighter semantic foreground when needed in dark mode |
| Canvas | Warm near-white, approximately `#f7f7f2` | Charcoal, approximately `#151714` | Page background |
| Surface | `#ffffff` | Approximately `#20231f` | Content and dialogs |
| Raised surface | Approximately `#efefe7` | Approximately `#2a2e28` | Inputs, hover and secondary areas |
| Primary text | Approximately `#20241e` | Approximately `#f2f4ec` | Body, headings and key labels |
| Secondary text | Approximately `#5b6255` | Approximately `#b0b9a7` | Supporting text, dates and instructions |
| Border | Approximately `#dedfd4` | Approximately `#41473b` | Quiet structural separation |
| Danger | Dark red text with a restrained tinted surface | Light red text with a dark tinted surface | Errors and destructive actions |

Use semantic tokens rather than repeating hex values. Exact neutrals may be tuned after browser contrast checks. Do not reduce whole-control opacity to communicate disabled state if that makes its label illegible. Ensure all normal text reaches 4.5:1 and large text/UI boundaries reach the appropriate AA thresholds. Color must never be the only status cue.

## Typography and density

Use a distinctive, legible sans-serif stack available locally, with familiar system fallbacks. Avoid adding a remote font request solely for decoration. Headings may use a stronger weight and tighter tracking; body copy should be relaxed and readable. Target 15–16px body text, 13–14px secondary text and 12px minimum for nonessential metadata. Use small text sparingly. Keep timestamps available as actual dates on hover or accessible labels.

Use a 4px spacing foundation: 4, 8, 12, 16, 20, 24, 32, 40 and 48. Separate content with spacing and subtle rules; do not wrap every section in an identical card. Keep long text at a comfortable line length and allow wrapping for names, URLs and user content.

## Shape and iconography

Use small radii on controls and moderate radii on dialogs/media; reserve stronger rounding for avatars and message bubbles. Prefer a quiet border over shadows. Use one consistent SVG icon family with accessible text labels or explicit `aria-label` on icon-only controls. The brand mark may be playful; functional icons must be clear. Use avatars as identity aids, not as evidence of online status.

## Layout

The active feed layout is defined in `FEED_CHANGEOVER.md`: a compact top bar, an unread-chat strip with red counts, photo-first posts with icon actions below, and invitation/circle rows on the right. Mobile keeps bottom navigation and a native circle selector. Do not reintroduce a feed rail, greeting hero, composer card or decorative panels.

- **Desktop:** persistent compact navigation, generous central content, optional contextual side information. Keep the feed content-first and chats optimized for continuous reading.
- **Tablet:** reduce secondary panels before shrinking text or control targets. Avoid a cramped three-column layout.
- **Mobile:** touch-friendly bottom navigation and one primary task at a time. Chat list and open chat are separate views with a reliable Back action. Keep the composer visible without obscuring history or keyboard focus. Respect safe areas and dynamic viewport height.
- **Conversations:** display the source as a restrained context strip, then a focused discussion. Yellow may identify source context. Discoverability should not flood the main group timeline.
- **Connections:** distinguish personal sharing circles from group chats. Show explicit invite state, expiry and acceptance requirements.
- **Settings:** readable sections for identity, appearance, notifications, privacy and safety. Explain restrictions in ordinary language near their controls.

## Component behaviors

Buttons have clear default/hover/focus/pressed/disabled/busy states. Use lime for a screen's main action, a quiet border or surface for secondary actions, and explicit text for destructive actions. Every interactive item works or explains its unavailable state. Minimum targets follow WCAG 2.2; aim for 44px touch controls in main mobile flows.

Dialogs need a visible title, close action, logical initial focus, focus containment, Escape handling and return focus. Forms have persistent labels, bounds, inline validation and useful server-error messages. Do not replace a user's draft during background refresh. Preserve scroll unless a purposeful navigation or newly sent message requires a change.

Audience controls show who may see the post before publishing, with an understandable preview. Restricted content controls are default-off and separate eligibility from opt-in. Uploads show selected files, progress/error state and removal. Media viewers retain authorization and offer alt text/captions where supported. Use real browser media controls for video.

## Motion and feedback

Use short 120–180ms transitions for focus, hover and state changes. Avoid entrance animations on every feed item. Respect `prefers-reduced-motion`. Announce important results/errors through an appropriate live region without reading an entire refreshed screen. Loading placeholders should match content structure; empty states should offer one useful next step. Offline/reconnecting feedback should remain visible without deleting drafts.

## Verification

Check both themes, long names, empty accounts, permission failures, media/polls and open dialogs at narrow mobile, tablet and desktop sizes. Verify no horizontal overflow at 320px, 200% zoom, visible keyboard focus, useful screen-reader labels, target sizes and color contrast. Record actual checks in `VALIDATION.md`; design intent is not evidence of accessibility certification.
