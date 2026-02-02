"use client";

import { motion } from "framer-motion";
import { ScanSearch, AlertCircle, Loader2 } from "lucide-react";

interface TextDetectionCanvasProps {
    imageUrl: string;
    onDetect: () => void;
    isDetecting?: boolean;
    detectionError?: string | null;
}

export default function TextDetectionCanvas({
    imageUrl,
    onDetect,
    isDetecting = false,
    detectionError = null,
}: TextDetectionCanvasProps) {
    return (
        <div className="flex flex-col items-center">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-8"
            >
                <h2 className="text-5xl font-black mb-3 text-white">
                    Detect Text
                </h2>
                <p className="text-blue-200 text-lg">
                    AI will analyze your image and identify all text regions
                </p>
            </motion.div>

            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="relative rounded-3xl overflow-hidden bg-white/10 backdrop-blur-xl border border-white/20 p-6 max-w-4xl shadow-2xl"
            >
                <img
                    src={imageUrl}
                    alt="Uploaded"
                    className="w-full h-auto rounded-2xl shadow-lg"
                />

                {/* Scanning animation overlay */}
                {isDetecting && (
                    <motion.div
                        initial={{ top: 0 }}
                        animate={{ top: "100%" }}
                        transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "linear",
                        }}
                        className="absolute left-0 w-full h-2 bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-70 blur-sm"
                    />
                )}
            </motion.div>

            {/* Error message */}
            {detectionError && (
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-6 px-6 py-4 rounded-2xl bg-red-500/20 border border-red-400/50 text-red-200 flex items-start gap-3 max-w-2xl"
                >
                    <AlertCircle className="w-6 h-6 flex-shrink-0 mt-0.5" />
                    <span className="text-sm leading-relaxed">{detectionError}</span>
                </motion.div>
            )}

            <motion.button
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                whileHover={{ scale: isDetecting ? 1 : 1.05 }}
                whileTap={{ scale: isDetecting ? 1 : 0.95 }}
                onClick={onDetect}
                disabled={isDetecting}
                className={`mt-8 px-12 py-4 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-lg shadow-2xl shadow-blue-500/50 hover:shadow-blue-500/70 transition-all ${isDetecting ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
            >
                <span className="flex items-center gap-3">
                    {isDetecting ? (
                        <>
                            <Loader2 className="w-6 h-6 animate-spin" />
                            Detecting Text...
                        </>
                    ) : (
                        <>
                            <ScanSearch className="w-6 h-6" />
                            Detect Text
                        </>
                    )}
                </span>
            </motion.button>
        </div>
    );
}
