// Load environment variables
require('dotenv').config();

module.exports = {
    // Discord Bot Configuration
    DISCORD_TOKEN: process.env.DISCORD_TOKEN,
    DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID,
    
    // Channel and Role IDs
    NOTIFICATION_CHANNEL_ID: process.env.NOTIFICATION_CHANNEL_ID,
    PING_ROLE_ID: process.env.PING_ROLE_ID,
    
    // Forum Configuration
    FORUM_URL: process.env.FORUM_URL || 'https://forum.majestic-rp.ru/forums/obrashcheniya.394/',
    CHECK_INTERVAL_MINUTES: parseInt(process.env.CHECK_INTERVAL_MINUTES) || 5,
    
    // Database (optional - for persistence)
    DATABASE_URL: process.env.DATABASE_URL
}; 