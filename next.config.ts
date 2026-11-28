import type { NextConfig } from 'next'
const config: NextConfig = { serverExternalPackages: ['@electric-sql/pglite', 'pg'], devIndicators: false, agentRules: false, htmlLimitedBots: /KAKAOTALK|kakaocorp|facebookexternalhit|Facebot|Instagram|Twitterbot|Googlebot|Slackbot|Discordbot|WhatsApp/i }
export default config
