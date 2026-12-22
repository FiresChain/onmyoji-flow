export type LongContent =
  | {
      kind: "author";
      name: string;
      bio: string;
      avatar: string;
      showName: boolean;
      showBio: boolean;
      showAvatar: boolean;
    }
  | { kind: "cover"; url: string };

export type SavedContent = LongContent & { id: string };
export type ContentKind = LongContent["kind"];
export type ContentLibrary = {
  items: SavedContent[];
  defaults: Partial<Record<ContentKind, string>>;
};

// A blank PVP tab has no generated nodes yet. Keep its own copy until first layout.
export type PendingLongContent = {
  author?: { name: string; bio: string; avatar: string };
  cover?: string;
};
