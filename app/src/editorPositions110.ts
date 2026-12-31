import type { Editor } from "@tiptap/core";

// Keep live ProseMirror positions out of the persisted workspace.
export const activeEditors = new WeakMap<Element, Editor>();
