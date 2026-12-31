import type { Item } from "./model";
export type Actions = {
  fileTask?: {mode:string;pid?:string;itemId?:string;key:string};
  finishFiles?:()=>void;
  date11?:(item:Item)=>void;
  route10?:(page:string,tab?:string,project?:string)=>void;
  scope10?:string;
  avatar?: string;
  screen8?:string;
  launch8?:number;
  undo8?:(id:string)=>Promise<void>;
  switch8?:(id:string)=>void;
  detach8?:(id?:string,ai?:boolean)=>void;
  reveal8?:()=>void;
  items: Item[];
  projects: Item[];
  open: (x: Item) => void;
  edit: (x: Item) => void;
  file?: (f: File) => void;
  capture?: (x?: Partial<Item>) => void;
  create: (kind: string, init?: Partial<Item>, section?: string) => void;
  ws?: string;
  view?: (v: string, d?: string) => void;
  verify?: (items: Item[]) => Item[];
  reading?: { id: string; hash: string; page: number };
  openPaper?: (x: Item, hash: string, page: number) => void;
  agent?: (q: string, t?: Item, pdf?: PdfHandoff) => void;
  save: (
    items: Item[],
    message?: string,
    stable?: string,
    expected?: Record<string, number>,
  ) => Promise<void>;
  error: (e: unknown) => void;
  switchOpen: () => void;
};

export type PdfHandoff = {
  mode: "ask" | "note" | "task" | "summary";
  quote: string;
  page: number;
  hash: string;
};
