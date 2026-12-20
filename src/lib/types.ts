export type Box = { x: number; y: number; w: number; h: number }; // normalized 0..1

export type Gender = "girl" | "boy";

export type Mood =
  | "wave"
  | "idle"
  | "thinking"
  | "proud"
  | "hyped"
  | "unimpressed"
  | "annoyed"
  | "laughing"
  | "pointing"
  | "tada"
  | "cool";

export type Zone = {
  id: string;
  name: string;
  box: Box;
};

export type Detection = { cls: string; score: number; box: Box };

/** What the session screen hands to the results screen (kept in this browser tab only). */
export type LastSession = {
  before: string; // JPEG data URL
  after: string;
  zones: { name: string; done: boolean }[];
  seconds: number;
  line: string;
  allDone: boolean;
};
