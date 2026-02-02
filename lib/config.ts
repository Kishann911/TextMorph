/**
 * Centralized Configuration & Feature Toggles
 */
export const CONFIG = {
    API_VERSION: 'v1',
    ENVIRONMENT: process.env.NODE_ENV || 'development',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    STORAGE: {
        USE_LOCAL: process.env.USE_LOCAL_STORAGE === 'true',
        BUCKET: process.env.S3_BUCKET || 'text-replacer-images',
    }
};

/**
 * Feature Flags - allow gradual rollout of new features
 */
export const FEATURES = {
    USE_GOOGLE_VISION: process.env.FEATURE_VISION === 'true', // Default to false if not set
    PARALLEL_BATCH_EDIT: true,
    ADVANCED_CLUSTERING: true,
    STRICT_SECURITY_HEADERS: true
};

/**
 * Helper to check feature availability
 */
export function isEnabled(feature: keyof typeof FEATURES): boolean {
    return FEATURES[feature] === true;
}
