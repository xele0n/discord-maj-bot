const axios = require('axios');
const cheerio = require('cheerio');

/**
 * Forum scraper class for XenForo forums
 * Handles parsing of forum pages and extracting topic information
 */
class ForumScraper {
    constructor(forumUrl) {
        this.forumUrl = forumUrl;
        this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
    }

    /**
     * Fetches the forum page and extracts topic information
     * @returns {Promise<Array>} Array of topic objects
     */
    async scrapeTopics() {
        try {
            console.log(`[ForumScraper] Fetching forum page: ${this.forumUrl}`);
            
            // Fetch the forum page
            const response = await axios.get(this.forumUrl, {
                headers: {
                    'User-Agent': this.userAgent,
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.5',
                    'Accept-Encoding': 'gzip, deflate',
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1'
                },
                timeout: 10000
            });

            // Parse the HTML content
            const $ = cheerio.load(response.data);
            const topics = [];

            // XenForo typically uses .structItem for topic listings
            // This selector may need adjustment based on the specific forum structure
            $('.structItem--thread, .structItem, .discussionListItem').each((index, element) => {
                try {
                    const topic = this.parseTopicElement($, element);
                    if (topic) {
                        topics.push(topic);
                    }
                } catch (error) {
                    console.error(`[ForumScraper] Error parsing topic element ${index}:`, error.message);
                }
            });

            console.log(`[ForumScraper] Found ${topics.length} topics`);
            return topics;

        } catch (error) {
            console.error('[ForumScraper] Error fetching forum page:', error.message);
            throw error;
        }
    }

    /**
     * Parses a single topic element from the forum page
     * @param {Object} $ - Cheerio object
     * @param {Object} element - DOM element
     * @returns {Object|null} Topic object or null if parsing fails
     */
    parseTopicElement($, element) {
        try {
            const $element = $(element);

            // Extract topic title and link
            const titleElement = $element.find('.structItem-title a, .title a, .discussionTitle a').first();
            const title = titleElement.text().trim();
            const relativeUrl = titleElement.attr('href');
            
            if (!title || !relativeUrl) {
                return null;
            }

            // Construct full URL
            const fullUrl = relativeUrl.startsWith('http') ? relativeUrl : new URL(relativeUrl, this.forumUrl).href;

            // Extract creation date
            const dateElement = $element.find('.structItem-startDate time, .startDate time, .discussionMeta time').first();
            const dateText = dateElement.attr('datetime') || dateElement.text().trim();
            
            // Parse the date
            let creationDate;
            if (dateText) {
                creationDate = new Date(dateText);
                if (isNaN(creationDate.getTime())) {
                    // Fallback: try to parse common date formats
                    creationDate = this.parseDateString(dateText);
                }
            }

            // Extract author information
            const authorElement = $element.find('.structItem-parts a, .author a, .discussionAuthor a').first();
            const author = authorElement.text().trim();

            // Extract topic ID from URL or element
            const topicId = this.extractTopicId(relativeUrl) || this.extractTopicId($element.attr('id'));

            return {
                id: topicId,
                title: title,
                url: fullUrl,
                author: author,
                createdAt: creationDate || new Date(),
                scrapedAt: new Date()
            };

        } catch (error) {
            console.error('[ForumScraper] Error parsing topic element:', error.message);
            return null;
        }
    }

    /**
     * Extracts topic ID from URL or element ID
     * @param {string} text - URL or element ID
     * @returns {string|null} Topic ID or null
     */
    extractTopicId(text) {
        if (!text) return null;
        
        // Try to extract ID from various patterns
        const patterns = [
            /threads\/([^\/]+)/,           // threads/topic-name.123/
            /threads\/(\d+)/,              // threads/123/
            /topics\/(\d+)/,               // topics/123/
            /(\d+)$/,                      // ending with numbers
            /thread-(\d+)/,                // thread-123
            /topic-(\d+)/                  // topic-123
        ];

        for (const pattern of patterns) {
            const match = text.match(pattern);
            if (match) {
                return match[1];
            }
        }

        return null;
    }

    /**
     * Parses date string in various formats
     * @param {string} dateString - Date string to parse
     * @returns {Date|null} Parsed date or null
     */
    parseDateString(dateString) {
        if (!dateString) return null;

        // Common date formats
        const formats = [
            /(\d{1,2})\/(\d{1,2})\/(\d{4})/,                    // MM/DD/YYYY
            /(\d{1,2})-(\d{1,2})-(\d{4})/,                      // MM-DD-YYYY
            /(\d{4})-(\d{1,2})-(\d{1,2})/,                      // YYYY-MM-DD
            /(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+(\d{4})/i  // Russian format
        ];

        for (const format of formats) {
            const match = dateString.match(format);
            if (match) {
                if (format.source.includes('января|февраля')) {
                    // Russian month names
                    const monthNames = {
                        'января': 0, 'февраля': 1, 'марта': 2, 'апреля': 3,
                        'мая': 4, 'июня': 5, 'июля': 6, 'августа': 7,
                        'сентября': 8, 'октября': 9, 'ноября': 10, 'декабря': 11
                    };
                    const day = parseInt(match[1]);
                    const month = monthNames[match[2].toLowerCase()];
                    const year = parseInt(match[3]);
                    return new Date(year, month, day);
                } else {
                    // Standard numeric format
                    const parts = match.slice(1).map(Number);
                    if (parts[0] > 1000) {
                        // YYYY-MM-DD format
                        return new Date(parts[0], parts[1] - 1, parts[2]);
                    } else {
                        // MM/DD/YYYY or MM-DD-YYYY format
                        return new Date(parts[2], parts[0] - 1, parts[1]);
                    }
                }
            }
        }

        return null;
    }
}

module.exports = ForumScraper; 