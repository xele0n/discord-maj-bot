const cron = require('node-cron');
const ForumScraper = require('./forumScraper');
const TopicManager = require('./topicManager');
const DiscordBot = require('./discordBot');
const config = require('./config');

/**
 * Forum Monitor class for coordinating forum scraping and Discord notifications
 * Handles periodic checking of the forum and manages the overall workflow
 */
class ForumMonitor {
    constructor() {
        this.forumScraper = new ForumScraper(config.FORUM_URL);
        this.topicManager = new TopicManager();
        this.discordBot = new DiscordBot(this.topicManager);
        this.isRunning = false;
        this.lastCheckTime = null;
        this.checkInterval = null;
    }

    /**
     * Initializes the forum monitor
     */
    async initialize() {
        try {
            console.log('[ForumMonitor] Initializing forum monitor...');

            // Load existing topic data
            await this.topicManager.load();
            console.log('[ForumMonitor] Topic manager initialized');

            // Login to Discord
            await this.discordBot.login();
            console.log('[ForumMonitor] Discord bot logged in');

            // Wait for Discord bot to be ready
            await this.waitForDiscordReady();

            console.log('[ForumMonitor] Initialization complete');
            return true;

        } catch (error) {
            console.error('[ForumMonitor] Error during initialization:', error.message);
            throw error;
        }
    }

    /**
     * Waits for Discord bot to be ready
     */
    async waitForDiscordReady() {
        return new Promise((resolve) => {
            const checkReady = () => {
                if (this.discordBot.isReady()) {
                    resolve();
                } else {
                    setTimeout(checkReady, 1000);
                }
            };
            checkReady();
        });
    }

    /**
     * Starts the forum monitoring
     */
    async start() {
        if (this.isRunning) {
            console.log('[ForumMonitor] Monitor is already running');
            return;
        }

        try {
            console.log('[ForumMonitor] Starting forum monitor...');

            // Perform initial check
            await this.checkForNewTopics();

            // Schedule periodic checks
            const cronExpression = `*/${config.CHECK_INTERVAL_MINUTES} * * * *`;
            this.checkInterval = cron.schedule(cronExpression, async () => {
                await this.checkForNewTopics();
            }, {
                scheduled: true,
                timezone: "Europe/Moscow"
            });

            this.isRunning = true;
            console.log(`[ForumMonitor] Monitor started. Checking every ${config.CHECK_INTERVAL_MINUTES} minutes`);

        } catch (error) {
            console.error('[ForumMonitor] Error starting monitor:', error.message);
            throw error;
        }
    }

    /**
     * Stops the forum monitoring
     */
    async stop() {
        if (!this.isRunning) {
            console.log('[ForumMonitor] Monitor is not running');
            return;
        }

        try {
            if (this.checkInterval) {
                this.checkInterval.stop();
                this.checkInterval = null;
            }

            this.isRunning = false;
            console.log('[ForumMonitor] Monitor stopped');

        } catch (error) {
            console.error('[ForumMonitor] Error stopping monitor:', error.message);
            throw error;
        }
    }

    /**
     * Checks for new topics on the forum
     */
    async checkForNewTopics() {
        try {
            console.log('[ForumMonitor] Checking for new topics...');
            this.lastCheckTime = new Date();

            // Scrape topics from forum
            const scrapedTopics = await this.forumScraper.scrapeTopics();
            
            if (!scrapedTopics || scrapedTopics.length === 0) {
                console.log('[ForumMonitor] No topics found on forum');
                return;
            }

            console.log(`[ForumMonitor] Found ${scrapedTopics.length} topics on forum`);

            // Process each topic
            let newTopicsCount = 0;
            for (const topic of scrapedTopics) {
                try {
                    // Check if this is a new topic
                    const isNew = this.topicManager.addTopic(topic);
                    
                    if (isNew) {
                        console.log(`[ForumMonitor] New topic found: ${topic.title}`);
                        
                        // Send Discord notification
                        await this.discordBot.sendNewTopicNotification(topic);
                        newTopicsCount++;
                        
                        // Small delay to avoid rate limiting
                        await this.sleep(1000);
                    }
                } catch (error) {
                    console.error(`[ForumMonitor] Error processing topic ${topic.title}:`, error.message);
                }
            }

            if (newTopicsCount > 0) {
                console.log(`[ForumMonitor] Sent notifications for ${newTopicsCount} new topics`);
                
                // Save updated topic data
                await this.topicManager.save();
            } else {
                console.log('[ForumMonitor] No new topics found');
            }

        } catch (error) {
            console.error('[ForumMonitor] Error checking for new topics:', error.message);
        }
    }

    /**
     * Performs a manual check for new topics
     */
    async manualCheck() {
        console.log('[ForumMonitor] Performing manual check...');
        await this.checkForNewTopics();
    }

    /**
     * Gets the current status of the monitor
     * @returns {Object} Status object
     */
    getStatus() {
        const stats = this.topicManager.getStats();
        
        return {
            isRunning: this.isRunning,
            lastCheckTime: this.lastCheckTime,
            checkIntervalMinutes: config.CHECK_INTERVAL_MINUTES,
            forumUrl: config.FORUM_URL,
            discordReady: this.discordBot.isReady(),
            topicStats: stats
        };
    }

    /**
     * Performs cleanup of old topics
     * @param {number} daysOld - Number of days old to consider for cleanup
     */
    async cleanupOldTopics(daysOld = 30) {
        try {
            console.log(`[ForumMonitor] Cleaning up topics older than ${daysOld} days...`);
            await this.topicManager.cleanupOldTopics(daysOld);
            console.log('[ForumMonitor] Cleanup completed');
        } catch (error) {
            console.error('[ForumMonitor] Error during cleanup:', error.message);
            throw error;
        }
    }

    /**
     * Utility function to sleep for a specified number of milliseconds
     * @param {number} ms - Milliseconds to sleep
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Gracefully shuts down the monitor
     */
    async shutdown() {
        try {
            console.log('[ForumMonitor] Shutting down...');
            
            // Stop the monitor
            await this.stop();
            
            // Save any pending data
            await this.topicManager.save();
            
            // Destroy Discord client
            if (this.discordBot.getClient()) {
                this.discordBot.getClient().destroy();
            }
            
            console.log('[ForumMonitor] Shutdown complete');
        } catch (error) {
            console.error('[ForumMonitor] Error during shutdown:', error.message);
        }
    }
}

module.exports = ForumMonitor; 