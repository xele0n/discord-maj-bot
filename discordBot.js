const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const config = require('./config');

/**
 * Discord Bot class for handling Discord interactions and notifications
 * Manages Discord client, embeds, buttons, and user interactions
 */
class DiscordBot {
    constructor(topicManager) {
        this.client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.MessageContent
            ]
        });
        
        this.topicManager = topicManager;
        this.notificationChannel = null;
        this.pingRole = null;
        
        this.setupEventHandlers();
    }

    /**
     * Sets up Discord event handlers
     */
    setupEventHandlers() {
        // Bot ready event
        this.client.once('ready', () => {
            console.log(`[DiscordBot] Logged in as ${this.client.user.tag}`);
            this.initializeChannels();
        });

        // Interaction create event (for button clicks)
        this.client.on('interactionCreate', async (interaction) => {
            if (!interaction.isButton()) return;
            
            try {
                await this.handleButtonInteraction(interaction);
            } catch (error) {
                console.error('[DiscordBot] Error handling button interaction:', error);
                await interaction.reply({ 
                    content: 'Произошла ошибка при обработке запроса.', 
                    ephemeral: true 
                });
            }
        });

        // Error handling
        this.client.on('error', (error) => {
            console.error('[DiscordBot] Discord client error:', error);
        });
    }

    /**
     * Initializes Discord channels and roles
     */
    async initializeChannels() {
        try {
            // Get the notification channel
            this.notificationChannel = await this.client.channels.fetch(config.NOTIFICATION_CHANNEL_ID);
            if (!this.notificationChannel) {
                throw new Error(`Notification channel not found: ${config.NOTIFICATION_CHANNEL_ID}`);
            }

            // Get the ping role
            const guild = this.notificationChannel.guild;
            this.pingRole = await guild.roles.fetch(config.PING_ROLE_ID);
            if (!this.pingRole) {
                throw new Error(`Ping role not found: ${config.PING_ROLE_ID}`);
            }

            console.log(`[DiscordBot] Initialized channels and roles successfully`);
            console.log(`[DiscordBot] Notification channel: ${this.notificationChannel.name}`);
            console.log(`[DiscordBot] Ping role: ${this.pingRole.name}`);

        } catch (error) {
            console.error('[DiscordBot] Error initializing channels:', error.message);
            throw error;
        }
    }

    /**
     * Handles button interactions (claim/decline buttons)
     * @param {ButtonInteraction} interaction - Discord button interaction
     */
    async handleButtonInteraction(interaction) {
        const { customId, user } = interaction;
        
        // Parse the custom ID to get topic ID and action
        const [action, topicId] = customId.split(':');
        
        if (!topicId) {
            await interaction.reply({ 
                content: 'Неверный ID темы.', 
                ephemeral: true 
            });
            return;
        }

        const topic = this.topicManager.getTopic(topicId);
        if (!topic) {
            await interaction.reply({ 
                content: 'Тема не найдена.', 
                ephemeral: true 
            });
            return;
        }

        if (action === 'claim') {
            await this.handleClaimAction(interaction, topic, user);
        } else if (action === 'decline') {
            await this.handleDeclineAction(interaction, topic, user);
        } else {
            await interaction.reply({ 
                content: 'Неизвестное действие.', 
                ephemeral: true 
            });
        }
    }

    /**
     * Handles claim button action
     * @param {ButtonInteraction} interaction - Discord button interaction
     * @param {Object} topic - Topic object
     * @param {User} user - Discord user
     */
    async handleClaimAction(interaction, topic, user) {
        // Check if topic is already claimed
        if (this.topicManager.isTopicClaimed(topic.id)) {
            const claim = this.topicManager.getTopicClaim(topic.id);
            await interaction.reply({ 
                content: `Эта тема уже взята пользователем ${claim.claimedBy.displayName}.`, 
                ephemeral: true 
            });
            return;
        }

        // Claim the topic
        const claimed = this.topicManager.claimTopic(topic.id, user);
        if (!claimed) {
            await interaction.reply({ 
                content: 'Не удалось взять тему.', 
                ephemeral: true 
            });
            return;
        }

        // Update the original message with claimed status
        const claimedEmbed = this.createClaimedEmbed(topic, user);
        const claimedRow = this.createClaimedButtons(topic.id);

        await interaction.update({
            embeds: [claimedEmbed],
            components: [claimedRow]
        });

        // Save the updated data
        await this.topicManager.save();

        console.log(`[DiscordBot] Topic ${topic.id} claimed by ${user.username}`);
    }

    /**
     * Handles decline button action
     * @param {ButtonInteraction} interaction - Discord button interaction
     * @param {Object} topic - Topic object
     * @param {User} user - Discord user
     */
    async handleDeclineAction(interaction, topic, user) {
        await interaction.reply({ 
            content: `Вы отклонили тему "${topic.title}".`, 
            ephemeral: true 
        });
        
        console.log(`[DiscordBot] Topic ${topic.id} declined by ${user.username}`);
    }

    /**
     * Creates an embed for new topic notifications
     * @param {Object} topic - Topic object
     * @returns {EmbedBuilder} Discord embed
     */
    createNewTopicEmbed(topic) {
        const embed = new EmbedBuilder()
            .setColor(0x0099FF)
            .setTitle(`📋 Новая тема: ${topic.title}`)
            .setURL(topic.url)
            .setDescription(`**Ссылка:** [Открыть тему](${topic.url})`)
            .addFields(
                { 
                    name: '📅 Дата создания', 
                    value: this.formatDate(topic.createdAt), 
                    inline: true 
                },
                { 
                    name: '👤 Автор', 
                    value: topic.author || 'Неизвестно', 
                    inline: true 
                }
            )
            .setFooter({ 
                text: `ID: ${topic.id} • Majestic RP Forum Bot`,
                iconURL: this.client.user.displayAvatarURL()
            })
            .setTimestamp();

        return embed;
    }

    /**
     * Creates an embed for claimed topics
     * @param {Object} topic - Topic object
     * @param {User} user - Discord user who claimed it
     * @returns {EmbedBuilder} Discord embed
     */
    createClaimedEmbed(topic, user) {
        const embed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle(`✅ Взято: ${topic.title}`)
            .setURL(topic.url)
            .setDescription(`**Ссылка:** [Открыть тему](${topic.url})`)
            .addFields(
                { 
                    name: '👤 Взято пользователем', 
                    value: `<@${user.id}>`, 
                    inline: true 
                },
                { 
                    name: '📅 Дата взятия', 
                    value: this.formatDate(new Date()), 
                    inline: true 
                },
                { 
                    name: '📅 Дата создания', 
                    value: this.formatDate(topic.createdAt), 
                    inline: true 
                }
            )
            .setFooter({ 
                text: `ID: ${topic.id} • Majestic RP Forum Bot`,
                iconURL: this.client.user.displayAvatarURL()
            })
            .setTimestamp();

        return embed;
    }

    /**
     * Creates action buttons for new topics
     * @param {string} topicId - Topic ID
     * @returns {ActionRowBuilder} Discord action row with buttons
     */
    createNewTopicButtons(topicId) {
        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId(`claim:${topicId}`)
                    .setLabel('✅ Взять')
                    .setStyle(ButtonStyle.Success)
                    .setEmoji('✅'),
                new ButtonBuilder()
                    .setCustomId(`decline:${topicId}`)
                    .setLabel('❌ Отклонить')
                    .setStyle(ButtonStyle.Danger)
                    .setEmoji('❌')
            );

        return row;
    }

    /**
     * Creates action buttons for claimed topics
     * @param {string} topicId - Topic ID
     * @returns {ActionRowBuilder} Discord action row with buttons
     */
    createClaimedButtons(topicId) {
        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId(`claimed:${topicId}`)
                    .setLabel('✅ Взято')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('✅')
                    .setDisabled(true)
            );

        return row;
    }

    /**
     * Formats a date for display
     * @param {Date} date - Date to format
     * @returns {string} Formatted date string
     */
    formatDate(date) {
        if (!date) return 'Неизвестно';
        
        const now = new Date();
        const diffTime = Math.abs(now - date);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
            return 'Сегодня';
        } else if (diffDays === 2) {
            return 'Вчера';
        } else if (diffDays <= 7) {
            return `${diffDays - 1} дней назад`;
        } else {
            return date.toLocaleDateString('ru-RU', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        }
    }

    /**
     * Sends a notification for a new topic
     * @param {Object} topic - Topic object
     */
    async sendNewTopicNotification(topic) {
        try {
            if (!this.notificationChannel) {
                throw new Error('Notification channel not initialized');
            }

            const embed = this.createNewTopicEmbed(topic);
            const buttons = this.createNewTopicButtons(topic.id);

            // Send notification with role ping
            const message = await this.notificationChannel.send({
                content: `<@&${config.PING_ROLE_ID}> Новая тема на форуме!`,
                embeds: [embed],
                components: [buttons]
            });

            console.log(`[DiscordBot] Sent notification for topic: ${topic.title}`);
            return message;

        } catch (error) {
            console.error('[DiscordBot] Error sending notification:', error.message);
            throw error;
        }
    }

    /**
     * Logs in to Discord
     */
    async login() {
        try {
            await this.client.login(config.DISCORD_TOKEN);
        } catch (error) {
            console.error('[DiscordBot] Error logging in:', error.message);
            throw error;
        }
    }

    /**
     * Gets the Discord client
     * @returns {Client} Discord client
     */
    getClient() {
        return this.client;
    }

    /**
     * Checks if the bot is ready
     * @returns {boolean} True if ready, false otherwise
     */
    isReady() {
        return this.client.isReady();
    }
}

module.exports = DiscordBot; 