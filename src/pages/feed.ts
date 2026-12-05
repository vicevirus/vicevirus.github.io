import rss from '@astrojs/rss'
import type { APIRoute } from 'astro'
import { getAllPosts, getDatabase } from '../lib/notion/client'
import { getPostLink } from '../lib/blog-helpers'

export const GET: APIRoute = async ({ site }) => {
  const [posts, database] = await Promise.all([getAllPosts(), getDatabase()])

  return rss({
    title: database.Title,
    description: database.Description,
    site: site!,
    items: posts.map((post) => ({
      link: new URL(getPostLink(post.Slug), site).toString(),
      title: post.Title,
      description: post.Excerpt,
      pubDate: new Date(post.Date),
    })),
  })
}
