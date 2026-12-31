import { file, glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

const baseSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  description: z.string().optional(),
  date: z.coerce.date().optional(),
  updated: z.coerce.date().optional(),
  draft: z.boolean().optional(),
  archive: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  socials: z.array(z.string()).optional(),
  series: z.string().optional(),
  indent: z.boolean().optional(),
  // Images uploaded via Pages CMS; referenced from the body by path.
  images: z.array(z.string()).optional(),
});

const notes = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/notes" }),
  schema: baseSchema.extend({
    date: z.coerce.date(),
    // For notes that live outside the site (e.g. a separate GitHub Pages
    // repo served at /turbo-encabulator/): listings link here instead, and
    // /notes/<id> becomes a redirect to it.
    href: z.string().optional(),
  }),
});

const projects = defineCollection({
  loader: file("src/content/projects.yaml"),
  schema: baseSchema.extend({
    title: z.string().optional(),
    date: z.coerce.date().optional(),
    demo: z.string().optional(),
    repo: z.string(),
    packageURL: z.string().optional(),
    pro: z.boolean().optional(),
    languages: z.array(z.string()).optional(),
  }),
});

const favorites = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/favorites" }),
  schema: z.object({
    title: z.string(),
    author: z.string().optional(),
    src: z.string().optional(),
    img: z.string().optional(),
    imgSrc: z.string().optional(),
  }),
});

const resumeEducation = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/resume/education" }),
  schema: z.object({
    degree: z.string(),
    org: z.string(),
    orgHref: z.string().optional(),
    location: z.string(),
    period: z.string(),
    order: z.number(),
  }),
});

const resumeExperience = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/resume/experience" }),
  schema: z.object({
    title: z.string(),
    org: z.string(),
    orgHref: z.string().optional(),
    location: z.string(),
    period: z.string(),
    order: z.number(),
  }),
});

const resumeSkills = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/resume/skills" }),
  schema: z.object({
    label: z.string(),
    items: z.array(z.string()),
    order: z.number(),
  }),
});

const resumePublications = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/resume/publications" }),
  schema: z.object({
    title: z.string(),
    venue: z.string(),
    href: z.string(),
    order: z.number(),
  }),
});

// Life events on /about, below the resume. Keep the fields in step with the
// `timeline` entry in .pages.yml: Pages CMS drops fields it doesn't know.
const timeline = defineCollection({
  loader: file("src/content/timeline.yaml"),
  schema: ({ image }) =>
    // Strict, so a misspelled or outdated field fails the build instead of
    // silently hiding a photo.
    z.strictObject({
      id: z.string(),
      date: z.coerce.date(),
      // How much of the date is known, and so shown. For "some time in 2019",
      // use 2019-01-01 with precision: year.
      precision: z.enum(["day", "month", "year"]).default("day"),
      title: z.string(),
      href: z.string().optional(),
      // Plain text under the title. Line breaks are kept.
      description: z.string().optional(),
      // Shown in this order.
      images: z
        .array(
          z.strictObject({
            // Relative to timeline.yaml, e.g. ../assets/timeline/photo.jpg.
            src: image(),
            // Also written on the photo, like a label on a Polaroid.
            alt: z.string(),
          }),
        )
        .optional(),
      // Shown in `npm run dev` only. The image files are still published.
      draft: z.boolean().optional(),
    }),
});

export const collections = {
  timeline,
  notes,
  projects,
  favorites,
  resumeEducation,
  resumeExperience,
  resumeSkills,
  resumePublications,
};
