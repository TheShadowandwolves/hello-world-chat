# HWC API upgrade contract

All APIs use same-origin HttpOnly sessions, JSON bodies/responses and `{error:string}` on failures. Existing routes remain supported. IDs are opaque strings; dates are ISO strings. No client field grants adult verification. The following is the implementation contract for the React migration; verification is recorded separately.

## Returned entities

- `Person`: `{id,name,avatar,color,bio,photo:Media|null,profileVisibility:'connections'|'private'}`. Emails and DOB are never included in other people's records.
- `Media`: `{id,mime,url}`; URLs always recheck current access.
- `SessionUser`: Person plus `{email,age,adultVerified:boolean,adultOptIn:boolean,adultEnabled:boolean}`. `adultVerified` is trusted verification AND age >=18; `adultEnabled` additionally requires explicit opt-in.
- `Preferences`: `{theme:'light'|'dark'|'system',adultOptIn:boolean,notifications:{messages,groupActivity,conversations,comments,reactions,connections}}` (all notification values boolean).
- `Poll`: `{id,question,voted:string|null,options:[{id,label,count}],closesAt:string|null,closed:boolean}`. Votes can be changed until the deadline, one vote per person.
- `Message`: original `{id,chat_id,body,created,media_id,author:Person,media:Media|null,poll:Poll|null,threadId:string|null}` plus `{replyTo:{id,body,author:Person,deleted:boolean}|null,reactions:[{emoji,count,mine}],editedAt:string|null,deleted:boolean,canEdit:boolean,canDelete:boolean,delivery:'sent'|'read'}`. Deleted entries preserve timestamps/source context but have empty body, null media/poll/reply and no reactions. Edit window is 24 hours. Replies must reference a visible message in the same chat. Supported reactions: `❤️`, `👍`, `😂`, `🎉`, `😮`, `🙏`.
- `Chat`: original `{id,title,kind:'private'|'group'|'thread',group_id,source_type,source_id,adult,created,avatar,color,memberCount,members:Person[],latest:{body,created,own}|null}` plus `{photo:Media|null,description,ownerId:string|null,role:'owner'|'admin'|'member'|null,memberRoles:[{userId,role}],unreadCount:number,readAt:string|null}`. Group avatars are optional image uploads. Group-derived conversations inherit the group settings.
- `Post`: original fields plus `{mediaItems:Media[],editedAt:string|null,canEdit:boolean,canDelete:boolean}`. Legacy `media` is first item. Deleted posts disappear; derived conversations and attachments become inaccessible to other users.
- `Notification`: `{id,type,actor:Person,title,body,created,readAt:string|null,chatId:string|null,postId:string|null}`. Types: `messages`, `groupActivity`, `conversations`, `comments`, `reactions`, `connections`. Authorization is rechecked on every read; revoked content is omitted.

Unread message notifications are grouped by actor and chat, with the latest message used for the preview. Repeated unread reactions/comments for the same actor and source are coalesced. Text is derived only after current authorization; private snippets are not stored in notification rows.

## Read routes

- `GET /api/session`: `{user:SessionUser|null,demoEnabled,minimumAge}`.
- `GET /api/bootstrap`: existing `{user,contacts,groups,chats,posts,blocked}` plus `{preferences,notifications:Notification[],unreadNotifications:number,feedNextCursor:string|null}`. Initial posts are limited to 30. Groups include `{id,name,emoji,adult,description,ownerId,photo,role,members,memberRoles}`.
- `GET /api/feed?before=<cursor>&limit=30`: `{posts:Post[],nextCursor:string|null}`. Chronological stable cursor; limit 1–100. Cursor is opaque: pass it unchanged.
- `GET /api/posts/:id`: `{post:Post}`.
- `GET /api/chats/:id?q=<search>&before=<cursor>&limit=50`: `{chat:Chat,messages:Message[],source:{body,author:Person,kind:'post'|'message',deleted:boolean}|null,typing:Person[],nextCursor:string|null}`. Messages are returned oldest-to-newest within the selected latest page; `before` loads older pages. Search checks currently visible non-deleted message text.
- `GET /api/messages/:id`: `{message:Message}`. Rechecks current chat access and author blocking; returns a tombstone for a soft-deleted message. Use when reopening a saved message or media dialog.
- `GET /api/groups/:id`: `{group}` matching bootstrap group.
- `GET /api/preferences`: Preferences.
- `GET /api/notifications`: `{notifications:Notification[],unreadCount:number}`; maximum latest 100 visible records.
- `GET /api/invites`: `{invites:[{id,category,expires,used:boolean,revoked:boolean}]}`. `id` is the hashed token identity for owner revocation; original plaintext links cannot be reconstructed.

## Write routes

All successful writes return `{ok:true}` unless specified. POST methods are used throughout for compatibility.

- `POST /api/profile`: `{name,bio,photoMediaId?:string|null,profileVisibility?:'connections'|'private'}`. Photo must be own ordinary image. Name/bio remain required as before. Returns `{ok:true}`.
- `POST /api/preferences`: any subset of `{theme,notifications,adultOptIn}`. Notifications support partial keys; disabling stops new notification creation. Adult opt-in is refused unless trusted verification AND age >=18. No verification provider or client shortcut is included.
- `POST /api/posts`: `{body,audience,adult?:boolean,mediaId?:string,mediaIds?:string[],poll?:{question,options:string[],closesAt?:string}}` returns `{id}`. At most 8 mixed image/video media; `mediaIds` supersedes legacy `mediaId`.
- `POST /api/posts/:id/edit`: `{body,mediaIds?:string[]}`. Author only, 24 hours; audience/rating remain fixed.
- `POST /api/posts/:id/delete`: `{}`. Author only, any time, soft delete.
- `POST /api/chats/:id/messages`: `{body,mediaId?:string,replyTo?:string,poll?:{question,options,closesAt?:string}}` returns `{id}`.
- `POST /api/messages/:id/edit`: `{body}`. Author only, 24 hours.
- `POST /api/messages/:id/delete`: `{}`. Author only, any time, soft delete.
- `POST /api/messages/:id/reaction`: `{emoji}` toggles that user's reaction.
- `POST /api/chats/:id/read`: `{}` marks messages through the current server time read and clears chat notifications.
- `POST /api/chats/:id/typing`: `{typing:boolean}`; true expires in 6 seconds. Current authorized, unblocked participants only.
- `POST /api/groups/:id`: subset `{name,description,avatarMediaId?:string|null}`. Owner/admin only.
- `POST /api/groups/:id/notifications`: `{muted:boolean}`. Any current member can mute their group and inherited conversations. Chat and Group return `notificationMuted:boolean` (false by default). This stops new in-app notifications while preserving unread message counts.
- `POST /api/groups/:id/members`: `{members:string[],role?:'member'|'admin'}`. Owner/admin may add their connected, unblocked users; only owner grants admin or changes an existing admin. Existing membership is updated, so owner can promote/demote any existing member without needing a separate personal connection. Owner cannot change their own owner role here. Adult groups require every newly added member eligible AND opted in.
- `POST /api/groups/:id/members/:userId/remove`: `{}`. Owner may remove any non-owner; admin may remove members. Revokes inherited conversations immediately.
- `POST /api/groups/:id/leave`: `{}`. Owner must transfer ownership first using `{transferTo:userId}` in this request; other members can leave directly. Transfer target must be an existing eligible group member.
- `POST /api/contacts/:id/remove`: `{}` removes both relationship sides; existing explicitly shared group membership remains.
- `POST /api/invites`: `{category,expiresHours?:number}` returns existing `{url,svg,category,expires}` plus `{id}`. Expiry 1–168 hours, default 24. QR acceptance is still required and never joins a chat group.
- `POST /api/invites/:id/revoke`: `{}`; owner only, id from invite list/create.
- `POST /api/notifications/read`: `{ids:string[]}` marks own records only, maximum 100.
- `POST /api/notifications/read-all`: `{}`.

Existing likes, comments, conversations, polls, contacts/category, block/unblock, reports, uploads, invite inspect/accept, authentication and SSE routes are retained. No forward/share route broadens a source audience. Poll voting rejects closed, blocked-author, deleted and otherwise inaccessible sources. SSE carries no content and is filtered to authorized affected recipients; clients refetch current permissions.

## Deployment boundaries

`HWC_MINIMUM_AGE` configures eligibility (13–21; default 13, provisional). `HWC_DEMO=0` disables demo access, `HWC_SEED=0` prevents sample seeding. Existing verified accounts migrate with adult opt-in off. Upload signatures are basic file validation, not moderation. The development app has no staffed moderation, trusted age provider, account recovery, end-to-end encryption or guaranteed child-safety certification.
