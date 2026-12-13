export type Theme = 'light' | 'dark' | 'system';
export interface Media {
    id: string;
    mime: string;
    url: string;
}
export interface Person {
    id: string;
    name: string;
    avatar: string;
    color: string;
    bio: string;
    photo?: Media | null;
    profileVisibility?: 'connections' | 'private';
}
export interface User extends Person {
    email: string;
    age: number;
    adultVerified: boolean;
    adultOptIn: boolean;
    adultEnabled: boolean;
}
export interface Contact extends Person {
    category: string;
}
export interface Preferences {
    theme: Theme;
    adultOptIn: boolean;
    notifications: {
        messages: boolean;
        groupActivity: boolean;
        conversations: boolean;
        comments: boolean;
        reactions: boolean;
        connections: boolean;
    };
}
export type Audience = {
    type: 'connections' | 'self';
} | {
    type: 'category';
    category: string;
} | {
    type: 'people';
    ids: string[];
} | {
    type: 'group';
    groupId: string;
};
export interface Poll {
    id: string;
    question: string;
    voted: string | null;
    options: {
        id: string;
        label: string;
        count: number;
    }[];
    closesAt: string | null;
    closed: boolean;
}
export interface Comment {
    id: string;
    post_id: string;
    author: Person;
    body: string;
    created: string;
}
export interface Post {
    id: string;
    author: Person;
    body: string;
    audience: Audience;
    adult: number;
    media: Media | null;
    mediaItems: Media[];
    created: string;
    likes: number;
    liked: boolean;
    comments: Comment[];
    poll: Poll | null;
    threadId: string | null;
    editedAt: string | null;
    canEdit: boolean;
    canDelete: boolean;
}
export interface MemberRole {
    userId: string;
    role: 'owner' | 'admin' | 'member';
}
export interface Group {
    id: string;
    name: string;
    emoji: string;
    adult: number;
    description: string;
    ownerId: string | null;
    photo: Media | null;
    role: 'owner' | 'admin' | 'member' | null;
    members: Person[];
    memberRoles: MemberRole[];
    notificationMuted: boolean;
}
export interface Reaction {
    emoji: string;
    count: number;
    mine: boolean;
}
export interface Reply {
    id: string;
    body: string;
    author: Person;
    deleted: boolean;
}
export interface Message {
    id: string;
    chat_id: string;
    author: Person;
    body: string;
    created: string;
    media: Media | null;
    poll: Poll | null;
    threadId: string | null;
    replyTo: Reply | null;
    reactions: Reaction[];
    editedAt: string | null;
    deleted: boolean;
    canEdit: boolean;
    canDelete: boolean;
    delivery: 'sent' | 'read';
}
export interface Chat {
    id: string;
    title: string;
    kind: 'private' | 'group' | 'thread';
    group_id: string | null;
    source_type: 'message' | 'post' | null;
    source_id: string | null;
    adult: number;
    created: string;
    avatar: string;
    color: string;
    memberCount: number;
    members: Person[];
    latest: {
        body: string;
        created: string;
        own: boolean;
    } | null;
    photo: Media | null;
    description: string;
    ownerId: string | null;
    role: 'owner' | 'admin' | 'member' | null;
    memberRoles: MemberRole[];
    unreadCount: number;
    readAt: string | null;
    notificationMuted: boolean;
}
export interface ChatResponse {
    chat: Chat;
    messages: Message[];
    source: {
        body: string;
        author: Person;
        kind: 'post' | 'message';
        deleted: boolean;
    } | null;
    nextCursor: string | null;
    typing: Person[];
}
export interface Notification {
    id: string;
    type: keyof Preferences['notifications'];
    actor: Person;
    title: string;
    body: string;
    created: string;
    readAt: string | null;
    chatId: string | null;
    postId: string | null;
}
export interface Invitation {
    id: string;
    category: string;
    expires: string | number;
    used: boolean;
    revoked: boolean;
}
export interface InviteResult {
    url: string;
    svg: string;
    category: string;
    expires: string;
    id: string;
}
export interface FeedResponse {
    posts: Post[];
    nextCursor: string | null;
}
export interface Bootstrap {
    user: User;
    contacts: Contact[];
    groups: Group[];
    chats: Chat[];
    posts: Post[];
    blocked: Person[];
    preferences: Preferences;
    notifications: Notification[];
    unreadNotifications: number;
    feedNextCursor: string | null;
}
export interface Session {
    user: User | null;
    demoEnabled: boolean;
    minimumAge: number;
}
