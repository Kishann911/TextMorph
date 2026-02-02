import { EventEmitter } from 'node:events';
import { createLogger } from './logger';

const logger = createLogger('event-bus');

type EventCallback = (data: any) => void;

class EnhancedEventBus {
    private localEmitter = new EventEmitter();
    private redisPub: any;
    private redisSub: any;

    constructor() {
        this.localEmitter.setMaxListeners(100);
    }

    /**
     * Initialize with Redis for distributed events
     */
    async initRedis(redisUrl: string) {
        const Redis = (await import('ioredis')).default;
        this.redisPub = new Redis(redisUrl);
        this.redisSub = new Redis(redisUrl);

        this.redisSub.on('message', (channel: string, message: string) => {
            const data = JSON.parse(message);
            this.localEmitter.emit(channel, data);
        });
    }

    /**
     * Publish an event (local and distributed)
     */
    async publish(channel: string, data: any) {
        const payload = {
            ...data,
            _timestamp: Date.now(),
            _eventId: Math.random().toString(36).substring(7)
        };

        // Local emit
        this.localEmitter.emit(channel, payload);

        // Redis publish
        if (this.redisPub) {
            await this.redisPub.publish(channel, JSON.stringify(payload));
        }

        logger.debug(`Published event to ${channel}`, { eventId: payload._eventId });
    }

    /**
     * Subscribe to a channel
     */
    subscribe(channel: string, callback: EventCallback) {
        this.localEmitter.on(channel, callback);
        if (this.redisSub) {
            this.redisSub.subscribe(channel);
        }
        return () => {
            this.localEmitter.off(channel, callback);
        };
    }

    /**
     * Request-Response pattern over events
     */
    async request(channel: string, data: any, timeout = 30000): Promise<any> {
        const requestId = Math.random().toString(36).substring(7);
        const replyChannel = `reply:${channel}:${requestId}`;

        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.localEmitter.off(replyChannel, onReply);
                reject(new Error(`Event request timed out on ${channel}`));
            }, timeout);

            const onReply = (response: any) => {
                clearTimeout(timer);
                this.localEmitter.off(replyChannel, onReply);
                resolve(response);
            };

            this.localEmitter.on(replyChannel, onReply);
            this.publish(channel, { ...data, _replyTo: replyChannel });
        });
    }
}

export const eventBus = new EnhancedEventBus();
