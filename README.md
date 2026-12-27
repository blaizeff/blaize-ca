# Blaize.ca - My Portfolio Website

A responsive portfolio website built with Next.js, TypeScript, and Tailwind CSS.

## Features

- Responsive design optimized for all devices
- SEO optimization with meta tags and structured data
- TypeScript
- Tailwind CSS
- Accessible design with ARIA labels

## Tech Stack

- **Framework**: Next.js 13+
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Icons**: Tabler Icons
- **Animations**: Framer Motion

## Deployment

The site is exported as plain files and served by Cloudflare Workers static assets. Cloudflare builds and deploys every push to the `main` branch, using these settings:

- **Root directory**: `nextjs-docker`
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`

## License

MIT
