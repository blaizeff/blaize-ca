/** @type {import('next').NextConfig} */
module.exports = {
  // Writes the whole site as plain files to out/, which Cloudflare serves.
  output: "export",
  images: { unoptimized: true },
};
