import { asset } from "@/lib/asset";
import type { Gender, Mood } from "@/lib/types";

// The girl only has 5 poses so far; the rest fall back to the closest one.
const GIRL: Record<Mood, string> = {
  wave: "wave",
  idle: "idle",
  thinking: "idle",
  proud: "proud",
  hyped: "hyped",
  unimpressed: "unimpressed",
  annoyed: "unimpressed",
  laughing: "hyped",
  pointing: "wave",
  tada: "hyped",
  cool: "proud",
};
const BOY: Record<Mood, string> = {
  wave: "wave",
  idle: "idle",
  thinking: "thinking",
  proud: "proud",
  hyped: "hyped",
  unimpressed: "unimpressed",
  annoyed: "annoyed",
  laughing: "laughing",
  pointing: "pointing",
  tada: "ta-da",
  cool: "cool",
};

export function buddySrc(gender: Gender, mood: Mood) {
  const pose = (gender === "girl" ? GIRL : BOY)[mood] ?? "idle";
  return asset(`/buddies/${gender}-${pose}.png`);
}

export function Buddy({
  gender,
  mood,
  size = 160,
  className = "",
}: {
  gender: Gender;
  mood: Mood;
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={`${gender}-${mood}`}
      src={buddySrc(gender, mood)}
      alt=""
      className={`buddy ${className}`}
      style={{ height: size, width: "auto" }}
      draggable={false}
    />
  );
}
