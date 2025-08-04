const ForumMonitor = require('./forumMonitor');
const config = require('./config');

/**
 * Main application entry point
 * Initializes and runs the forum monitoring Discord bot
 */
async function main() {
    console.log('🚀 Starting Majestic RP Forum Bot...');
    console.log('=====================================');

    // Validate configuration
    validateConfig();

    const monitor = new ForumMonitor();

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
        console.log('\n🛑 Received SIGINT, shutting down gracefully...');
        await monitor.shutdown();
        process.exit(0);
    });

    process.on('SIGTERM', async () => {
        console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
        await monitor.shutdown();
        process.exit(0);
    });

    // Handle uncaught exceptions
    process.on('uncaughtException', async (error) => {
        console.error('💥 Uncaught Exception:', error);
        await monitor.shutdown();
        process.exit(1);
    });

    process.on('unhandledRejection', async (reason, promise) => {
        console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
        await monitor.shutdown();
        process.exit(1);
    });

    try {
        // Initialize the monitor
        await monitor.initialize();
        
        // Start monitoring
        await monitor.start();
        
        console.log('✅ Bot is now running and monitoring the forum!');
        console.log(`📊 Monitoring: ${config.FORUM_URL}`);
        console.log(`⏰ Check interval: ${config.CHECK_INTERVAL_MINUTES} minutes`);
        console.log(`📢 Notification channel: ${config.NOTIFICATION_CHANNEL_ID}`);
        console.log(`🔔 Ping role: ${config.PING_ROLE_ID}`);
        console.log('=====================================');
        console.log('Press Ctrl+C to stop the bot');

        // Log status every hour
        setInterval(() => {
            const status = monitor.getStatus();
            console.log(`📊 Status: Running=${status.isRunning}, Topics=${status.topicStats.total}, New=${status.topicStats.new}, Claimed=${status.topicStats.claimed}`);
        }, 60 * 60 * 1000); // Every hour

    } catch (error) {
        console.error('❌ Failed to start bot:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

/**
 * Validates the configuration
 */
function validateConfig() {
    const requiredFields = [
        'DISCORD_TOKEN',
        'DISCORD_CLIENT_ID', 
        'NOTIFICATION_CHANNEL_ID',
        'PING_ROLE_ID'
    ];

    const missingFields = requiredFields.filter(field => !config[field]);
    
    if (missingFields.length > 0) {
        console.error('❌ Missing required configuration fields:');
        missingFields.forEach(field => {
            console.error(`   - ${field}`);
        });
        console.error('\nPlease check your environment variables or config.js file.');
        process.exit(1);
    }

    // Validate Discord token format
    if (!config.DISCORD_TOKEN.startsWith('MTA') && !config.DISCORD_TOKEN.startsWith('MTI')) {
        console.warn('⚠️  Discord token format looks unusual. Please verify your token is correct.');
    }

    // Validate channel and role IDs
    if (!/^\d+$/.test(config.NOTIFICATION_CHANNEL_ID)) {
        console.error('❌ Invalid notification channel ID format');
        process.exit(1);
    }

    if (!/^\d+$/.test(config.PING_ROLE_ID)) {
        console.error('❌ Invalid ping role ID format');
        process.exit(1);
    }

    console.log('✅ Configuration validated successfully');
}

// Start the application
if (require.main === module) {
    main().catch(error => {
        console.error('💥 Fatal error:', error);
        process.exit(1);
    });
}

module.exports = { main, validateConfig }; 