type ServiceState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreaker {
    private state: ServiceState = 'CLOSED';
    private failureCount: number = 0;
    private lastFailureTime: number = 0;
    private failureThreshold: number;
    private resetTimeout: number;

    constructor(failureThreshold: number = 5, resetTimeout: number = 60000) {
        this.failureThreshold = failureThreshold;
        this.resetTimeout = resetTimeout;
    }

    async execute<T>(fn: () => Promise<T>): Promise<T> {
        if (this.state === 'OPEN') {
            if (Date.now() - this.lastFailureTime > this.resetTimeout) {
                this.state = 'HALF_OPEN';
            } else {
                throw new Error('Circuit Breaker is OPEN');
            }
        }

        try {
            const result = await fn();
            this.onSuccess();
            return result;
        } catch (error) {
            this.onFailure();
            throw error;
        }
    }

    private onSuccess() {
        this.failureCount = 0;
        this.state = 'CLOSED';
    }

    private onFailure() {
        this.failureCount++;
        this.lastFailureTime = Date.now();
        if (this.failureCount >= this.failureThreshold) {
            this.state = 'OPEN';
        }
    }

    getState() {
        return this.state;
    }
}

// Singleton instances for external services
export const visionCircuitBreaker = new CircuitBreaker(3, 30000); // 3 failures, 30s reset
export const s3CircuitBreaker = new CircuitBreaker(5, 60000); // 5 failures, 60s reset
