// Films for the theater (/projects/theater), each with a riff track.
//
// Every film here must be in the public domain. Video is streamed straight
// from the Internet Archive, so nothing large is stored in this repo.
//
// Riffs are timed in seconds from the start of `src`. They show as speech
// bubbles above whoever says them; `dur` overrides the length worked out from
// the riff's word count. To retime or add riffs, use the theater's
// "write a riff" button (R), then export and paste the JSON in here.

export type Speaker = "ada" | "mort" | "pip";

export type Riff = {
  t: number;
  who: Speaker;
  text: string;
  dur?: number;
};

export type Film = {
  id: string;
  title: string;
  year: number;
  director: string;
  runtime: string;
  src: string;
  sourcePage: string;
  rights: string;
  blurb: string;
  riffs: Riff[];
};

export const SPEAKERS: Record<Speaker, { name: string; blurb: string }> = {
  ada: { name: "Ada", blurb: "Hair in a bun, opinions in order." },
  mort: { name: "Mort", blurb: "Wears a hat indoors. Has seen it all." },
  pip: { name: "Pip", blurb: "A cat. Here for the warmth of the projector." },
};

export const FILMS: Film[] = [
  {
    id: "night-of-the-living-dead",
    title: "Night of the Living Dead",
    year: 1968,
    director: "George A. Romero",
    runtime: "96 min",
    // archive.org/download redirects to whichever mirror holds the file;
    // it answers range requests, so seeking doesn't need the whole file.
    src: "https://archive.org/download/night_of_the_living_dead_dvd/Night.mp4",
    sourcePage: "https://archive.org/details/night_of_the_living_dead_dvd",
    rights:
      "Public domain in the US: it was released without a valid copyright notice.",
    blurb:
      "A brother and sister visit a grave in rural Pennsylvania. It goes poorly.",
    riffs: [
      { t: 16, who: "ada", text: "Ah, the scenic route. Through 1968." },
      {
        t: 30,
        who: "mort",
        text: "Somewhere out there, a road is being very, very winding.",
      },
      {
        t: 46,
        who: "pip",
        text: "Credits. My favorite part. You can nap through them.",
      },
      {
        t: 61,
        who: "mort",
        text: "Special effects budget: one jar of chocolate syrup and a dream.",
      },
      { t: 77, who: "ada", text: "Continuity: Betty. Betty saw everything." },
      {
        t: 92,
        who: "ada",
        text: "Finally, a car. I was worried the road would have to play every part.",
      },
      {
        t: 112,
        who: "mort",
        text: "A cemetery flag. Patriotic AND foreboding.",
      },
      {
        t: 124,
        who: "pip",
        text: "Directed by George A. Romero. The A stands for 'Aaaah!'",
      },
      {
        t: 138,
        who: "ada",
        text: "She looks thrilled to be here. Same, honestly.",
      },
      {
        t: 152,
        who: "mort",
        text: "Three hours in the car to leave a wreath. Ever heard of mail?",
      },
      {
        t: 167,
        who: "pip",
        text: "This car smells like a long drive and a short temper.",
      },
      {
        t: 183,
        who: "ada",
        text: "He's been complaining since the opening credits. Literally the credits.",
      },
      {
        t: 199,
        who: "mort",
        text: "Look at those glasses. That's a man who returns his library books late.",
      },
      {
        t: 214,
        who: "ada",
        text: "Nothing says 'weekend getaway' like a cemetery at dusk.",
      },
      {
        t: 229,
        who: "pip",
        text: "There's a man in the back. Just standing there. Cat behavior, honestly.",
      },
      {
        t: 245,
        who: "mort",
        text: "Background extra, union local 1968. Paid by the shuffle.",
      },
      {
        t: 262,
        who: "ada",
        text: "Johnny, the grave can't hear your sighing. Neither can she. She's tuned you out.",
      },
      {
        t: 276,
        who: "mort",
        text: "He's squinting at that wreath like it's a parking ticket.",
      },
      { t: 292, who: "pip", text: "Never trust a man in a tie like that." },
      {
        t: 307,
        who: "ada",
        text: "Here it comes. The line every horror fan says to their little sister.",
      },
      { t: 321, who: "mort", text: "Don't say it. Don't say it." },
      { t: 342, who: "pip", text: "He said it.", dur: 2.5 },
      {
        t: 354,
        who: "ada",
        text: "Karma keeps a schedule, Johnny. And it's walking this way.",
      },
      {
        t: 371,
        who: "mort",
        text: "Turn around, Barbara... no, the OTHER way.",
      },
      {
        t: 391,
        who: "pip",
        text: "Sir, this is a cemetery. Please wait to be seated.",
      },
      { t: 406, who: "ada", text: "Maybe he just wants directions." },
      {
        t: 422,
        who: "mort",
        text: "Fight! Fight! ...oh, that's terrible fighting.",
      },
      {
        t: 438,
        who: "pip",
        text: "And that's the end of Johnny's gravestone-reading career.",
      },
      {
        t: 453,
        who: "ada",
        text: "Run, Barbara! Johnny had the car keys, but run!",
      },
      {
        t: 469,
        who: "mort",
        text: "Rule one of horror: the keys are always in the other guy's pocket.",
      },
      {
        t: 486,
        who: "pip",
        text: "A rock through the window. The original smash-and-grab.",
      },
      { t: 501, who: "ada", text: "You have to admire the work ethic." },
      {
        t: 519,
        who: "mort",
        text: "Off goes the parking brake. Gravity: finally, someone on her side.",
      },
      {
        t: 539,
        who: "pip",
        text: "The car parked itself in a tree. Insurance is going to love this.",
      },
      {
        t: 556,
        who: "ada",
        text: "Ten out of ten running form. In heels, no less.",
      },
      {
        t: 574,
        who: "mort",
        text: "Every horror movie is a real estate tour if you think about it.",
      },
      {
        t: 598,
        who: "pip",
        text: "A farmhouse! Nothing bad ever happens in a farmhouse.",
      },
      {
        t: 616,
        who: "ada",
        text: "Lovely place. Needs curtains. And possibly boards.",
      },
      {
        t: 634,
        who: "mort",
        text: "Knock knock. Who's there? Nobody. That's the problem.",
      },
    ],
  },
];

/** How long a riff stays on screen: its own `dur`, or about 3 words a second. */
export function riffDuration(riff: Riff): number {
  if (riff.dur) return riff.dur;
  const words = riff.text.trim().split(/\s+/).length;
  return Math.min(6, Math.max(2.5, 1.2 + words * 0.33));
}
