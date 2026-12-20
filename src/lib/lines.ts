import type { Mood } from "./types";

export type LineEvent =
  | "start"
  | "zone_done"
  | "next_zone"
  | "phone"
  | "away"
  | "back"
  | "frozen"
  | "encourage"
  | "halfway"
  | "doubt"
  | "trust"
  | "slow"
  | "camera_moved"
  | "finish"
  | "quit";

// {zone} = a zone name, {next} = the next zone, {count} = number of zones, {me} = the buddy's name.
// Tone: chill, upbeat best mate. Cheeky, never cruel. The first line of each list is an approved line where one exists.
const BANK: Record<LineEvent, { mood: Mood; lines: string[] }> = {
  start: {
    mood: "wave",
    lines: [
      "Ight bet, room reset time. I've split it into {count} zones, we're starting with the {next} cos that thing is NOT it rn",
      "Okay okay, {count} zones, one of you, one of me. {next} first, let's go",
      "Lock in time. I've got eyes on {count} zones. Hit the {next} first, I'm watching fr",
      "Room reset era starts now. {count} zones. {next} is up first, no pressure, slight pressure",
    ],
  },
  zone_done: {
    mood: "proud",
    lines: [
      "{zone}? Cleared. Lowkey proud of you ngl",
      "{zone} ATE. Next",
      "Yo the {zone} is looking clean clean. Love that for us",
      "{zone} done. See, you're him. Or her. You're THAT person",
      "Another one. {zone} is officially sorted",
      "{zone} said thank you. Genuinely",
    ],
  },
  next_zone: {
    mood: "pointing",
    lines: [
      "{next} is calling your name, go go go",
      "Now the {next}. Same energy pls",
      "Next stop: {next}. We move",
      "{next} time. Don't think, just start",
    ],
  },
  phone: {
    mood: "unimpressed",
    lines: [
      "Bro put the phone down, the floor is literally watching you",
      "Phone? In THIS economy? Put it down fam",
      "I can see the phone. The phone can see you. Put it down",
      "Nah nah nah, that TikTok will be there later, the mess won't clean itself",
      "Scrolling detected. I'm not mad, I'm just disappointed. Ok I'm a bit mad. Phone down",
    ],
  },
  away: {
    mood: "annoyed",
    lines: [
      "Hello?? Where'd you go? The room's still here",
      "You left me with the mess?? Come back",
      "If you're getting a bin bag, respect. If not, get back here",
      "Uhh I'm just gonna wait here. Alone. With the mess",
    ],
  },
  back: {
    mood: "wave",
    lines: [
      "There you are. Okay back to it",
      "They're back! Let's finish this",
      "Welcome back, the {next} missed you",
    ],
  },
  frozen: {
    mood: "unimpressed",
    lines: [
      "Hello?? You've been standing still for a minute, just pick one thing up fam",
      "You're buffering. Grab one thing, any thing",
      "Okay statue mode is cute but the {next} isn't gonna sort itself",
      "Tiny step: pick up ONE item. Go",
    ],
  },
  encourage: {
    mood: "hyped",
    lines: [
      "This is going crazy, keep going",
      "You're in the zone rn, don't stop",
      "The progress is progressing. Love it",
      "Main character cleaning arc fr",
      "Look at you go. Lowkey inspiring",
    ],
  },
  halfway: {
    mood: "hyped",
    lines: [
      "Halfway there! Room's already looking different",
      "Half done, we're cooking now",
    ],
  },
  doubt: {
    mood: "unimpressed",
    lines: [
      "Ehh, the {zone}? I barely saw you touch it. Tap again if you swear it's done",
      "Done? The {zone}? Be so serious. Tap again if it's really done",
      "Hmm, the {zone} looks the same to me. Tap again and I'll trust you",
    ],
  },
  trust: {
    mood: "cool",
    lines: [
      "Ight, I trust you. {zone} done",
      "Fine fine, {zone} done. I believe in you",
    ],
  },
  slow: {
    mood: "pointing",
    lines: [
      "The {next} has been waiting a while. Quick blitz?",
      "Let's give the {next} some love next",
      "Psst. The {next}. It's time",
    ],
  },
  camera_moved: {
    mood: "annoyed",
    lines: [
      "Woah, who moved me? Put me back where I can see the room",
      "Camera's moved, prop me back up so I can see",
    ],
  },
  finish: {
    mood: "tada",
    lines: [
      "WE ATE. Room went from crime scene to Pinterest. Before and after is going crazy",
      "WE ATE. Every zone done. Go look at that before and after",
      "Room reset complete. You actually did that. Proud of you fr",
    ],
  },
  quit: {
    mood: "proud",
    lines: [
      "Stopping here is still a W. Every bit counts",
      "That's a wrap for now. You still did something, that's the hardest part",
    ],
  },
};

const lastIndex: Partial<Record<LineEvent, number>> = {};

export function pickLine(
  event: LineEvent,
  vars: { zone?: string; next?: string; count?: number; me?: string } = {},
  rand: () => number = Math.random,
): { text: string; mood: Mood } {
  const entry = BANK[event];
  const n = entry.lines.length;
  let i = Math.floor(rand() * n);
  // Approved lines go first on the very first use, and never the same line twice in a row.
  if (lastIndex[event] === undefined) i = 0;
  else if (n > 1 && i === lastIndex[event]) i = (i + 1) % n;
  lastIndex[event] = i;
  const text = entry.lines[i]
    .replaceAll("{zone}", vars.zone ?? "that zone")
    .replaceAll("{next}", vars.next ?? "next zone")
    .replaceAll("{count}", String(vars.count ?? 4))
    .replaceAll("{me}", vars.me ?? "Twin");
  return { text: fixCaps(text), mood: entry.mood };
}

/** Capitalise the first letter when a line starts with a zone name. */
function fixCaps(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function resetLineMemory() {
  for (const k of Object.keys(lastIndex)) delete lastIndex[k as LineEvent];
}
