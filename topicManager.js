const fs = require('fs').promises;
const path = require('path');

/**
 * Topic Manager class for handling topic tracking and state management
 * Manages which topics have been seen, claimed, and their current status
 */
class TopicManager {
    constructor(dataFile = './topic_data.json') {
        this.dataFile = dataFile;
        this.topics = new Map(); // topicId -> topicData
        this.claimedTopics = new Map(); // topicId -> claimData
        this.loaded = false;
    }

    /**
     * Loads topic data from file
     */
    async load() {
        try {
            const data = await fs.readFile(this.dataFile, 'utf8');
            const parsed = JSON.parse(data);
            
            // Restore topics Map
            this.topics = new Map(parsed.topics || []);
            
            // Restore claimed topics Map
            this.claimedTopics = new Map(parsed.claimedTopics || []);
            
            this.loaded = true;
            console.log(`[TopicManager] Loaded ${this.topics.size} topics and ${this.claimedTopics.size} claimed topics`);
        } catch (error) {
            if (error.code === 'ENOENT') {
                // File doesn't exist, start fresh
                console.log('[TopicManager] No existing data file found, starting fresh');
                this.loaded = true;
            } else {
                console.error('[TopicManager] Error loading topic data:', error.message);
                throw error;
            }
        }
    }

    /**
     * Saves topic data to file
     */
    async save() {
        try {
            const data = {
                topics: Array.from(this.topics.entries()),
                claimedTopics: Array.from(this.claimedTopics.entries()),
                lastUpdated: new Date().toISOString()
            };
            
            await fs.writeFile(this.dataFile, JSON.stringify(data, null, 2));
            console.log(`[TopicManager] Saved ${this.topics.size} topics and ${this.claimedTopics.size} claimed topics`);
        } catch (error) {
            console.error('[TopicManager] Error saving topic data:', error.message);
            throw error;
        }
    }

    /**
     * Adds a new topic to tracking
     * @param {Object} topic - Topic object
     * @returns {boolean} True if topic is new, false if already exists
     */
    addTopic(topic) {
        if (!topic || !topic.id) {
            console.warn('[TopicManager] Attempted to add topic without ID');
            return false;
        }

        if (this.topics.has(topic.id)) {
            return false; // Topic already exists
        }

        this.topics.set(topic.id, {
            ...topic,
            addedAt: new Date(),
            status: 'new'
        });

        console.log(`[TopicManager] Added new topic: ${topic.title} (ID: ${topic.id})`);
        return true;
    }

    /**
     * Gets all topics
     * @returns {Array} Array of topic objects
     */
    getAllTopics() {
        return Array.from(this.topics.values());
    }

    /**
     * Gets new topics (not yet claimed)
     * @returns {Array} Array of new topic objects
     */
    getNewTopics() {
        return Array.from(this.topics.values()).filter(topic => 
            !this.claimedTopics.has(topic.id)
        );
    }

    /**
     * Claims a topic for a user
     * @param {string} topicId - Topic ID
     * @param {Object} user - Discord user object
     * @returns {boolean} True if successfully claimed, false if already claimed
     */
    claimTopic(topicId, user) {
        if (this.claimedTopics.has(topicId)) {
            return false; // Already claimed
        }

        const topic = this.topics.get(topicId);
        if (!topic) {
            console.warn(`[TopicManager] Attempted to claim non-existent topic: ${topicId}`);
            return false;
        }

        this.claimedTopics.set(topicId, {
            topicId: topicId,
            claimedBy: {
                id: user.id,
                username: user.username,
                displayName: user.displayName || user.username
            },
            claimedAt: new Date(),
            status: 'claimed'
        });

        // Update topic status
        topic.status = 'claimed';
        topic.claimedBy = user.username;

        console.log(`[TopicManager] Topic ${topicId} claimed by ${user.username}`);
        return true;
    }

    /**
     * Gets claim information for a topic
     * @param {string} topicId - Topic ID
     * @returns {Object|null} Claim data or null if not claimed
     */
    getTopicClaim(topicId) {
        return this.claimedTopics.get(topicId) || null;
    }

    /**
     * Checks if a topic is claimed
     * @param {string} topicId - Topic ID
     * @returns {boolean} True if claimed, false otherwise
     */
    isTopicClaimed(topicId) {
        return this.claimedTopics.has(topicId);
    }

    /**
     * Gets topic by ID
     * @param {string} topicId - Topic ID
     * @returns {Object|null} Topic object or null if not found
     */
    getTopic(topicId) {
        return this.topics.get(topicId) || null;
    }

    /**
     * Removes old topics (older than specified days)
     * @param {number} daysOld - Number of days old to consider for removal
     */
    async cleanupOldTopics(daysOld = 30) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysOld);

        let removedCount = 0;
        for (const [topicId, topic] of this.topics.entries()) {
            if (topic.createdAt < cutoffDate) {
                this.topics.delete(topicId);
                this.claimedTopics.delete(topicId);
                removedCount++;
            }
        }

        if (removedCount > 0) {
            console.log(`[TopicManager] Cleaned up ${removedCount} old topics`);
            await this.save();
        }
    }

    /**
     * Gets statistics about topics
     * @returns {Object} Statistics object
     */
    getStats() {
        const totalTopics = this.topics.size;
        const claimedTopics = this.claimedTopics.size;
        const newTopics = totalTopics - claimedTopics;

        return {
            total: totalTopics,
            claimed: claimedTopics,
            new: newTopics,
            lastUpdated: new Date()
        };
    }
}

module.exports = TopicManager; 