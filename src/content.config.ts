import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { collegeSchema } from './lib/schema.ts';

const base = process.env.USE_FIXTURES ? './tests/fixtures/colleges' : './src/data/colleges';

export const collections = {
  colleges: defineCollection({ loader: glob({ pattern: '*.yaml', base }), schema: collegeSchema }),
  guides: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/guides' }),
    schema: z.object({ title: z.string(), description: z.string(), updated: z.string() }),
  }),
};
