type LogLevel = 'info' | 'warn' | 'error' | 'debug';

class Logger {
    private serviceName: string;

    constructor(serviceName: string) {
        this.serviceName = serviceName;
    }

    private log(level: LogLevel, message: string, meta: Record<string, any> = {}) {
        const timestamp = new Date().toISOString();
        const requestId = meta.requestId || 'no-request-id';

        const logData = {
            timestamp,
            level: level.toUpperCase(),
            service: this.serviceName,
            requestId,
            message,
            ...meta
        };

        // Standardized structured logging for production observation
        console.log(JSON.stringify(logData));
    }

    info(message: string, meta: Record<string, any> = {}) {
        this.log('info', message, meta);
    }

    warn(message: string, meta: Record<string, any> = {}) {
        this.log('warn', message, meta);
    }

    error(message: string, meta: Record<string, any> = {}) {
        this.log('error', message, meta);
    }

    debug(message: string, meta: Record<string, any> = {}) {
        if (process.env.NODE_ENV === 'development') {
            this.log('debug', message, meta);
        }
    }

    /**
     * Log performance metrics for observability
     */
    metric(name: string, value: number, unit: string = 'ms', meta: Record<string, any> = {}) {
        this.log('info', `METRIC: ${name}`, {
            metric: { name, value, unit },
            ...meta
        });
    }

    /**
     * Start a trace span (returns a function to end it and log duration)
     */
    startTrace(operation: string, meta: Record<string, any> = {}) {
        const start = performance.now();
        this.info(`Starting operation: ${operation}`, meta);

        return (endMeta: Record<string, any> = {}) => {
            const duration = performance.now() - start;
            this.metric(operation, duration, 'ms', { ...meta, ...endMeta });
        };
    }
}

export const createLogger = (serviceName: string) => new Logger(serviceName);
